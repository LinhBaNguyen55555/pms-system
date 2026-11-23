import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { GoalError, requireReviewer, parseIdParam, goalErrorResponse } from '@/lib/goals';
import { loadReviewableGoal } from '@/lib/goal-review';

// POST: Phê duyệt 1 mục tiêu KPI -> APPROVED (khóa làm căn cứ đánh giá cuối kỳ)
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireReviewer();
    const { id } = await params;
    const goal = await loadReviewableGoal(session, parseIdParam(id));

    // Điều kiện status trong where để tránh 2 người duyệt cùng lúc
    const { count } = await prisma.employeeGoal.updateMany({
      where: { id: goal.id, status: 'SUBMITTED' },
      data: {
        status: 'APPROVED',
        reviewNote: null,
        reviewedById: session.employeeId ?? null,
        reviewedAt: new Date(),
      },
    });
    if (count === 0) throw new GoalError(409, 'Mục tiêu vừa được xử lý bởi người khác, vui lòng tải lại');

    // TODO(ApprovalLogs - Sprint 4): ghi log GOAL_APPROVE
    return NextResponse.json({ message: `Đã phê duyệt mục tiêu "${goal.title}"` });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi phê duyệt mục tiêu KPI');
  }
}
