import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { resolveGrade } from '@/lib/evaluation-utils';

// PUT /api/feedbacks/[id] — Hội đồng / Trưởng bộ phận tiếp nhận và xử lý phản hồi
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || (session.role !== 'HR' && session.role !== 'MANAGER')) {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) hoặc Trưởng bộ phận mới có quyền xử lý phản hồi!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const feedbackId = parseInt(id, 10);
    if (isNaN(feedbackId)) {
      return NextResponse.json({ error: 'ID phản hồi không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.evaluationFeedback.findUnique({
      where: { id: feedbackId },
      include: {
        employee: { select: { id: true, managerId: true } },
        form: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy phản hồi' }, { status: 404 });
    }

    if (session.role === 'MANAGER') {
      if (existing.employee.managerId !== session.employeeId || existing.employeeId === session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn chỉ có quyền phản hồi cho nhân viên thuộc quản lý trực tiếp!' },
          { status: 403 }
        );
      }
    }

    const body = await request.json();
    const { status, response, adjustedFinalScore, adjustedFinalGrade } = body;

    if (status !== 'RESOLVED' && status !== 'REJECTED') {
      return NextResponse.json({ error: 'Trạng thái xử lý phản hồi phải là RESOLVED hoặc REJECTED!' }, { status: 400 });
    }

    if (!response || !String(response).trim()) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nội dung giải trình / phản hồi tới nhân sự!' },
        { status: 400 }
      );
    }

    const wantsScoreUpdate =
      (adjustedFinalScore !== undefined && adjustedFinalScore !== null) ||
      (adjustedFinalGrade !== undefined && adjustedFinalGrade !== null && String(adjustedFinalGrade).trim() !== '');

    if (wantsScoreUpdate && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền điều chỉnh điểm/xếp loại sau khi phản hồi!' },
        { status: 403 }
      );
    }

    const scales = wantsScoreUpdate
      ? await prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } })
      : [];

    const updated = await prisma.$transaction(async (tx) => {
      const fb = await tx.evaluationFeedback.update({
        where: { id: feedbackId },
        data: {
          status,
          response: String(response).trim(),
        },
        include: {
          employee: { include: { department: true, position: true } },
          form: { include: { period: true } },
        },
      });

      let extraLog = '';
      if (wantsScoreUpdate && status === 'RESOLVED') {
        const newScore =
          adjustedFinalScore !== undefined && adjustedFinalScore !== null
            ? Math.round(Number(adjustedFinalScore) * 100) / 100
            : existing.form.finalScore ?? 0;
        const newGrade =
          adjustedFinalGrade && String(adjustedFinalGrade).trim()
            ? String(adjustedFinalGrade).trim().toUpperCase()
            : resolveGrade(newScore, scales);

        await tx.evaluationForm.update({
          where: { id: existing.formId },
          data: {
            finalScore: newScore,
            finalGrade: newGrade,
          },
        });
        extraLog = ` (Điều chỉnh kết quả sau phúc khảo thành ${newScore}/100 - Hạng ${newGrade})`;
      }

      await tx.approvalLog.create({
        data: {
          formId: existing.formId,
          action: status === 'RESOLVED' ? 'FEEDBACK_RESOLVED' : 'FEEDBACK_REJECTED',
          actorId: session.userId,
          previousState: existing.form.status,
          newState: existing.form.status,
          comment: `Xử lý phản hồi [${status}]: ${String(response).trim()}${extraLog}`,
        },
      });

      return fb;
    });

    return NextResponse.json({
      message:
        status === 'RESOLVED'
          ? 'Đã xử lý và chấp nhận giải quyết phản hồi!'
          : 'Đã ghi nhận phản hồi từ chối kiến nghị!',
      feedback: updated,
    });
  } catch (error) {
    console.error('Error resolving feedback:', error);
    return NextResponse.json({ error: 'Lỗi xử lý phản hồi kết quả' }, { status: 500 });
  }
}
