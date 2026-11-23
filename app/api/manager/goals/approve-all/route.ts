import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  approveAllSchema,
  requireReviewer,
  assertCanReview,
  findPeriodOrThrow,
  readJson,
  goalErrorResponse,
} from '@/lib/goals';

// POST: Duyệt toàn bộ mục tiêu SUBMITTED của 1 nhân viên trong kỳ
export async function POST(request: NextRequest) {
  try {
    const session = await requireReviewer();
    const { employeeId, periodId } = approveAllSchema.parse(await readJson(request));

    await assertCanReview(session, employeeId); // BR-05
    const period = await findPeriodOrThrow(periodId);
    if (period.status === 'CLOSED') {
      throw new GoalError(409, 'Kỳ đánh giá đã đóng, không thể duyệt mục tiêu KPI');
    }

    const count = await prisma.$transaction(async (tx) => {
      const { count } = await tx.employeeGoal.updateMany({
        where: { employeeId, periodId, status: 'SUBMITTED' },
        data: {
          status: 'APPROVED',
          reviewNote: null,
          reviewedById: session.employeeId ?? null,
          reviewedAt: new Date(),
        },
      });
      if (count === 0) {
        throw new GoalError(409, 'Nhân viên này không có mục tiêu nào đang chờ duyệt');
      }
      // TODO(ApprovalLogs - Sprint 4): ghi log GOAL_APPROVE_ALL
      return count;
    });

    return NextResponse.json({ message: `Đã phê duyệt ${count} mục tiêu KPI`, approvedCount: count });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi duyệt toàn bộ mục tiêu KPI');
  }
}
