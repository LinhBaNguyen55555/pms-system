import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildBatchManagerDetailsQuery,
  computeWeightedScore,
  fetchFullEvaluationForm,
  getPeriodLocks,
  isDepartmentHeadEmployee,
  parsePositiveInt,
  resolveGrade,
  REWARD_PROPOSAL_LABELS,
  REWARD_PROPOSAL_TYPES,
  type AuditChangeItem,
  type RewardProposalType,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// PUT: Hội đồng Nhân sự (HR) trực tiếp chấm điểm 1-5 sao, nhận xét, đề xuất đãi ngộ & xếp loại cho Trưởng bộ phận (US-04 - Mục 6.1)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền chấm điểm trực tiếp cấp trưởng bộ phận' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const action = body.action === 'COMPLETE' ? 'COMPLETE' : 'DRAFT';
    const incomingDetails = Array.isArray(body.details) ? body.details : null;
    const councilNote = typeof body.councilNote === 'string' ? body.councilNote.trim() : '';
    const managerNote = typeof body.managerNote === 'string' ? body.managerNote.trim() : '';
    const combinedNote = managerNote || councilNote;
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
              position: { select: { code: true } },
              user: { select: { role: { select: { name: true } } } },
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

    if (form.employee.id === session.employeeId) {
      return NextResponse.json(
        { error: 'Thành viên hội đồng không thể tự chấm điểm cho hồ sơ của chính mình!' },
        { status: 403 }
      );
    }

    const eligibleForDirectCouncilScoring =
      isDepartmentHeadEmployee(form.employee) || form.employee.managerId === null;

    if (!eligibleForDirectCouncilScoring) {
      return NextResponse.json(
        {
          error:
            'Nhân sự này có trưởng bộ phận quản lý trực tiếp; vui lòng dùng luồng trưởng bộ phận chấm đối chiếu rồi hội đồng duyệt chốt!',
        },
        { status: 400 }
      );
    }

    if (form.period.status === 'DRAFT') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đang ở trạng thái nháp (DRAFT), chưa thể chấm điểm!' },
        { status: 400 }
      );
    }
    if (form.period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa sổ chính thức (CLOSED), không thể chấm sửa!' },
        { status: 403 }
      );
    }

    const validDetailIds = new Set(form.details.map((d) => d.id));
    const scoreUpdates = new Map<number, number | null>();

    for (const item of incomingDetails) {
      const detailId = parsePositiveInt(item?.detailId);
      if (!detailId || !validDetailIds.has(detailId)) {
        return NextResponse.json({ error: 'Tồn tại tiêu chí không thuộc phiếu đánh giá này' }, { status: 400 });
      }

      let score: number | null = null;
      if (item.score !== null && item.score !== undefined && item.score !== '') {
        const parsed = Number(item.score);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5) {
          return NextResponse.json(
            { error: 'Điểm hội đồng chấm cho từng tiêu chí phải nằm trong thang 1 đến 5 sao' },
            { status: 400 }
          );
        }
        score = Math.round(parsed * 100) / 100;
      }

      scoreUpdates.set(detailId, score);
    }

    // Deduplicate & validate RewardProposals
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

    const missingCount = mergedDetails.filter((d) => d.managerScore === null).length;

    if (action === 'COMPLETE') {
      if (missingCount > 0) {
        return NextResponse.json(
          { error: `Vui lòng chấm đủ điểm cho toàn bộ tiêu chí trước khi chốt kết quả (còn ${missingCount} tiêu chí)` },
          { status: 400 }
        );
      }
      if (!combinedNote) {
        return NextResponse.json(
          { error: 'Vui lòng nhập nhận xét đánh giá của hội đồng đối với trưởng bộ phận!' },
          { status: 400 }
        );
      }
      for (const [pType, reason] of proposalMap.entries()) {
        if (!reason) {
          return NextResponse.json(
            { error: `Vui lòng nhập lý do chi tiết cho chế độ "${REWARD_PROPOSAL_LABELS[pType]}"!` },
            { status: 400 }
          );
        }
      }
    }

    const computedScore = computeWeightedScore(
      mergedDetails.map((d) => ({ score: d.managerScore, weight: d.weight }))
    );

    let finalScore = computedScore;
    if (body.finalScore !== undefined && body.finalScore !== null && body.finalScore !== '') {
      const parsedFinal = Number(body.finalScore);
      if (!Number.isFinite(parsedFinal) || parsedFinal < 0 || parsedFinal > 100) {
        return NextResponse.json({ error: 'Điểm chung cuộc phải từ 0 đến 100' }, { status: 400 });
      }
      finalScore = Math.round(parsedFinal * 100) / 100;
    }

    let finalGrade: string | null = null;
    if (typeof body.finalGrade === 'string' && body.finalGrade.trim()) {
      const requested = body.finalGrade.trim().toUpperCase();
      const matched = gradingScales.find((g) => g.grade.toUpperCase() === requested);
      if (!matched) {
        return NextResponse.json({ error: `Xếp loại "${requested}" không hợp lệ` }, { status: 400 });
      }
      finalGrade = matched.grade;
    } else if (finalScore !== null) {
      finalGrade = resolveGrade(finalScore, gradingScales)?.grade || null;
    }

    const nextStatus =
      action === 'COMPLETE'
        ? 'COMPLETED'
        : form.status === 'COMPLETED'
        ? 'COMPLETED'
        : missingCount === 0
        ? 'MANAGER_REVIEWED'
        : form.status;

    const managerDetailPatches = mergedDetails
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
            label: `HĐ chấm tiêu chí trưởng BP: ${d.criterion.name}`,
            before: d.managerScore !== null ? `${d.managerScore}/5` : 'Chưa chấm',
            after: nextVal !== null ? `${nextVal}/5` : 'Trống',
          });
        }
      }
    }
    const nextFinalScore = action === 'COMPLETE' ? finalScore : finalScore ?? form.finalScore;
    const nextFinalGrade = action === 'COMPLETE' ? finalGrade : finalGrade ?? form.finalGrade;
    if (form.finalScore !== nextFinalScore && nextFinalScore !== null) {
      scoreChanges.push({
        label: 'Điểm chung cuộc trưởng BP (100)',
        before: form.finalScore !== null ? `${form.finalScore}` : 'Chưa chấm',
        after: `${nextFinalScore}`,
      });
    }
    if (form.finalGrade !== nextFinalGrade && nextFinalGrade) {
      scoreChanges.push({
        label: 'Xếp loại chính thức',
        before: form.finalGrade || 'Chưa xếp',
        after: nextFinalGrade,
      });
    }

    const batchQuery = buildBatchManagerDetailsQuery(form.id, managerDetailPatches);
    const txOps: Prisma.PrismaPromise<unknown>[] = [];
    if (batchQuery) txOps.push(batchQuery);
    txOps.push(
      prisma.rewardProposal.deleteMany({ where: { formId: form.id } }),
      prisma.evaluationForm.update({
        where: { id: form.id },
        data: {
          managerTotalScore: computedScore,
          managerNote: managerNote || form.managerNote,
          councilNote: councilNote || combinedNote || null,
          finalScore: nextFinalScore,
          finalGrade: nextFinalGrade,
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
            status: action === 'COMPLETE' ? 'APPROVED' : 'PENDING',
          })),
        })
      );
    }

    if (action === 'COMPLETE' || scoreChanges.length > 0) {
      const diffText =
        scoreChanges.length > 0
          ? ` (${scoreChanges.map((c) => `${c.label}: ${c.before} → ${c.after}`).slice(0, 4).join('; ')})`
          : '';
      txOps.push(
        prisma.approvalLog.create({
          data: {
            formId: form.id,
            periodId: form.periodId,
            action: action === 'COMPLETE' ? 'COUNCIL_EVALUATE_HEAD' : 'COUNCIL_SCORE_EDIT',
            actorId: session.userId,
            previousState: form.status,
            newState: nextStatus,
            comment:
              action === 'COMPLETE'
                ? `Hội đồng HR chấm trực tiếp cấp trưởng bộ phận: ${finalScore ?? 0}/100 • Hạng ${finalGrade || '—'}${combinedNote ? ` • ${combinedNote}` : ''}${diffText}`
                : `Hội đồng HR lưu nháp điểm trưởng bộ phận ${form.employee.fullName}${diffText}`,
            changes: scoreChanges as unknown as Prisma.InputJsonValue,
          },
        })
      );
    }

    if (action === 'COMPLETE') {
      txOps.push(
        prisma.notification.create({
          data: {
            employeeId: form.employee.id,
            periodId: form.periodId,
            title: 'Hội đồng nhân sự đã hoàn tất chấm điểm & Xếp loại trưởng bộ phận',
            message: `Phiếu đánh giá kỳ "${form.period.name}" của bạn đã được hội đồng nhân sự chấm và chốt chính thức: ${finalScore ?? 0}/100 điểm • Xếp loại hạng ${finalGrade || '—'}.`,
            type: 'COMPLETED',
            senderName: session.fullName || 'Hội đồng nhân sự',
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
      return NextResponse.json({ error: 'Không thể tải lại phiếu trưởng bộ phận' }, { status: 500 });
    }

    const enriched = {
      ...updatedForm,
      approvedGoals: goalsStub[0]?.approvedGoals || [],
      ...getPeriodLocks(updatedForm.period, updatedForm.status),
    };

    return NextResponse.json({
      message:
        action === 'COMPLETE'
          ? `Đã chấm điểm và chốt chính thức cho trưởng bộ phận ${form.employee.fullName}: ${finalScore ?? 0}/100 • Hạng ${finalGrade || '—'}!`
          : `Đã lưu nháp bảng điểm trưởng bộ phận ${form.employee.fullName}!`,
      form: enriched,
      gradingScales,
    });
  } catch (error) {
    console.error('Error evaluating department head by council:', error);
    return NextResponse.json({ error: 'Lỗi chấm điểm cấp trưởng bộ phận' }, { status: 500 });
  }
}
