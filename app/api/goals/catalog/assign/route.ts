import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { getGoalPeriodState, parsePositiveIntArray } from '@/lib/goal-utils';

// POST: Trưởng bộ phận hoặc HR giao trực tiếp mục tiêu từ Bảng KPI có sẵn xuống cho 1 hoặc nhiều nhân sự
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }
    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận hoặc hội đồng nhân sự (HR) mới có quyền giao KPI cho nhân sự!' },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const periodId = parsePositiveInt(body?.periodId as string | number | null | undefined);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const catalogIds = parsePositiveIntArray(body?.catalogIds);
    const employeeIds = parsePositiveIntArray(body?.employeeIds);

    if (catalogIds.length === 0) {
      return NextResponse.json({ error: 'Vui lòng chọn ít nhất 1 mục tiêu KPI để giao!' }, { status: 400 });
    }
    if (employeeIds.length === 0) {
      return NextResponse.json({ error: 'Vui lòng chọn ít nhất 1 nhân sự nhận KPI!' }, { status: 400 });
    }

    const [assigner, period, catalogItems, targetEmployees] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { id: true, fullName: true, departmentId: true },
      }),
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
      prisma.goalCatalog.findMany({
        where: { id: { in: catalogIds }, periodId },
        orderBy: { id: 'asc' },
      }),
      prisma.employee.findMany({
        where: { id: { in: employeeIds }, isActive: true },
        select: { id: true, fullName: true, managerId: true, departmentId: true },
      }),
    ]);

    if (!assigner) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ người giao' }, { status: 404 });
    }
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const lockState = getGoalPeriodState(period);
    if (lockState.isGoalLocked) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã đóng hoặc đã quá hạn đăng ký KPI đầu kỳ!' },
        { status: 403 }
      );
    }

    if (catalogItems.length !== catalogIds.length) {
      return NextResponse.json({ error: 'Có mục tiêu KPI mẫu không thuộc kỳ đánh giá này!' }, { status: 400 });
    }
    if (targetEmployees.length !== employeeIds.length) {
      return NextResponse.json({ error: 'Có nhân sự không tồn tại hoặc đã ngừng hoạt động!' }, { status: 400 });
    }

    if (session.role === 'MANAGER') {
      for (const item of catalogItems) {
        if (item.departmentId !== null && item.departmentId !== assigner.departmentId) {
          return NextResponse.json(
            { error: 'Bạn không có quyền giao mục tiêu KPI của phòng ban khác!' },
            { status: 403 }
          );
        }
      }
      for (const emp of targetEmployees) {
        if (emp.managerId !== session.employeeId) {
          return NextResponse.json(
            { error: `Nhân sự ${emp.fullName} không thuộc quyền quản lý trực tiếp của bạn!` },
            { status: 403 }
          );
        }
      }
    }

    const existingGoals = await prisma.employeeGoal.findMany({
      where: {
        periodId,
        employeeId: { in: employeeIds },
        catalogItemId: { in: catalogIds },
      },
      select: { employeeId: true, catalogItemId: true },
    });

    const existingPairs = new Set(
      existingGoals.map((g) => `${g.employeeId}:${g.catalogItemId}`)
    );

    const createdCount = await prisma.$transaction(async (tx) => {
      let totalCreated = 0;

      for (const emp of targetEmployees) {
        let createdForEmp = 0;
        for (const item of catalogItems) {
          if (item.departmentId !== null && item.departmentId !== emp.departmentId && session.role === 'HR') {
            continue;
          }
          const pairKey = `${emp.id}:${item.id}`;
          if (existingPairs.has(pairKey)) continue;

          await tx.employeeGoal.create({
            data: {
              employeeId: emp.id,
              periodId,
              title: item.title,
              description: item.description,
              expectedOutput: item.expectedOutput,
              weight: item.suggestedWeight,
              dueDate: item.defaultDueDate,
              status: 'DRAFT',
              source: 'MANAGER_ASSIGNED',
              catalogItemId: item.id,
              issueContext: item.issueContext,
              assignedById: session.employeeId,
            },
          });
          createdForEmp += 1;
          totalCreated += 1;
        }

        if (createdForEmp > 0) {
          await tx.notification.create({
            data: {
              employeeId: emp.id,
              periodId,
              type: 'GOAL_ASSIGNED',
              title: `Quản lý đã giao ${createdForEmp} mục tiêu KPI mới (${period.name})`,
              message: `${assigner.fullName} vừa giao ${createdForEmp} công việc mục tiêu từ bảng KPI (theo vấn đề sau họp) cho bạn trong kỳ "${period.name}". Vui lòng kiểm tra, cân đối đủ 100% tỷ trọng và gửi phê duyệt.`,
              senderName: assigner.fullName,
            },
          });
        }
      }

      return totalCreated;
    });

    if (createdCount === 0) {
      return NextResponse.json(
        { error: 'Không có nhân sự phù hợp phạm vi phòng ban hoặc các nhân sự đã chọn đều đã có sẵn mục tiêu KPI này trong kỳ!' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        message: `Đã giao thành công ${createdCount} lượt mục tiêu KPI cho nhân sự trực thuộc!`,
        createdCount,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error assigning goal catalog items:', error);
    return NextResponse.json({ error: 'Lỗi giao KPI từ bảng KPI có sẵn' }, { status: 500 });
  }
}
