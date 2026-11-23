import { prisma } from '@/lib/prisma';
import type { TokenPayload } from '@/lib/auth';
import { GoalError, assertCanReview } from '@/lib/goals';

/**
 * Kiểm tra chung trước khi Phê duyệt / Yêu cầu sửa 1 mục tiêu:
 * - Mục tiêu tồn tại, người dùng có thẩm quyền duyệt (BR-05)
 * - Kỳ đánh giá chưa bị đóng
 * - Mục tiêu đang ở trạng thái SUBMITTED (BR-06)
 */
export async function loadReviewableGoal(session: TokenPayload, goalId: number) {
  const goal = await prisma.employeeGoal.findUnique({
    where: { id: goalId },
    include: { period: true },
  });
  if (!goal) throw new GoalError(404, 'Không tìm thấy mục tiêu KPI');

  await assertCanReview(session, goal.employeeId);

  if (goal.period.status === 'CLOSED') {
    throw new GoalError(409, 'Kỳ đánh giá đã đóng, không thể duyệt mục tiêu KPI');
  }
  if (goal.status !== 'SUBMITTED') {
    throw new GoalError(409, 'Chỉ có thể xử lý mục tiêu đang ở trạng thái Chờ duyệt');
  }
  return goal;
}
