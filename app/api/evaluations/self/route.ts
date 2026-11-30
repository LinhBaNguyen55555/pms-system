import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  calculateWeightedScore,
  evaluationFormInclude,
  LOCKED_SELF_FORM_STATUSES,
} from '@/lib/evaluation-utils';

// POST /api/evaluations/self — Lưu nháp hoặc Nộp phiếu tự đánh giá cuối kỳ
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const body = await request.json();
    const { formId, action, details } = body;

    if (action !== 'DRAFT' && action !== 'SUBMIT') {
      return NextResponse.json({ error: 'Hành động không hợp lệ (DRAFT hoặc SUBMIT)!' }, { status: 400 });
    }

    const parsedFormId = parseInt(String(formId), 10);
    if (isNaN(parsedFormId)) {
      return NextResponse.json({ error: 'ID phiếu đánh giá không hợp lệ!' }, { status: 400 });
    }

    const form = await prisma.evaluationForm.findUnique({
      where: { id: parsedFormId },
      include: {
        period: true,
        details: true,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá!' }, { status: 404 });
    }

    if (form.employeeId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn không có quyền chỉnh sửa phiếu tự đánh giá của nhân viên khác!' },
        { status: 403 }
      );
    }

    if (form.period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã đóng, không thể lưu hoặc nộp phiếu!' },
        { status: 403 }
      );
    }

    if (LOCKED_SELF_FORM_STATUSES.has(form.status)) {
      return NextResponse.json(
        { error: 'Phiếu tự đánh giá đã được nộp và khóa chỉnh sửa!' },
        { status: 403 }
      );
    }

    if (!Array.isArray(details)) {
      return NextResponse.json({ error: 'Dữ liệu chi tiết điểm không hợp lệ!' }, { status: 400 });
    }

    const detailMap = new Map<number, { selfScore: number | null; note?: string | null }>();
    const validDetailIds = new Set(form.details.map((d) => d.id));

    for (const item of details) {
      const dId = Number(item.detailId);
      if (!validDetailIds.has(dId)) {
        return NextResponse.json({ error: `Tiêu chí #${dId} không thuộc phiếu đánh giá này!` }, { status: 400 });
      }
      let scoreVal: number | null = null;
      if (item.selfScore !== null && item.selfScore !== undefined && item.selfScore !== '') {
        scoreVal = Number(item.selfScore);
        if (isNaN(scoreVal) || scoreVal < 1 || scoreVal > 5) {
          return NextResponse.json(
            { error: 'Điểm tự đánh giá cho mỗi tiêu chí phải nằm trong thang từ 1 đến 5!' },
            { status: 400 }
          );
        }
      }
      detailMap.set(dId, {
        selfScore: scoreVal,
        note: item.note !== undefined ? String(item.note || '').trim() || null : undefined,
      });
    }

    if (action === 'SUBMIT') {
      for (const existingDetail of form.details) {
        const incoming = detailMap.get(existingDetail.id);
        const finalScoreValue = incoming ? incoming.selfScore : existingDetail.selfScore;
        if (finalScoreValue === null || finalScoreValue === undefined || finalScoreValue < 1 || finalScoreValue > 5) {
          return NextResponse.json(
            { error: 'Vui lòng chấm đầy đủ điểm (từ 1 - 5) cho tất cả các tiêu chí trước khi nộp phiếu!' },
            { status: 400 }
          );
        }
      }
    }

    const scoreItems = form.details.map((d) => {
      const incoming = detailMap.get(d.id);
      return {
        weight: d.weight,
        score: incoming !== undefined ? incoming.selfScore : d.selfScore,
      };
    });

    const selfTotalScore = calculateWeightedScore(scoreItems);
    const previousState = form.status;
    const newStatus = action === 'SUBMIT' ? 'SELF_SUBMITTED' : 'DRAFT';

    const updatedForm = await prisma.$transaction(async (tx) => {
      for (const d of form.details) {
        const incoming = detailMap.get(d.id);
        if (incoming) {
          await tx.evaluationDetail.update({
            where: { id: d.id },
            data: {
              selfScore: incoming.selfScore,
              ...(incoming.note !== undefined ? { note: incoming.note } : {}),
            },
          });
        }
      }

      const updated = await tx.evaluationForm.update({
        where: { id: form.id },
        data: {
          selfTotalScore,
          status: newStatus,
        },
        include: evaluationFormInclude,
      });

      if (action === 'SUBMIT') {
        await tx.approvalLog.create({
          data: {
            formId: form.id,
            action: 'SELF_SUBMIT',
            actorId: session.userId,
            previousState,
            newState: 'SELF_SUBMITTED',
            comment: `Nhân viên đã nộp phiếu tự đánh giá (Điểm tự chấm: ${selfTotalScore}/100).`,
          },
        });
      }

      return updated;
    });

    return NextResponse.json({
      message:
        action === 'SUBMIT'
          ? `Nộp phiếu tự đánh giá thành công! Tổng điểm: ${selfTotalScore}/100 (Phiếu đã khóa chỉnh sửa).`
          : `Đã lưu nháp phiếu tự đánh giá (Điểm tạm tính: ${selfTotalScore}/100).`,
      form: updatedForm,
    });
  } catch (error) {
    console.error('Error saving self evaluation:', error);
    return NextResponse.json({ error: 'Lỗi lưu phiếu tự đánh giá' }, { status: 500 });
  }
}
