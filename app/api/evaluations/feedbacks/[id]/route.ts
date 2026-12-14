import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatDateVN, parsePositiveInt, resolveGrade } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

const VALID_GRADES = new Set(['A', 'B', 'C', 'D']);

// PUT: Trưởng bộ phận (MANAGER) hoặc Hội đồng nhân sự (HR) xử lý & kết luận phiên phúc khảo (US-08 - Mục 7.3)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Bạn không có quyền xử lý phản hồi / khiếu nại đánh giá!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const feedbackId = parsePositiveInt(id);
    if (!feedbackId) {
      return NextResponse.json({ error: 'Mã yêu cầu phúc khảo không hợp lệ' }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
    if (status !== 'RESOLVED' && status !== 'REJECTED') {
      return NextResponse.json(
        { error: 'Trạng thái kết luận phúc khảo phải là RESOLVED hoặc REJECTED' },
        { status: 400 }
      );
    }

    const responseText = typeof body.response === 'string' ? body.response.trim() : '';
    if (responseText.length < 5) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nội dung giải trình / kết luận phiên phúc khảo (tối thiểu 5 ký tự)!' },
        { status: 400 }
      );
    }
    if (responseText.length > 2000) {
      return NextResponse.json(
        { error: 'Nội dung phản hồi không được vượt quá 2000 ký tự!' },
        { status: 400 }
      );
    }

    const hasScoreInput = body.adjustedScore !== undefined && body.adjustedScore !== null && body.adjustedScore !== '';
    const hasGradeInput = body.adjustedGrade !== undefined && body.adjustedGrade !== null && body.adjustedGrade !== '';

    if (session.role !== 'HR' && (hasScoreInput || hasGradeInput)) {
      return NextResponse.json(
        {
          error:
            'Chỉ hội đồng nhân sự mới có quyền điều chỉnh điểm số hoặc xếp loại chung cuộc sau phúc khảo!',
        },
        { status: 403 }
      );
    }

    const [gradingScales, hrRecipients] = await Promise.all([
      session.role === 'HR' && status === 'RESOLVED' && (hasScoreInput || hasGradeInput)
        ? prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } })
        : Promise.resolve([]),
      session.role === 'MANAGER'
        ? prisma.employee.findMany({
            where: {
              isActive: true,
              id: { not: session.employeeId || -1 },
              user: { role: { name: 'HR' } },
            },
            select: { id: true },
          })
        : Promise.resolve([]),
    ]);

    const responderName = session.fullName || session.username || session.role;
    const resolvedAt = new Date();

    const txResult = await prisma.$transaction(async (tx) => {
      // Khóa dòng phúc khảo để tránh HR và Manager ghi đè kết luận đồng thời (Issue 09)
      const locked = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "EvaluationFeedback" WHERE id = ${feedbackId} FOR UPDATE
      `;
      if (locked.length === 0) {
        return { status: 404 as const, payload: { error: 'Không tìm thấy yêu cầu phúc khảo' } };
      }

      const feedback = await tx.evaluationFeedback.findUnique({
        relationLoadStrategy: 'join',
        where: { id: feedbackId },
        include: {
          employee: {
            select: {
              id: true,
              code: true,
              fullName: true,
              managerId: true,
              department: { select: { name: true } },
            },
          },
          form: {
            include: {
              period: true,
            },
          },
        },
      });

      if (!feedback) {
        return { status: 404 as const, payload: { error: 'Không tìm thấy yêu cầu phúc khảo' } };
      }

      if (session.employeeId && feedback.employeeId === session.employeeId) {
        return {
          status: 403 as const,
          payload: { error: 'Bạn không thể tự xử lý đơn khiếu nại của chính mình!' },
        };
      }

      if (session.role === 'MANAGER' && feedback.employee.managerId !== session.employeeId) {
        return {
          status: 403 as const,
          payload: { error: 'Bạn chỉ có quyền xử lý phản hồi của nhân sự thuộc quyền quản lý trực tiếp!' },
        };
      }

      if (feedback.status !== 'PENDING') {
        return {
          status: 409 as const,
          payload: { error: 'Phiên phúc khảo này đã được người khác kết luận trước đó!' },
        };
      }

      // Read-only enforcement on CLOSED period (8.3)
      if (feedback.form.period.status === 'CLOSED' && (hasScoreInput || hasGradeInput)) {
        return {
          status: 403 as const,
          payload: {
            error:
              'Kỳ đánh giá đã khóa dữ liệu chỉ đọc (Read-only), không thể chỉnh sửa điểm số hoặc xếp loại lịch sử!',
          },
        };
      }

      let nextScore: number | undefined;
      let nextGrade: string | undefined;

      if (session.role === 'HR' && status === 'RESOLVED' && (hasScoreInput || hasGradeInput)) {
        if (hasScoreInput) {
          const parsedScore = Number(body.adjustedScore);
          if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
            return {
              status: 400 as const,
              payload: { error: 'Điểm chung cuộc điều chỉnh phải nằm trong khoảng từ 0 đến 100!' },
            };
          }
          nextScore = Math.round(parsedScore * 100) / 100;
          nextGrade = resolveGrade(nextScore, gradingScales)?.grade || feedback.form.finalGrade || undefined;
        }

        if (hasGradeInput) {
          const g = String(body.adjustedGrade).trim().toUpperCase();
          if (!VALID_GRADES.has(g)) {
            return {
              status: 400 as const,
              payload: { error: 'Xếp loại điều chỉnh phải là A, B, C hoặc D!' },
            };
          }
          nextGrade = g;
        }
      }

      const conditionalUpdate = await tx.evaluationFeedback.updateMany({
        where: { id: feedbackId, status: 'PENDING' },
        data: {
          status,
          response: responseText,
          respondedByName: responderName,
          respondedAt: resolvedAt,
        },
      });
      if (conditionalUpdate.count === 0) {
        return {
          status: 409 as const,
          payload: { error: 'Phiên phúc khảo này đã được người khác kết luận trước đó!' },
        };
      }

      const hasRecalibration = nextScore !== undefined || nextGrade !== undefined;

      if (hasRecalibration) {
        const finalScoreVal = nextScore ?? feedback.form.finalScore ?? undefined;
        const finalGradeVal = nextGrade ?? feedback.form.finalGrade ?? undefined;
        const appealSummaryLine = `[Phúc khảo ${formatDateVN(resolvedAt)}]: Cập nhật ${finalScoreVal ?? '—'}/100 (Hạng ${finalGradeVal ?? '—'}) — ${responseText}`;
        const combinedCouncilNote = feedback.form.councilNote
          ? `${feedback.form.councilNote}\n${appealSummaryLine}`
          : appealSummaryLine;

        await tx.evaluationForm.update({
          where: { id: feedback.formId },
          data: {
            ...(finalScoreVal !== undefined ? { finalScore: finalScoreVal } : {}),
            ...(finalGradeVal !== undefined ? { finalGrade: finalGradeVal } : {}),
            councilNote: combinedCouncilNote,
          },
        });
      }

      const logDetail =
        status === 'RESOLVED'
          ? hasRecalibration
            ? `Chấp thuận phúc khảo & Điều chỉnh kết quả thành ${nextScore ?? feedback.form.finalScore}/100 (Hạng ${nextGrade ?? feedback.form.finalGrade}): ${responseText}`
            : `Đã giải quyết phúc khảo: ${responseText}`
          : `Không chấp thuận khiếu nại: ${responseText}`;

      const appealChanges = [
        { label: 'Kết luận phúc khảo', before: feedback.status, after: status },
        ...(hasRecalibration
          ? [
              {
                label: 'Điểm chung cuộc (100)',
                before: `${feedback.form.finalScore ?? '—'}`,
                after: `${nextScore ?? feedback.form.finalScore ?? '—'}`,
              },
              {
                label: 'Xếp loại chính thức',
                before: feedback.form.finalGrade || '—',
                after: nextGrade || feedback.form.finalGrade || '—',
              },
            ]
          : []),
      ];

      await tx.approvalLog.create({
        data: {
          formId: feedback.formId,
          periodId: feedback.form.periodId,
          action: 'APPEAL',
          actorId: session.userId,
          previousState: feedback.status,
          newState: status,
          comment: logDetail,
          changes: appealChanges as unknown as Prisma.InputJsonValue,
        },
      });

      const recalibrationSuffix = hasRecalibration
        ? ` Điểm/xếp loại mới: ${nextScore ?? feedback.form.finalScore}/100 — Hạng ${nextGrade ?? feedback.form.finalGrade}.`
        : '';

      await tx.notification.create({
        data: {
          employeeId: feedback.employeeId,
          periodId: feedback.form.periodId,
          title: `Kết quả phúc khảo: ${feedback.form.period.name}`,
          message:
            status === 'RESOLVED'
              ? `${responderName} đã giải quyết yêu cầu phúc khảo của bạn.${recalibrationSuffix} Kết luận: "${responseText}"`
              : `${responderName} đã phản hồi không chấp thuận nội dung khiếu nại của bạn. Giải trình: "${responseText}"`,
          type: 'APPEAL_RESOLVED',
          senderName: responderName,
        },
      });

      if (session.role === 'MANAGER' && hrRecipients.length > 0) {
        await tx.notification.createMany({
          data: hrRecipients.map((hr) => ({
            employeeId: hr.id,
            periodId: feedback.form.periodId,
            title: `Trưởng bộ phận đã kết luận phúc khảo: ${feedback.employee.fullName}`,
            message: `${responderName} đã xử lý phản hồi của ${feedback.employee.fullName} (${status === 'RESOLVED' ? 'Đã giải quyết' : 'Không chấp thuận'}): "${responseText}"`,
            type: 'APPEAL',
            senderName: responderName,
          })),
        });
      }

      return { status: 200 as const };
    });

    if (txResult.status !== 200) {
      return NextResponse.json(txResult.payload, { status: txResult.status });
    }

    const updatedFeedback = await prisma.evaluationFeedback.findUnique({
      relationLoadStrategy: 'join',
      where: { id: feedbackId },
      include: {
        employee: {
          select: {
            id: true,
            code: true,
            fullName: true,
            email: true,
            managerId: true,
            department: { select: { id: true, name: true, code: true } },
            position: { select: { id: true, name: true, code: true } },
            manager: { select: { id: true, code: true, fullName: true } },
          },
        },
        form: {
          select: {
            id: true,
            periodId: true,
            status: true,
            selfTotalScore: true,
            managerTotalScore: true,
            finalScore: true,
            finalGrade: true,
            managerNote: true,
            councilNote: true,
            confirmedAt: true,
            period: {
              select: {
                id: true,
                name: true,
                startDate: true,
                endDate: true,
                status: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      message:
        status === 'RESOLVED'
          ? 'Đã giải quyết và gửi kết luận phúc khảo tới nhân sự!'
          : 'Đã ghi nhận kết quả không chấp thuận khiếu nại!',
      feedback: updatedFeedback,
    });
  } catch (error) {
    console.error('Error resolving evaluation feedback:', error);
    return NextResponse.json(
      { error: 'Lỗi khi xử lý phiên phúc khảo' },
      { status: 500 }
    );
  }
}
