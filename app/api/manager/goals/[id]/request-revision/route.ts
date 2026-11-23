import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  revisionSchema,
  requireReviewer,
  parseIdParam,
  readJson,
  goalErrorResponse,
} from '@/lib/goals';
import { loadReviewableGoal } from '@/lib/goal-review';

// POST: Yêu cầu nhân viên sửa lại mục tiêu KPI (bắt buộc lý do >= 10 ký tự - BR-06)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireReviewer();
    const { id } = await params;
    const goalId = parseIdParam(id);
    const { reviewNote } = revisionSchema.parse(await readJson(request));
    const goal = await loadReviewableGoal(session, goalId);

    const { count } = await prisma.employeeGoal.updateMany({
      where: { id: goal.id, status: 'SUBMITTED' },
      data: {
        status: 'REVISION_REQUESTED',
        reviewNote,
        reviewedById: session.employeeId ?? null,
        reviewedAt: new Date(),
      },
    });
    if (count === 0) throw new GoalError(409, 'Mục tiêu vừa được xử lý bởi người khác, vui lòng tải lại');

    // TODO(ApprovalLogs - Sprint 4): ghi log GOAL_REQUEST_REVISION kèm reviewNote
    return NextResponse.json({ message: `Đã yêu cầu sửa lại mục tiêu "${goal.title}"` });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi gửi yêu cầu sửa mục tiêu KPI');
  }
}
