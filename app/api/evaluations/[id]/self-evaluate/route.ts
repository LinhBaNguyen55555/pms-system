import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildBatchSelfDetailsQuery,
  computeWeightedScore,
  fetchFullEvaluationForm,
  getPeriodLocks,
  parsePositiveInt,
  type AuditChangeItem,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// PUT: Nhân viên lưu nháp hoặc nộp phiếu tự đánh giá cuối kỳ (US-07)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const action = body.action === 'SUBMIT' ? 'SUBMIT' : 'DRAFT';
    const incomingDetails = Array.isArray(body.details) ? body.details : null;

    if (!incomingDetails) {
      return NextResponse.json({ error: 'Dữ liệu điểm chi tiết không hợp lệ' }, { status: 400 });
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
              fullName: true,
              code: true,
              managerId: true,
            },
          },
          details: {
            include: { criterion: { select: { name: true } } },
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

    if (form.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Bạn chỉ có thể tự đánh giá trên phiếu của chính mình' }, { status: 403 });
    }

    const locks = getPeriodLocks(form.period, form.status);
    if (locks.isSelfReviewLocked) {
      return NextResponse.json(
        { error: 'Phiếu tự đánh giá đã bị khóa (đã nộp hoặc hết hạn tự đánh giá)' },
        { status: 403 }
      );
    }

    const validDetailIds = new Set(form.details.map((d) => d.id));
    const scoreUpdates = new Map<number, { selfScore: number | null; note?: string | null }>();

    for (const item of incomingDetails) {
      const detailId = parsePositiveInt(item?.detailId);
      if (!detailId || !validDetailIds.has(detailId)) {
        return NextResponse.json({ error: 'Tồn tại mã tiêu chí không thuộc phiếu đánh giá này' }, { status: 400 });
      }

      let selfScore: number | null = null;
      if (item.selfScore !== null && item.selfScore !== undefined && item.selfScore !== '') {
        const parsed = Number(item.selfScore);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5) {
          return NextResponse.json(
            { error: 'Điểm tự đánh giá cho mỗi tiêu chí phải nằm trong thang 1 đến 5' },
            { status: 400 }
          );
        }
        selfScore = Math.round(parsed * 100) / 100;
      }

      const note =
        item.note !== undefined
          ? (typeof item.note === 'string' && item.note.trim() ? item.note.trim() : null)
          : undefined;

      scoreUpdates.set(detailId, { selfScore, note });
    }

    const mergedDetails = form.details.map((d) => {
      const patch = scoreUpdates.get(d.id);
      return {
        id: d.id,
        weight: d.weight,
        criterionName: d.criterion.name,
        selfScore: patch !== undefined ? patch.selfScore : d.selfScore,
        note: patch !== undefined && patch.note !== undefined ? patch.note : d.note,
      };
    });

    if (action === 'SUBMIT') {
      if (mergedDetails.length === 0) {
        return NextResponse.json(
          { error: 'Phiếu đánh giá chưa có tiêu chí nào để nộp!' },
          { status: 400 }
        );
      }
      const missing = mergedDetails.filter((d) => d.selfScore === null);
      if (missing.length > 0) {
        return NextResponse.json(
          { error: `Vui lòng chấm đủ điểm cho tất cả tiêu chí trước khi nộp (còn ${missing.length} tiêu chí chưa chấm)` },
          { status: 400 }
        );
      }
    }

    const selfTotalScore = computeWeightedScore(
      mergedDetails.map((d) => ({ score: d.selfScore, weight: d.weight }))
    );

    const nextStatus = action === 'SUBMIT' ? 'SELF_SUBMITTED' : 'DRAFT';
    const batchPatches = mergedDetails
      .filter((item) => scoreUpdates.has(item.id))
      .map((item) => {
        const patch = scoreUpdates.get(item.id)!;
        return {
          id: item.id,
          selfScore: patch.selfScore,
          hasNote: patch.note !== undefined,
          note: patch.note ?? null,
        };
      });

    const scoreChanges: AuditChangeItem[] = [];
    for (const d of form.details) {
      const patch = scoreUpdates.get(d.id);
      if (patch && patch.selfScore !== d.selfScore) {
        scoreChanges.push({
          label: `Tiêu chí tự chấm: ${d.criterion.name}`,
          before: d.selfScore !== null ? `${d.selfScore}/5` : 'Chưa chấm',
          after: patch.selfScore !== null ? `${patch.selfScore}/5` : 'Trống',
        });
      }
    }
    if (form.selfTotalScore !== selfTotalScore) {
      scoreChanges.push({
        label: 'Tổng điểm tự chấm (100)',
        before: form.selfTotalScore !== null ? `${form.selfTotalScore}` : 'Chưa chấm',
        after: selfTotalScore !== null ? `${selfTotalScore}` : '—',
      });
    }

    const batchDetailsQuery = buildBatchSelfDetailsQuery(form.id, batchPatches);
    const txOps: Prisma.PrismaPromise<unknown>[] = [];
    if (batchDetailsQuery) txOps.push(batchDetailsQuery);
    txOps.push(
      prisma.evaluationForm.update({
        where: { id: form.id },
        data: {
          selfTotalScore,
          status: nextStatus,
        },
      })
    );

    if (action === 'SUBMIT' || scoreChanges.length > 0) {
      const diffSummary =
        scoreChanges.length > 0
          ? ` (${scoreChanges.map((c) => `${c.label}: ${c.before} → ${c.after}`).slice(0, 4).join('; ')})`
          : '';

      txOps.push(
        prisma.approvalLog.create({
          data: {
            formId: form.id,
            periodId: form.periodId,
            action: action === 'SUBMIT' ? 'SELF_SUBMIT' : 'SELF_SCORE_EDIT',
            actorId: session.userId,
            previousState: form.status,
            newState: nextStatus,
            comment:
              action === 'SUBMIT'
                ? `Nhân viên nộp bản tự đánh giá (điểm quy đổi: ${selfTotalScore ?? 0}/100)${diffSummary}`
                : `Lưu nháp chỉnh sửa điểm tự chấm${diffSummary}`,
            changes: scoreChanges as unknown as Prisma.InputJsonValue,
          },
        })
      );
    }

    if (action === 'SUBMIT' && form.employee.managerId) {
      txOps.push(
        prisma.notification.create({
          data: {
            employeeId: form.employee.managerId,
            periodId: form.periodId,
            title: 'Nhân viên đã nộp phiếu tự đánh giá',
            message: `${form.employee.fullName} (${form.employee.code}) đã nộp bản tự đánh giá kỳ "${form.period.name}" (${selfTotalScore ?? 0}/100 điểm). Vui lòng chấm điểm đối chiếu.`,
            type: 'SELF_SUBMITTED',
            senderName: form.employee.fullName,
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

    const enrichedForm = {
      ...updatedForm,
      approvedGoals: goalsStub[0]?.approvedGoals || [],
      ...getPeriodLocks(updatedForm.period, updatedForm.status),
    };

    return NextResponse.json({
      message:
        action === 'SUBMIT'
          ? 'Đã nộp phiếu tự đánh giá thành công! Biểu mẫu đã được khóa và chuyển cho quản lý trực tiếp.'
          : 'Đã lưu bản nháp tự đánh giá thành công!',
      form: enrichedForm,
      gradingScales,
      ...getPeriodLocks(updatedForm.period, updatedForm.status),
    });
  } catch (error) {
    console.error('Error saving self evaluation:', error);
    return NextResponse.json({ error: 'Lỗi lưu phiếu tự đánh giá' }, { status: 500 });
  }
}
