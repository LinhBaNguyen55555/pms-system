import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildCouncilAnalytics,
  isDepartmentHeadEmployee,
  parsePositiveInt,
  resolveGrade,
} from '@/lib/evaluation-utils';

// POST: Phê duyệt Chốt kết quả Toàn công ty & Đóng toàn bộ kỳ đánh giá (HR Only - US-04 - Mục 6.4)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền phê duyệt chốt kết quả toàn công ty' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodId = parsePositiveInt(body?.periodId);
    const pendingRewardAction =
      body?.pendingRewardAction === 'APPROVE_ALL' || body?.pendingRewardAction === 'REJECT_ALL'
        ? body.pendingRewardAction
        : 'KEEP';
    const allowOverQuota = Boolean(body?.allowOverQuota);
    const allowIncomplete = Boolean(body?.allowIncomplete);

    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const txResult = await prisma.$transaction(
      async (tx) => {
        const lockedPeriods = await tx.$queryRaw<Array<{ id: number }>>`
          SELECT id FROM "AppraisalPeriod" WHERE id = ${periodId} FOR UPDATE
        `;
        if (lockedPeriods.length === 0) {
          return { status: 404 as const, payload: { error: 'Không tìm thấy kỳ đánh giá' } };
        }

        const [period, gradingScales, periodForms, pendingFeedbacksCount] = await Promise.all([
          tx.appraisalPeriod.findUnique({ where: { id: periodId } }),
          tx.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
          tx.evaluationForm.findMany({
            where: { periodId },
            include: {
              employee: {
                select: {
                  id: true,
                  code: true,
                  fullName: true,
                  managerId: true,
                  department: { select: { id: true, name: true, code: true } },
                  position: { select: { id: true, name: true, code: true } },
                  user: { select: { role: { select: { name: true } } } },
                },
              },
              rewardProposals: {
                select: { id: true, type: true, status: true },
              },
            },
            orderBy: { id: 'asc' },
          }),
          tx.evaluationFeedback.count({
            where: { status: 'PENDING', form: { periodId } },
          }),
        ]);

        if (!period) {
          return { status: 404 as const, payload: { error: 'Không tìm thấy kỳ đánh giá' } };
        }
        if (period.status === 'DRAFT') {
          return {
            status: 400 as const,
            payload: {
              error: 'Kỳ đánh giá đang ở trạng thái nháp (DRAFT), vui lòng mở kỳ trước khi chốt kết quả toàn công ty!',
            },
          };
        }
        if (period.status === 'CLOSED') {
          return {
            status: 400 as const,
            payload: { error: 'Kỳ đánh giá này đã được chốt sổ và đóng trước đó!' },
          };
        }

        if (pendingFeedbacksCount > 0) {
          return {
            status: 400 as const,
            payload: {
              error: `Còn ${pendingFeedbacksCount} yêu cầu phúc khảo đang chờ xử lý (PENDING). Vui lòng kết luận hết các phiên phúc khảo trước khi chốt sổ đóng kỳ!`,
              pendingFeedbacksCount,
            },
          };
        }

        const formsToFinalize = periodForms.filter((f) => {
          if (f.status === 'COMPLETED') return false;
          if (f.status === 'MANAGER_REVIEWED') return true;
          const canFinalizeDirect =
            f.employee.managerId === null || isDepartmentHeadEmployee(f.employee);
          return canFinalizeDirect && f.status === 'SELF_SUBMITTED';
        });

        const incompleteForms = periodForms.filter((f) => {
          if (f.status === 'COMPLETED' || f.status === 'MANAGER_REVIEWED') return false;
          const canFinalizeDirect =
            f.employee.managerId === null || isDepartmentHeadEmployee(f.employee);
          if (canFinalizeDirect && f.status === 'SELF_SUBMITTED') return false;
          return true;
        });

        if (incompleteForms.length > 0 && !allowIncomplete) {
          const notStarted = incompleteForms.filter((f) => f.status === 'NOT_STARTED').length;
          const draft = incompleteForms.filter((f) => f.status === 'DRAFT').length;
          const waitingManager = incompleteForms.filter((f) => f.status === 'SELF_SUBMITTED').length;
          return {
            status: 400 as const,
            payload: {
              error: `Còn ${incompleteForms.length} phiếu chưa hoàn tất quy trình (${notStarted} chưa tự chấm, ${draft} đang lưu nháp, ${waitingManager} chờ quản lý chấm). Vui lòng hoàn tất hoặc xác nhận ngoại lệ chốt sớm!`,
              requiresIncompleteConfirmation: true,
              incompleteSummary: {
                total: incompleteForms.length,
                notStarted,
                draft,
                waitingManager,
              },
            },
          };
        }

        const analytics = buildCouncilAnalytics(
          periodForms,
          gradingScales,
          period.gradeAQuota ?? 20
        );

        if (analytics.overQuotaDepartments.length > 0 && !allowOverQuota) {
          const deptNames = analytics.overQuotaDepartments
            .map((d) => `${d.departmentName} (${d.gradeARate}%)`)
            .join(', ');
          return {
            status: 400 as const,
            payload: {
              error: `Còn ${analytics.overQuotaDepartments.length} phòng ban vượt hạn mức loại A (${analytics.gradeAQuota}%): ${deptNames}. Vui lòng cân chỉnh lại hoặc xác nhận ngoại lệ trước khi chốt sổ!`,
              overQuotaDepartments: analytics.overQuotaDepartments,
            },
          };
        }

        const alreadyCompletedCount = periodForms.filter((f) => f.status === 'COMPLETED').length;
        const finalizePayloads = formsToFinalize.map((f) => {
          const score = f.finalScore ?? f.managerTotalScore ?? f.selfTotalScore ?? 0;
          const roundedScore = Math.round(score * 100) / 100;
          const grade = f.finalGrade ?? resolveGrade(roundedScore, gradingScales)?.grade ?? null;
          return {
            form: f,
            finalScore: roundedScore,
            finalGrade: grade,
          };
        });

        for (const item of finalizePayloads) {
          await tx.evaluationForm.update({
            where: { id: item.form.id },
            data: {
              finalScore: item.finalScore,
              finalGrade: item.finalGrade,
              status: 'COMPLETED',
              councilNote:
                item.form.councilNote ||
                'Chốt kết quả chính thức khi hội đồng phê duyệt đóng kỳ đánh giá toàn công ty.',
            },
          });
        }

        if (finalizePayloads.length > 0) {
          await tx.approvalLog.createMany({
            data: finalizePayloads.map((item) => ({
              formId: item.form.id,
              periodId: period.id,
              action: 'FINALIZE_PERIOD',
              actorId: session.userId,
              previousState: item.form.status,
              newState: 'COMPLETED',
              comment: `Hội đồng HR chốt sổ toàn kỳ: ${item.finalScore}/100 • Xếp loại hạng ${item.finalGrade || '—'}`,
              changes: [
                {
                  label: 'Điểm chung cuộc (100)',
                  before: item.form.finalScore !== null ? `${item.form.finalScore}` : 'Chưa chốt',
                  after: `${item.finalScore}`,
                },
                {
                  label: 'Xếp loại chính thức',
                  before: item.form.finalGrade || 'Chưa xếp',
                  after: item.finalGrade || '—',
                },
              ],
            })),
          });

          await tx.notification.createMany({
            data: finalizePayloads.map((item) => ({
              employeeId: item.form.employee.id,
              periodId: period.id,
              title: `Công bố kết quả đánh giá chính thức (${period.name})`,
              message: `Hội đồng nhân sự đã phê duyệt chốt sổ kỳ "${period.name}". Kết quả chính thức của bạn: ${item.finalScore}/100 điểm • Xếp loại hạng ${item.finalGrade || '—'}.`,
              type: 'COMPLETED',
              senderName: session.fullName || 'Hội đồng nhân sự',
            })),
          });
        }

        let rewardUpdatedCount = 0;
        if (pendingRewardAction === 'APPROVE_ALL' || pendingRewardAction === 'REJECT_ALL') {
          const targetStatus = pendingRewardAction === 'APPROVE_ALL' ? 'APPROVED' : 'REJECTED';
          const resRewards = await tx.rewardProposal.updateMany({
            where: {
              status: 'PENDING',
              form: { periodId: period.id },
            },
            data: { status: targetStatus },
          });
          rewardUpdatedCount = resRewards.count;
        }

        const closedPeriod = await tx.appraisalPeriod.update({
          where: { id: period.id },
          data: { status: 'CLOSED' },
        });

        await tx.approvalLog.create({
          data: {
            periodId: period.id,
            action: 'PERIOD_LOCK',
            actorId: session.userId,
            previousState: period.status,
            newState: 'CLOSED',
            comment: `Hội đồng HR bấm chốt kết quả toàn công ty & Khóa chỉ đọc kỳ "${period.name}" (chốt thêm ${finalizePayloads.length} phiếu, tổng ${finalizePayloads.length + alreadyCompletedCount} phiếu hoàn tất, ${incompleteForms.length} phiếu chưa hoàn tất bị khóa theo kỳ, ${rewardUpdatedCount} đãi ngộ xử lý)`,
            changes: [
              { label: 'Chế độ dữ liệu kỳ', before: period.status, after: 'CLOSED (Read-only)' },
              {
                label: 'Phiếu chốt thêm',
                before: `${alreadyCompletedCount}`,
                after: `${finalizePayloads.length + alreadyCompletedCount}`,
              },
            ],
          },
        });

        return {
          status: 200 as const,
          payload: {
            message: `Đã phê duyệt chốt sổ toàn kỳ "${period.name}"! Chốt chính thức thêm ${finalizePayloads.length} phiếu (tổng ${finalizePayloads.length + alreadyCompletedCount} phiếu hoàn tất) và đóng kỳ đánh giá.`,
            newlyCompletedCount: finalizePayloads.length,
            alreadyCompletedCount,
            incompleteLockedCount: incompleteForms.length,
            rewardUpdatedCount,
            closedPeriod,
          },
        };
      },
      { timeout: 60000 }
    );

    return NextResponse.json(txResult.payload, { status: txResult.status });
  } catch (error) {
    console.error('Error finalizing appraisal period:', error);
    return NextResponse.json({ error: 'Lỗi phê duyệt chốt kết quả toàn công ty' }, { status: 500 });
  }
}
