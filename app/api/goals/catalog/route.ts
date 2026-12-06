import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import {
  GOAL_CATALOG_INCLUDE,
  getGoalPeriodState,
  resolveTargetPeriod,
  serializeGoalCatalog,
  validateCatalogItemPayload,
} from '@/lib/goal-utils';

// GET: Lấy danh sách Bảng KPI có sẵn theo vấn đề tồn đọng trong kỳ (Phân quyền theo phạm vi Công ty / Phòng ban)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');
    const deptFilterParam = searchParams.get('departmentId');

    const [employee, periods, resolved] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { id: true, departmentId: true, department: { select: { id: true, name: true, code: true } } },
      }),
      prisma.appraisalPeriod.findMany({ orderBy: { startDate: 'desc' } }),
      resolveTargetPeriod(searchParams.get('periodId')),
    ]);

    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ nhân sự' }, { status: 404 });
    }
    if (resolved.error) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }

    const targetPeriod = resolved.period;
    const departments =
      session.role === 'HR'
        ? await prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } })
        : [];

    if (!targetPeriod) {
      return NextResponse.json({
        period: null,
        periods,
        departments,
        employeeDepartment: employee.department,
        lockState: {
          isClosed: true,
          isPastGoalDeadline: false,
          isGoalLocked: true,
          goalDeadline: null,
        },
        items: [],
      });
    }

    const whereClause: Record<string, unknown> = {
      periodId: targetPeriod.id,
    };

    if (session.role === 'EMPLOYEE' || mode === 'pick') {
      whereClause.isActive = true;
      whereClause.OR = [{ departmentId: null }, { departmentId: employee.departmentId }];
    } else if (session.role === 'MANAGER') {
      whereClause.OR = [{ departmentId: null }, { departmentId: employee.departmentId }];
    } else if (session.role === 'HR' && deptFilterParam) {
      if (deptFilterParam === 'COMPANY') {
        whereClause.departmentId = null;
      } else {
        const parsedDeptId = parsePositiveInt(deptFilterParam);
        if (parsedDeptId) {
          whereClause.departmentId = parsedDeptId;
        }
      }
    }

    const [catalogItems, myPicked] = await Promise.all([
      prisma.goalCatalog.findMany({
        relationLoadStrategy: 'join',
        where: whereClause,
        include: GOAL_CATALOG_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      prisma.employeeGoal.findMany({
        where: {
          employeeId: session.employeeId,
          periodId: targetPeriod.id,
          catalogItemId: { not: null },
        },
        select: { catalogItemId: true },
      }),
    ]);

    const pickedSet = new Set(myPicked.map((g) => g.catalogItemId).filter((v): v is number => Boolean(v)));

    return NextResponse.json({
      period: targetPeriod,
      periods,
      departments,
      employeeDepartment: employee.department,
      lockState: getGoalPeriodState(targetPeriod),
      items: catalogItems.map((item) => ({
        ...serializeGoalCatalog(item),
        alreadyPicked: pickedSet.has(item.id),
      })),
    });
  } catch (error) {
    console.error('Error fetching goal catalog:', error);
    return NextResponse.json({ error: 'Lỗi tải bảng KPI có sẵn' }, { status: 500 });
  }
}

// POST: Trưởng bộ phận hoặc HR thiết lập hàng loạt công việc mục tiêu từ vấn đề tồn đọng sau họp
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }
    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận hoặc hội đồng nhân sự (HR) mới có quyền thiết lập bảng KPI có sẵn!' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodId = parsePositiveInt(body?.periodId);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const issueContext = typeof body?.issueContext === 'string' ? body.issueContext.trim() : '';
    if (!issueContext) {
      return NextResponse.json(
        { error: 'Vui lòng mô tả vấn đề tồn đọng / khó khăn sau cuộc họp cần khắc phục!' },
        { status: 400 }
      );
    }
    if (issueContext.length > 255) {
      return NextResponse.json(
        { error: 'Mô tả vấn đề tồn đọng tối đa 255 ký tự!' },
        { status: 400 }
      );
    }

    const rawItems = Array.isArray(body?.items) ? body.items : [body];
    if (rawItems.length === 0 || rawItems.length > 20) {
      return NextResponse.json(
        { error: 'Mỗi lần thiết lập phải có từ 1 đến tối đa 20 công việc mục tiêu KPI!' },
        { status: 400 }
      );
    }

    const validatedItems: Array<{
      title: string;
      description: string | null;
      expectedOutput: string;
      suggestedWeight: number;
      defaultDueDate: Date;
    }> = [];

    for (let i = 0; i < rawItems.length; i += 1) {
      const check = validateCatalogItemPayload((rawItems[i] || {}) as Record<string, unknown>);
      if (!check.ok) {
        return NextResponse.json(
          { error: `Công việc #${i + 1}: ${check.error}` },
          { status: 400 }
        );
      }
      validatedItems.push(check.data);
    }

    const [employee, period] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { id: true, departmentId: true },
      }),
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
    ]);

    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ nhân sự' }, { status: 404 });
    }
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa sổ (CLOSED), không thể bổ sung vào bảng KPI có sẵn!' },
        { status: 403 }
      );
    }

    let targetDepartmentId: number | null = employee.departmentId;
    if (session.role === 'MANAGER') {
      if (body?.departmentId !== undefined) {
        const parsedMgrDept = parsePositiveInt(body.departmentId);
        if (!parsedMgrDept || parsedMgrDept !== employee.departmentId) {
          return NextResponse.json(
            { error: 'Trưởng bộ phận chỉ được thiết lập bảng KPI có sẵn cho phòng ban trực thuộc!' },
            { status: 403 }
          );
        }
      }
      targetDepartmentId = employee.departmentId;
    } else if (session.role === 'HR') {
      if (body?.departmentId === null || body?.departmentId === '' || body?.departmentId === undefined) {
        targetDepartmentId = null;
      } else {
        const parsedDeptId = parsePositiveInt(body.departmentId);
        if (!parsedDeptId) {
          return NextResponse.json({ error: 'Mã phòng ban áp dụng không hợp lệ' }, { status: 400 });
        }
        const deptExists = await prisma.department.findUnique({
          where: { id: parsedDeptId },
          select: { id: true },
        });
        if (!deptExists) {
          return NextResponse.json({ error: 'Không tìm thấy phòng ban đã chọn' }, { status: 404 });
        }
        targetDepartmentId = parsedDeptId;
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of validatedItems) {
        const row = await tx.goalCatalog.create({
          data: {
            periodId,
            departmentId: targetDepartmentId,
            createdById: session.employeeId!,
            issueContext,
            title: item.title,
            description: item.description,
            expectedOutput: item.expectedOutput,
            suggestedWeight: item.suggestedWeight,
            defaultDueDate: item.defaultDueDate,
            isActive: true,
          },
          include: GOAL_CATALOG_INCLUDE,
        });
        results.push(row);
      }
      return results;
    });

    return NextResponse.json(
      {
        message: `Đã thêm ${created.length} công việc mục tiêu từ vấn đề sau họp vào bảng KPI có sẵn!`,
        items: created.map(serializeGoalCatalog),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating goal catalog items:', error);
    return NextResponse.json({ error: 'Lỗi thiết lập bảng KPI có sẵn' }, { status: 500 });
  }
}
