import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildBatchManagerDetailsQuery,
  computeWeightedScore,
  fetchFullEvaluationForm,
  getPeriodLocks,
  parsePositiveInt,
  resolveGrade,
  REWARD_PROPOSAL_LABELS,
  REWARD_PROPOSAL_TYPES,
  type AuditChangeItem,
  type RewardProposalType,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// PUT: Trưởng bộ phận chấm điểm đối chiếu 3 cột, nhận xét bắt buộc và đề xuất đãi ngộ (US-06)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json({ error: 'Không có quyền chấm điểm đối chiếu' }, { status: 403 });
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const action = body.action === 'SUBMIT' ? 'SUBMIT' : 'DRAFT';
    const allowLateBypass = Boolean(body.allowLateBypass);
    const incomingDetails = Array.isArray(body.details) ? body.details : null;
    const managerNote = typeof body.managerNote === 'string' ? body.managerNote.trim() : '';
    const incomingProposals = Array.isArray(body.rewardProposals) ? body.rewardProposals : [];

    if (!incomingDetails) {
      return NextResponse.json({ error: 'Dữ liệu điểm chấm chi tiết không hợp lệ' }, { status: 400 });
    }

    const [form, gradingScales] = await Promise.all([
      prisma.evaluationForm.findUnique({
        relationLoadStrategy: 'join',
        where: { id: formId },
        include: {
          period: true,
          employee: {
            select: {
              id: true,
              code: true,
              fullName: true,
              managerId: true,
            },
          },
          details: {
            select: {
              id: true,
              weight: true,
              managerScore: true,
              criterion: { select: { name: true } },
            },
            orderBy: { id: 'asc' },
          },
        },
      }),
      prisma.gradingScale.findMany({
        orderBy: { minScore: 'desc' },
      }),
    ]);

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }

    if (form.employee.managerId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn chỉ được phép chấm điểm cho nhân sự thuộc quyền quản lý trực tiếp của mình!' },
        { status: 403 }
      );
    }

    const locks = getPeriodLocks(form.period, form.status);
    if (locks.isManagerReviewLocked) {
      return NextResponse.json(
        { error: 'Phiếu đã bị khóa chấm điểm (hết hạn quản lý duyệt, kỳ đã đóng hoặc hội đồng đã chốt kết quả)' },
        { status: 403 }
      );
    }

    const isLateBypassUsed =
      (form.status === 'NOT_STARTED' || form.status === 'DRAFT') && locks.isPastSelfDeadline && allowLateBypass;

    if (form.status === 'NOT_STARTED' || form.status === 'DRAFT') {
      if (!locks.isPastSelfDeadline) {
        return NextResponse.json(
          {
            error:
              'Nhân viên chưa nộp bản tự đánh giá và vẫn đang trong thời hạn tự chấm! Vui lòng đôn đốc nhân viên hoàn tất trước khi chấm đối chiếu.',
          },
          { status: 400 }
        );
      }
      if (!allowLateBypass) {
        return NextResponse.json(
          {
            error:
              'Nhân viên chưa nộp bản tự đánh giá (đã quá hạn tự chấm). Vui lòng xác nhận ngoại lệ chấm thay trước khi lưu hoặc gửi kết quả!',
            requiresLateBypassConfirmation: true,
          },
          { status: 400 }
        );
      }
    }

    const validDetailIds = new Set(form.details.map((d) => d.id));
    const scoreUpdates = new Map<number, number | null>();

    for (const item of incomingDetails) {
      const detailId = parsePositiveInt(item?.detailId);
      if (!detailId || !validDetailIds.has(detailId)) {
        return NextResponse.json({ error: 'Tồn tại mã tiêu chí không thuộc phiếu đánh giá này' }, { status: 400 });
      }

      let managerScore: number | null = null;
      if (item.managerScore !== null && item.managerScore !== undefined && item.managerScore !== '') {
        const parsed = Number(item.managerScore);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5) {
          return NextResponse.json(
            { error: 'Điểm trưởng bộ phận chấm cho từng tiêu chí phải nằm trong thang 1 đến 5' },
            { status: 400 }
          );
        }
        managerScore = Math.round(parsed * 100) / 100;
      }

      scoreUpdates.set(detailId, managerScore);
    }

    // Deduplicate and validate RewardProposals
    const proposalMap = new Map<RewardProposalType, string>();
    const validTypeSet = new Set<string>(REWARD_PROPOSAL_TYPES);

    for (const p of incomingProposals) {
      const pType = typeof p?.type === 'string' ? p.type.trim().toUpperCase() : '';
      if (!validTypeSet.has(pType)) {
        return NextResponse.json({ error: `Loại đề xuất đãi ngộ không hợp lệ: ${pType}` }, { status: 400 });
      }
      const reason = typeof p?.reason === 'string' ? p.reason.trim() : '';
      proposalMap.set(pType as RewardProposalType, reason);
    }

    const mergedDetails = form.details.map((d) => ({
      id: d.id,
      weight: d.weight,
      managerScore: scoreUpdates.has(d.id) ? scoreUpdates.get(d.id)! : d.managerScore,
    }));

    if (action === 'SUBMIT') {
      const missingCount = mergedDetails.filter((d) => d.managerScore === null).length;
      if (missingCount > 0) {
        return NextResponse.json(
          { error: `Vui lòng chấm đủ điểm cho toàn bộ tiêu chí trước khi gửi lên hội đồng (còn ${missingCount} tiêu chí)` },
          { status: 400 }
        );
      }

      if (!managerNote) {
        return NextResponse.json(
          { error: 'Bắt buộc nhập nhận xét chi tiết về thái độ, hiệu suất và định hướng phát triển cho nhân viên!' },
          { status: 400 }
        );
      }

      for (const [pType, reason] of proposalMap.entries()) {
        if (!reason) {
          return NextResponse.json(
            { error: `Vui lòng nhập lý do chi tiết cho đề xuất "${REWARD_PROPOSAL_LABELS[pType]}"!` },
            { status: 400 }
          );
        }
      }
    }

    const managerTotalScore = computeWeightedScore(
      mergedDetails.map((d) => ({ score: d.managerScore, weight: d.weight }))
    );
    const predictedScale = resolveGrade(managerTotalScore, gradingScales);
    const nextStatus = action === 'SUBMIT' ? 'MANAGER_REVIEWED' : form.status;

    const detailPatches = mergedDetails
      .filter((item) => scoreUpdates.has(item.id))
      .map((item) => ({
        id: item.id,
        managerScore: item.managerScore,
      }));

    const scoreChanges: AuditChangeItem[] = [];
    for (const d of form.details) {
      if (scoreUpdates.has(d.id)) {
        const nextVal = scoreUpdates.get(d.id)!;
        if (nextVal !== d.managerScore) {
          scoreChanges.push({
            label: `Điểm QL tiêu chí: ${d.criterion.name}`,
            before: d.managerScore !== null ? `${d.managerScore}/5` : 'Chưa chấm',
            after: nextVal !== null ? `${nextVal}/5` : 'Trống',
          });
        }
      }
    }
    if (form.managerTotalScore !== managerTotalScore) {
      scoreChanges.push({
        label: 'Tổng điểm QL chấm (100)',
        before: form.managerTotalScore !== null ? `${form.managerTotalScore}` : 'Chưa chấm',
        after: managerTotalScore !== null ? `${managerTotalScore}` : '—',
      });
    }
    const nextGrade = action === 'SUBMIT' ? predictedScale?.grade || null : form.finalGrade;
    if (form.finalGrade !== nextGrade && nextGrade) {
      scoreChanges.push({
        label: 'Xếp loại dự kiến',
        before: form.finalGrade || 'Chưa xếp',
        after: nextGrade,
      });
    }

    const batchMgrQuery = buildBatchManagerDetailsQuery(form.id, detailPatches);
    const txOps: Prisma.PrismaPromise<unknown>[] = [];
    if (batchMgrQuery) txOps.push(batchMgrQuery);
    txOps.push(
      prisma.rewardProposal.deleteMany({ where: { formId: form.id } }),
      prisma.evaluationForm.update({
        where: { id: form.id },
        data: {
          managerTotalScore,
          managerNote: managerNote || null,
          finalScore: action === 'SUBMIT' ? managerTotalScore : form.finalScore,
          finalGrade: action === 'SUBMIT' ? predictedScale?.grade || null : form.finalGrade,
          status: nextStatus,
        },
      })
    );

    if (proposalMap.size > 0) {
      txOps.push(
        prisma.rewardProposal.createMany({
          data: Array.from(proposalMap.entries()).map(([type, reason]) => ({
            formId: form.id,
            type,
            reason: reason || null,
            status: 'PENDING',
          })),
        })
      );
    }

    if (action === 'SUBMIT' || scoreChanges.length > 0) {
      const proposalSummary =
        proposalMap.size > 0
          ? Array.from(proposalMap.keys())
              .map((t) => REWARD_PROPOSAL_LABELS[t])
              .join(', ')
          : 'Không đề xuất đãi ngộ thêm';
      const diffText =
        scoreChanges.length > 0
          ? ` (${scoreChanges.map((c) => `${c.label}: ${c.before} → ${c.after}`).slice(0, 4).join('; ')})`
          : '';

      txOps.push(
        prisma.approvalLog.create({
          data: {
            formId: form.id,
            periodId: form.periodId,
            action: action === 'SUBMIT' ? 'MANAGER_EVALUATE' : 'MANAGER_SCORE_EDIT',
            actorId: session.userId,
            previousState: form.status,
            newState: nextStatus,
            comment:
              action === 'SUBMIT'
                ? `Quản lý chấm ${managerTotalScore ?? 0}/100 (Dự kiến hạng ${predictedScale?.grade || '—'}) • Đãi ngộ: ${proposalSummary}${isLateBypassUsed ? ' [Ngoại lệ quá hạn tự chấm]' : ''}${diffText}`
                : `Trưởng bộ phận lưu nháp sửa điểm đối chiếu${isLateBypassUsed ? ' [Ngoại lệ quá hạn tự chấm]' : ''}${diffText}`,
            changes: scoreChanges as unknown as Prisma.InputJsonValue,
          },
        })
      );
    }

    if (action === 'SUBMIT') {
      txOps.push(
        prisma.notification.create({
          data: {
            employeeId: form.employee.id,
            periodId: form.periodId,
            title: 'Trưởng bộ phận đã hoàn tất đánh giá đối chiếu',
            message: `Quản lý trực tiếp đã chấm điểm phiếu đánh giá kỳ "${form.period.name}" của bạn (${managerTotalScore ?? 0}/100, xếp loại dự kiến ${predictedScale?.grade || '—'}) và chuyển lên hội đồng nhân sự.`,
            type: 'MANAGER_REVIEWED',
            senderName: session.fullName || session.username,
          },
        })
      );
    }

    await prisma.$transaction(txOps);

    const [updatedForm, goalsStub] = await Promise.all([
      fetchFullEvaluationForm(form.id),
      attachApprovedGoalsToForms([{ employeeId: form.employeeId, periodId: form.periodId }]),
    ]);

    if (!updatedForm) {
      return NextResponse.json({ error: 'Không thể tải lại phiếu sau khi lưu' }, { status: 500 });
    }

    return NextResponse.json({
      message:
        action === 'SUBMIT'
          ? `Đã chấm điểm (${managerTotalScore ?? 0}/100 • Hạng dự kiến ${predictedScale?.grade || '—'}) và chuyển phiếu lên hội đồng nhân sự!`
          : 'Đã lưu nháp chấm điểm đối chiếu!',
      form: {
        ...updatedForm,
        approvedGoals: goalsStub[0]?.approvedGoals || [],
        ...getPeriodLocks(updatedForm.period, updatedForm.status),
      },
      gradingScales,
    });
  } catch (error) {
    console.error('Error saving manager evaluation:', error);
    return NextResponse.json({ error: 'Lỗi lưu đánh giá của trưởng bộ phận' }, { status: 500 });
  }
}
