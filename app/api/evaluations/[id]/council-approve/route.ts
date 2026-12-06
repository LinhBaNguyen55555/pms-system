import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  fetchFullEvaluationForm,
  getPeriodLocks,
  isDepartmentHeadEmployee,
  parsePositiveInt,
  resolveGrade,
  type AuditChangeItem,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// PUT: Hội đồng Nhân sự (HR) rà soát, hiệu chỉnh điểm chung cuộc, duyệt đề xuất đãi ngộ và chốt COMPLETED
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền phê duyệt chốt kết quả' }, { status: 403 });
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const councilNote = typeof body.councilNote === 'string' ? body.councilNote.trim() : '';
    const rewardDecisions = Array.isArray(body.rewardDecisions) ? body.rewardDecisions : [];

    const [form, gradingScales] = await Promise.all([
      prisma.evaluationForm.findUnique({
        relationLoadStrategy: 'join',
        where: { id: formId },
        include: {
          period: true,
          employee: {
            select: { id: true, code: true, fullName: true, managerId: true, position: { select: { code: true } }, user: { select: { role: { select: { name: true } } } } },
          },
          rewardProposals: true,
        },
      }),
      prisma.gradingScale.findMany({
        orderBy: { minScore: 'desc' },
      }),
    ]);

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }

    if (form.period.status === 'DRAFT') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đang ở trạng thái nháp (DRAFT), chưa thể hiệu chỉnh hoặc chốt kết quả!' },
        { status: 400 }
      );
    }
    if (form.period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa sổ chính thức (CLOSED), không thể hiệu chỉnh thêm!' },
        { status: 403 }
      );
    }

    const canApproveDirectlyWithoutManager =
      (form.employee.managerId === null || isDepartmentHeadEmployee(form.employee)) &&
      form.status === 'SELF_SUBMITTED';

    if (
      form.status !== 'MANAGER_REVIEWED' &&
      form.status !== 'COMPLETED' &&
      !canApproveDirectlyWithoutManager
    ) {
      return NextResponse.json(
        { error: 'Phiếu đánh giá phải được trưởng bộ phận chấm đối chiếu xong trước khi hội đồng chốt kết quả' },
        { status: 400 }
      );
    }

    const actionMode = body.action === 'CALIBRATE' ? 'CALIBRATE' : 'COMPLETE';
    const nextStatus = actionMode === 'CALIBRATE' && form.status !== 'COMPLETED' ? form.status : 'COMPLETED';

    let finalScore: number;
    if (body.finalScore !== undefined && body.finalScore !== null && body.finalScore !== '') {
      const parsedScore = Number(body.finalScore);
      if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        return NextResponse.json({ error: 'Điểm chung cuộc phải nằm trong khoảng 0 đến 100' }, { status: 400 });
      }
      finalScore = Math.round(parsedScore * 100) / 100;
    } else if (form.finalScore !== null) {
      finalScore = form.finalScore;
    } else if (form.managerTotalScore !== null) {
      finalScore = form.managerTotalScore;
    } else if (form.selfTotalScore !== null) {
      finalScore = form.selfTotalScore;
    } else {
      return NextResponse.json({ error: 'Vui lòng nhập điểm chung cuộc hợp lệ' }, { status: 400 });
    }

    let finalGrade: string | null = null;
    if (typeof body.finalGrade === 'string' && body.finalGrade.trim()) {
      const requestedGrade = body.finalGrade.trim().toUpperCase();
      const matched = gradingScales.find((s) => s.grade.toUpperCase() === requestedGrade);
      if (!matched) {
        return NextResponse.json({ error: `Xếp loại "${requestedGrade}" không tồn tại trong thang điểm` }, { status: 400 });
      }
      finalGrade = matched.grade;
    } else {
      finalGrade = resolveGrade(finalScore, gradingScales)?.grade || null;
    }

    const validProposalIds = new Set(form.rewardProposals.map((p) => p.id));
    const decisionUpdates: Array<{ id: number; status: 'APPROVED' | 'REJECTED' }> = [];

    for (const d of rewardDecisions) {
      const propId = parsePositiveInt(d?.id);
      const status = d?.status === 'APPROVED' || d?.status === 'REJECTED' ? d.status : null;
      if (!propId || !validProposalIds.has(propId) || !status) {
        return NextResponse.json({ error: 'Quyết định duyệt đề xuất đãi ngộ không hợp lệ' }, { status: 400 });
      }
      decisionUpdates.push({ id: propId, status });
    }

    const approvedIds = decisionUpdates.filter((d) => d.status === 'APPROVED').map((d) => d.id);
    const rejectedIds = decisionUpdates.filter((d) => d.status === 'REJECTED').map((d) => d.id);

    const prevScore = form.finalScore ?? form.managerTotalScore ?? form.selfTotalScore ?? null;
    const prevGrade = form.finalGrade ?? null;
    const changes: AuditChangeItem[] = [];
    if (prevScore !== finalScore) {
      changes.push({
        label: 'Điểm chung cuộc (100)',
        before: prevScore !== null ? `${prevScore}` : 'Chưa chấm',
        after: `${finalScore}`,
      });
    }
    if (prevGrade !== finalGrade) {
      changes.push({
        label: 'Xếp loại chính thức',
        before: prevGrade || 'Chưa xếp',
        after: finalGrade || '—',
      });
    }

    const diffSummary =
      changes.length > 0 ? ` (${changes.map((c) => `${c.label}: ${c.before} → ${c.after}`).join('; ')})` : '';

    const txOps: Prisma.PrismaPromise<unknown>[] = [
      prisma.evaluationForm.update({
        where: { id: form.id },
        data: {
          finalScore,
          finalGrade,
          councilNote: councilNote || null,
          status: nextStatus,
        },
      }),
      prisma.approvalLog.create({
        data: {
          formId: form.id,
          periodId: form.periodId,
          action: actionMode === 'CALIBRATE' ? 'COUNCIL_CALIBRATE' : 'COUNCIL_APPROVE',
          actorId: session.userId,
          previousState: form.status,
          newState: nextStatus,
          comment:
            (councilNote
              ? `${councilNote}${diffSummary}`
              : actionMode === 'CALIBRATE'
              ? `Hội đồng HR cân chỉnh Bell-curve: ${finalScore}/100 • Hạng ${finalGrade || '—'}${diffSummary}`
              : `Hội đồng HR chốt điểm chung cuộc ${finalScore}/100 • Xếp loại chính thức hạng ${finalGrade || '—'}${diffSummary}`),
          changes: changes as unknown as Prisma.InputJsonValue,
        },
      }),
    ];

    if (approvedIds.length > 0) {
      txOps.push(
        prisma.rewardProposal.updateMany({
          where: { id: { in: approvedIds }, formId: form.id },
          data: { status: 'APPROVED' },
        })
      );
    }
    if (rejectedIds.length > 0) {
      txOps.push(
        prisma.rewardProposal.updateMany({
          where: { id: { in: rejectedIds }, formId: form.id },
          data: { status: 'REJECTED' },
        })
      );
    }

    if (actionMode === 'COMPLETE') {
      txOps.push(
        prisma.notification.create({
          data: {
            employeeId: form.employee.id,
            periodId: form.periodId,
            title: 'Hội đồng nhân sự đã chốt kết quả đánh giá',
            message: `Kết quả đánh giá kỳ "${form.period.name}" của bạn đã được hội đồng nhân sự chốt chính thức: ${finalScore}/100 điểm • Xếp loại hạng ${finalGrade || '—'}.`,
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
      return NextResponse.json({ error: 'Không thể tải lại phiếu sau khi phê duyệt' }, { status: 500 });
    }

    return NextResponse.json({
      message:
        actionMode === 'CALIBRATE'
          ? `Đã lưu cân chỉnh thứ hạng cho ${form.employee.fullName}: ${finalScore}/100 • Hạng ${finalGrade || '—'}!`
          : `Đã chốt kết quả chính thức cho ${form.employee.fullName}: ${finalScore}/100 • Hạng ${finalGrade || '—'}!`,
      form: {
        ...updatedForm,
        approvedGoals: goalsStub[0]?.approvedGoals || [],
        ...getPeriodLocks(updatedForm.period, updatedForm.status),
      },
      gradingScales,
    });
  } catch (error) {
    console.error('Error finalizing council approval:', error);
    return NextResponse.json({ error: 'Lỗi hội đồng phê duyệt chốt kết quả' }, { status: 500 });
  }
}
