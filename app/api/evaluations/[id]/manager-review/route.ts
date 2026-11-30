import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  calculateWeightedScore,
  evaluationFormInclude,
  resolveGrade,
} from '@/lib/evaluation-utils';

const VALID_REWARD_TYPES = ['NONE', 'KHEN_THUONG', 'TANG_LUONG', 'THANG_CHUC', 'DAO_TAO_LAI'];

// POST /api/evaluations/[id]/manager-review
// Trưởng bộ phận chấm điểm đối chiếu, nhập nhận xét bắt buộc, xếp loại dự kiến & đề xuất đãi ngộ gửi Hội đồng
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || (session.role !== 'MANAGER' && session.role !== 'HR')) {
      return NextResponse.json(
        { error: 'Chỉ Trưởng bộ phận hoặc Hội đồng Nhân sự mới có quyền chấm điểm đánh giá!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const formId = parseInt(id, 10);
    if (isNaN(formId)) {
      return NextResponse.json({ error: 'ID phiếu đánh giá không hợp lệ!' }, { status: 400 });
    }

    const form = await prisma.evaluationForm.findUnique({
      where: { id: formId },
      include: {
        period: true,
        employee: { select: { id: true, managerId: true, fullName: true } },
        details: true,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá!' }, { status: 404 });
    }

    if (session.role === 'MANAGER') {
      if (form.employeeId === session.employeeId || form.employee.managerId !== session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn không có quyền chấm điểm cho nhân viên không thuộc quản lý trực tiếp!' },
          { status: 403 }
        );
      }
    }

    if (form.period.status === 'CLOSED') {
      return NextResponse.json({ error: 'Kỳ đánh giá đã đóng, không thể chấm điểm!' }, { status: 403 });
    }

    if (form.status === 'COMPLETED') {
      return NextResponse.json(
        { error: 'Phiếu đã được Hội đồng xét duyệt hoàn tất, không thể chỉnh sửa!' },
        { status: 403 }
      );
    }

    if (form.status !== 'SELF_SUBMITTED' && form.status !== 'MANAGER_REVIEWED') {
      return NextResponse.json(
        { error: 'Nhân viên chưa nộp phiếu tự đánh giá cuối kỳ, chưa thể tiến hành chấm điểm đối chiếu!' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { details, managerNote, rewardProposal } = body;

    if (!managerNote || !String(managerNote).trim()) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nhận xét đánh giá của Trưởng bộ phận (bắt buộc)!' },
        { status: 400 }
      );
    }

    if (!Array.isArray(details) || details.length === 0) {
      return NextResponse.json({ error: 'Thiếu điểm chấm cho các tiêu chí!' }, { status: 400 });
    }

    const scoreMap = new Map<number, number>();
    const validDetailIds = new Set(form.details.map((d) => d.id));

    for (const item of details) {
      const dId = Number(item.detailId);
      const score = Number(item.managerScore);
      if (!validDetailIds.has(dId)) {
        return NextResponse.json({ error: `Tiêu chí #${dId} không thuộc phiếu này!` }, { status: 400 });
      }
      if (isNaN(score) || score < 1 || score > 5) {
        return NextResponse.json(
          { error: 'Điểm chấm của Trưởng bộ phận cho mỗi tiêu chí phải nằm trong thang 1 - 5!' },
          { status: 400 }
        );
      }
      scoreMap.set(dId, score);
    }

    for (const d of form.details) {
      if (!scoreMap.has(d.id)) {
        return NextResponse.json(
          { error: 'Vui lòng chấm đầy đủ điểm cho tất cả các tiêu chí trong phiếu!' },
          { status: 400 }
        );
      }
    }

    const rewardType = rewardProposal?.type ? String(rewardProposal.type) : 'NONE';
    if (!VALID_REWARD_TYPES.includes(rewardType)) {
      return NextResponse.json({ error: 'Loại đề xuất đãi ngộ không hợp lệ!' }, { status: 400 });
    }

    if (rewardType !== 'NONE' && (!rewardProposal?.reason || !String(rewardProposal.reason).trim())) {
      return NextResponse.json(
        { error: 'Vui lòng nhập lý do chi tiết cho đề xuất đãi ngộ!' },
        { status: 400 }
      );
    }

    const scales = await prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } });
    const managerTotalScore = calculateWeightedScore(
      form.details.map((d) => ({ weight: d.weight, score: scoreMap.get(d.id) }))
    );
    const finalScore = managerTotalScore;
    const finalGrade = resolveGrade(finalScore, scales);
    const previousState = form.status;
    const cleanNote = String(managerNote).trim();

    const updatedForm = await prisma.$transaction(async (tx) => {
      for (const d of form.details) {
        await tx.evaluationDetail.update({
          where: { id: d.id },
          data: { managerScore: scoreMap.get(d.id)! },
        });
      }

      // Cập nhật đề xuất đãi ngộ gửi Hội đồng
      await tx.rewardProposal.deleteMany({
        where: { formId: form.id, status: 'PENDING' },
      });

      if (rewardType !== 'NONE') {
        await tx.rewardProposal.create({
          data: {
            formId: form.id,
            type: rewardType,
            reason: String(rewardProposal.reason).trim(),
            status: 'PENDING',
          },
        });
      }

      const updated = await tx.evaluationForm.update({
        where: { id: form.id },
        data: {
          managerTotalScore,
          finalScore,
          finalGrade,
          managerNote: cleanNote,
          status: 'MANAGER_REVIEWED',
        },
        include: evaluationFormInclude,
      });

      await tx.approvalLog.create({
        data: {
          formId: form.id,
          action: 'MANAGER_EVALUATE',
          actorId: session.userId,
          previousState,
          newState: 'MANAGER_REVIEWED',
          comment: `Trưởng bộ phận hoàn thành chấm điểm (${managerTotalScore}/100 - Hạng dự kiến ${finalGrade})${
            rewardType !== 'NONE' ? ` và đề xuất đãi ngộ: ${rewardType}` : ''
          }. Đã gửi Hội đồng xét duyệt.`,
        },
      });

      return updated;
    });

    return NextResponse.json({
      message: `Đã lưu kết quả chấm điểm (${managerTotalScore}/100 - Xếp loại ${finalGrade}) và gửi lên Hội đồng xét duyệt!`,
      form: updatedForm,
    });
  } catch (error) {
    console.error('Error submitting manager evaluation:', error);
    return NextResponse.json({ error: 'Lỗi lưu kết quả chấm điểm của Trưởng bộ phận' }, { status: 500 });
  }
}
