import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  EDITABLE_STATUSES,
  submitGoalsSchema,
  requireEmployee,
  findPeriodOrThrow,
  assertGoalWindowOpen,
  sumWeights,
  readJson,
  goalErrorResponse,
} from '@/lib/goals';

// POST: Gửi duyệt toàn bộ mục tiêu KPI của tôi trong kỳ (BR-04)
export async function POST(request: NextRequest) {
  try {
    const me = await requireEmployee();
    const { periodId } = submitGoalsSchema.parse(await readJson(request));

    const period = await findPeriodOrThrow(periodId);
    assertGoalWindowOpen(period); // BR-01

    const result = await prisma.$transaction(async (tx) => {
      const goals = await tx.employeeGoal.findMany({
        where: { employeeId: me.employeeId, periodId },
        select: { id: true, status: true, weight: true },
      });
      if (goals.length === 0) {
        throw new GoalError(400, 'Bạn chưa có mục tiêu KPI nào để gửi duyệt', { totalWeight: 0 });
      }

      // Tổng trọng số của TẤT CẢ mục tiêu trong kỳ (kể cả đã APPROVED) phải = 100
      const totalWeight = sumWeights(goals);
      if (totalWeight !== 100) {
        throw new GoalError(
          400,
          `Tổng trọng số các mục tiêu phải bằng 100% (hiện tại: ${totalWeight}%)`,
          { totalWeight }
        );
      }

      const toSubmit = goals.filter((g) => EDITABLE_STATUSES.includes(g.status));
      if (toSubmit.length === 0) {
        throw new GoalError(409, 'Không có mục tiêu nào ở trạng thái Nháp hoặc Cần sửa để gửi duyệt', {
          totalWeight,
        });
      }

      const { count } = await tx.employeeGoal.updateMany({
        where: { id: { in: toSubmit.map((g) => g.id) }, status: { in: EDITABLE_STATUSES } },
        data: { status: 'SUBMITTED', submittedAt: new Date(), reviewNote: null },
      });

      // TODO(ApprovalLogs - Sprint 4): ghi log GOAL_SUBMIT (bảng ApprovalLog hiện bắt buộc formId -> EvaluationForm)
      return { submittedCount: count, totalWeight };
    });

    return NextResponse.json({
      message: `Đã gửi ${result.submittedCount} mục tiêu KPI lên cấp trên phê duyệt`,
      ...result,
    });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi gửi duyệt mục tiêu KPI');
  }
}
