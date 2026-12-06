import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { EMPLOYEE_GOAL_INCLUDE, executeManagerGoalReview } from '@/lib/goal-utils';

// POST: Trưởng bộ phận Phê duyệt hoặc Yêu cầu sửa lại 1 mục tiêu KPI (US-05)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }
    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận mới có quyền rà soát và phê duyệt KPI!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const goalId = parsePositiveInt(id);
    if (!goalId) {
      return NextResponse.json({ error: 'Mã mục tiêu KPI không hợp lệ' }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const action = body?.action;
    if (action !== 'APPROVE' && action !== 'REQUEST_REVISION') {
      return NextResponse.json({ error: 'Thao tác xử lý KPI không hợp lệ' }, { status: 400 });
    }

    const goal = await prisma.employeeGoal.findUnique({
      where: { id: goalId },
      include: EMPLOYEE_GOAL_INCLUDE,
    });
    if (!goal) {
      return NextResponse.json({ error: 'Không tìm thấy mục tiêu KPI' }, { status: 404 });
    }

    const reviewNote = typeof body?.reviewNote === 'string' ? body.reviewNote : '';
    const result = await executeManagerGoalReview({
      goals: [goal],
      managerEmployeeId: session.employeeId,
      managerName: session.fullName || session.username,
      action,
      reviewNote,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      message: result.message,
      goal: result.updatedGoals[0],
    });
  } catch (error) {
    console.error('Error reviewing single goal:', error);
    return NextResponse.json({ error: 'Lỗi xử lý phê duyệt mục tiêu KPI' }, { status: 500 });
  }
}
