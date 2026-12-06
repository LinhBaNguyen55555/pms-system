import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import {
  EMPLOYEE_GOAL_INCLUDE,
  getGoalPeriodState,
  serializeGoal,
  validateGoalPayload,
} from '@/lib/goal-utils';

async function loadEditableGoal(goalId: number, employeeId: number) {
  const goal = await prisma.employeeGoal.findUnique({
    where: { id: goalId },
    include: EMPLOYEE_GOAL_INCLUDE,
  });

  if (!goal) {
    return { error: 'Không tìm thấy mục tiêu KPI', status: 404 as const, goal: null };
  }
  if (goal.employeeId !== employeeId) {
    return { error: 'Bạn chỉ được phép chỉnh sửa mục tiêu KPI của chính mình!', status: 403 as const, goal: null };
  }

  const lockState = getGoalPeriodState(goal.period);
  if (lockState.isGoalLocked) {
    return {
      error: 'Kỳ đánh giá đã đóng hoặc đã quá hạn đăng ký KPI đầu kỳ!',
      status: 403 as const,
      goal: null,
    };
  }
  if (goal.status === 'APPROVED') {
    return {
      error: 'Mục tiêu KPI đã được trưởng bộ phận phê duyệt và khóa làm căn cứ cuối kỳ!',
      status: 403 as const,
      goal: null,
    };
  }
  if (goal.status === 'SUBMITTED') {
    return {
      error: 'Mục tiêu KPI đang chờ trưởng bộ phận rà soát, không thể tự chỉnh sửa lúc này!',
      status: 403 as const,
      goal: null,
    };
  }

  return { error: null, status: 200 as const, goal };
}

// PUT: Cập nhật mục tiêu KPI (chỉ khi ở trạng thái DRAFT hoặc REVISION_REQUESTED)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { id } = await params;
    const goalId = parsePositiveInt(id);
    if (!goalId) {
      return NextResponse.json({ error: 'Mã mục tiêu KPI không hợp lệ' }, { status: 400 });
    }

    const check = await loadEditableGoal(goalId, session.employeeId);
    if (check.error) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const validated = validateGoalPayload(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const updated = await prisma.employeeGoal.update({
      where: { id: goalId },
      data: {
        title: validated.data.title,
        description: validated.data.description,
        expectedOutput: validated.data.expectedOutput,
        weight: validated.data.weight,
        dueDate: validated.data.dueDate,
      },
      include: EMPLOYEE_GOAL_INCLUDE,
    });

    return NextResponse.json({
      message: 'Cập nhật mục tiêu KPI thành công!',
      goal: serializeGoal(updated),
    });
  } catch (error) {
    console.error('Error updating employee goal:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật mục tiêu KPI' }, { status: 500 });
  }
}

// DELETE: Xóa mục tiêu KPI (chỉ khi ở trạng thái DRAFT hoặc REVISION_REQUESTED)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { id } = await params;
    const goalId = parsePositiveInt(id);
    if (!goalId) {
      return NextResponse.json({ error: 'Mã mục tiêu KPI không hợp lệ' }, { status: 400 });
    }

    const check = await loadEditableGoal(goalId, session.employeeId);
    if (check.error || !check.goal) {
      return NextResponse.json({ error: check.error || 'Không tìm thấy mục tiêu KPI' }, { status: check.status });
    }
    if (check.goal.source === 'MANAGER_ASSIGNED') {
      return NextResponse.json(
        {
          error:
            'Mục tiêu này do quản lý giao trực tiếp, bạn không thể tự xóa. Hãy điều chỉnh tỷ trọng phù hợp hoặc liên hệ quản lý!',
        },
        { status: 403 }
      );
    }

    await prisma.employeeGoal.delete({ where: { id: goalId } });

    return NextResponse.json({
      message: 'Đã xóa mục tiêu KPI!',
    });
  } catch (error) {
    console.error('Error deleting employee goal:', error);
    return NextResponse.json({ error: 'Lỗi xóa mục tiêu KPI' }, { status: 500 });
  }
}
