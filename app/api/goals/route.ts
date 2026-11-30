import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

function serializeGoal(g: {
  weight: unknown;
  [key: string]: unknown;
}) {
  return {
    ...g,
    weight: Number(g.weight),
  };
}

// GET /api/goals?periodId=...&employeeId=...
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const employeeIdParam = searchParams.get('employeeId');

    const where: Record<string, unknown> = {};
    if (periodIdParam && periodIdParam !== 'all') {
      const pid = parseInt(periodIdParam, 10);
      if (!isNaN(pid)) where.periodId = pid;
    }

    if (session.role === 'EMPLOYEE') {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Tài khoản chưa liên kết hồ sơ nhân sự' }, { status: 400 });
      }
      if (employeeIdParam && parseInt(employeeIdParam, 10) !== session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn không có quyền xem mục tiêu KPI của nhân viên khác!' },
          { status: 403 }
        );
      }
      where.employeeId = session.employeeId;
    } else if (session.role === 'MANAGER') {
      if (employeeIdParam) {
        const targetEmpId = parseInt(employeeIdParam, 10);
        if (targetEmpId !== session.employeeId) {
          const targetEmp = await prisma.employee.findUnique({
            where: { id: targetEmpId },
            select: { managerId: true },
          });
          if (!targetEmp || targetEmp.managerId !== session.employeeId) {
            return NextResponse.json(
              { error: 'Bạn không có quyền xem KPI của nhân viên ngoài phạm vi quản lý!' },
              { status: 403 }
            );
          }
        }
        where.employeeId = targetEmpId;
      } else {
        // Mặc định lấy KPI của tất cả nhân viên trực thuộc (managerId === session.employeeId)
        where.employee = { managerId: session.employeeId };
      }
    } else if (session.role === 'HR') {
      if (employeeIdParam && employeeIdParam !== 'all') {
        where.employeeId = parseInt(employeeIdParam, 10);
      }
    }

    const goals = await prisma.employeeGoal.findMany({
      where,
      include: {
        period: true,
        employee: {
          include: {
            department: true,
            position: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            code: true,
            fullName: true,
          },
        },
      },
      orderBy: [{ employeeId: 'asc' }, { id: 'asc' }],
    });

    const serialized = goals.map((g) => serializeGoal(g as unknown as { weight: unknown }));
    const totalWeight = serialized.reduce((sum, g) => sum + g.weight, 0);

    return NextResponse.json({
      goals: serialized,
      totalWeight: Math.round(totalWeight * 100) / 100,
    });
  } catch (error) {
    console.error('Error fetching goals:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách mục tiêu KPI' }, { status: 500 });
  }
}

// POST /api/goals — Tạo mới mục tiêu KPI đầu kỳ (Lưu nháp DRAFT)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (!session.employeeId) {
      return NextResponse.json({ error: 'Tài khoản chưa liên kết hồ sơ nhân viên' }, { status: 400 });
    }

    const body = await request.json();
    const { periodId, title, description, expectedOutput, weight, dueDate } = body;

    const pid = parseInt(String(periodId), 10);
    if (isNaN(pid)) {
      return NextResponse.json({ error: 'Vui lòng chọn kỳ đánh giá hợp lệ!' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: pid } });
    if (!period) {
      return NextResponse.json({ error: 'Kỳ đánh giá không tồn tại!' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json({ error: 'Kỳ đánh giá đã đóng, không thể đăng ký thêm KPI!' }, { status: 400 });
    }

    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: 'Vui lòng nhập tên mục tiêu KPI!' }, { status: 400 });
    }
    if (!expectedOutput || !String(expectedOutput).trim()) {
      return NextResponse.json({ error: 'Vui lòng nhập chỉ tiêu / kết quả đầu ra kỳ vọng!' }, { status: 400 });
    }
    if (!dueDate) {
      return NextResponse.json({ error: 'Vui lòng chọn hạn hoàn thành mục tiêu!' }, { status: 400 });
    }

    const parsedWeight = parseFloat(String(weight));
    if (isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > 100) {
      return NextResponse.json({ error: 'Trọng số KPI phải lớn hơn 0% và không vượt quá 100%!' }, { status: 400 });
    }

    const existingGoals = await prisma.employeeGoal.findMany({
      where: { employeeId: session.employeeId, periodId: pid },
      select: { weight: true },
    });
    const currentTotal = existingGoals.reduce((sum, g) => sum + Number(g.weight), 0);
    if (currentTotal + parsedWeight > 100.01) {
      return NextResponse.json(
        {
          error: `Tổng trọng số KPI trong kỳ không được vượt quá 100%! Hiện có ${currentTotal.toFixed(1)}%, chỉ có thể thêm tối đa ${(100 - currentTotal).toFixed(1)}%.`,
        },
        { status: 400 }
      );
    }

    const created = await prisma.employeeGoal.create({
      data: {
        employeeId: session.employeeId,
        periodId: pid,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        expectedOutput: String(expectedOutput).trim(),
        weight: parsedWeight,
        dueDate: new Date(dueDate),
        status: 'DRAFT',
      },
      include: {
        period: true,
        reviewedBy: { select: { id: true, code: true, fullName: true } },
      },
    });

    return NextResponse.json(
      {
        message: 'Đã lưu nháp mục tiêu KPI!',
        goal: serializeGoal(created as unknown as { weight: unknown }),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating goal:', error);
    return NextResponse.json({ error: 'Lỗi tạo mục tiêu KPI' }, { status: 500 });
  }
}
