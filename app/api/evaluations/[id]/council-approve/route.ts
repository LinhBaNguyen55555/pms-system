import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  calculateWeightedScore,
  evaluationFormInclude,
  resolveGrade,
} from '@/lib/evaluation-utils';

const VALID_REWARD_TYPES = ['NONE', 'KHEN_THUONG', 'TANG_LUONG', 'THANG_CHUC', 'DAO_TAO_LAI'];

// POST /api/evaluations/[id]/council-approve
// Hội đồng Nhân sự (HR) chấm điểm Trưởng bộ phận, rà soát/điều chỉnh xếp loại (kèm lý do), duyệt đãi ngộ & chốt khóa dữ liệu
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền chấm Trưởng bộ phận và chốt kết quả chính thức!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const formId = parseInt(id, 10);
    if (isNaN(formId)) {
      return NextResponse.json({ error: 'ID phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const form = await prisma.evaluationForm.findUnique({
      where: { id: formId },
      include: {
        period: true,
        employee: {
          include: {
            position: true,
            user: { include: { role: true } },
          },
        },
        details: true,
        rewardProposals: true,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }

    if (form.status === 'COMPLETED') {
      return NextResponse.json(
        { error: 'Phiếu đánh giá đã được chốt chính thức và khóa vĩnh viễn, không thể chỉnh sửa!' },
        { status: 403 }
      );
    }

    const isManagerOrHead =
      form.employee.user?.role?.name === 'MANAGER' ||
      form.employee.position?.code === 'HEAD';

    // Với nhân viên thường, bắt buộc Trưởng bộ phận đã chấm (MANAGER_REVIEWED) trước khi Hội đồng rà soát chốt
    if (!isManagerOrHead && form.status !== 'MANAGER_REVIEWED') {
      return NextResponse.json(
        { error: 'Phiếu nhân viên phải được Trưởng bộ phận chấm điểm trước khi Hội đồng phê duyệt!' },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const {
      details, // Dùng khi Hội đồng trực tiếp chấm điểm cho Trưởng bộ phận
      managerNote,
      adjustedFinalScore,
      adjustedFinalGrade,
      adjustmentReason,
      rewardDecision = 'APPROVED', // 'APPROVED' | 'REJECTED'
      rewardProposal, // Optional: nếu Hội đồng tạo/cập nhật đề xuất đãi ngộ cho Trưởng bộ phận
      finalize = true,
      comment,
    } = body;

    const scales = await prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } });

    // Nếu là chấm điểm cho Trưởng bộ phận (gửi kèm details điểm 1-5)
    let computedManagerScore = form.managerTotalScore;
    const detailScoreMap = new Map<number, number>();
    if (Array.isArray(details) && details.length > 0) {
      const validIds = new Set(form.details.map((d) => d.id));
      for (const item of details) {
        const dId = Number(item.detailId);
        const sc = Number(item.managerScore);
        if (!validIds.has(dId)) {
          return NextResponse.json({ error: `Tiêu chí #${dId} không thuộc phiếu này!` }, { status: 400 });
        }
        if (isNaN(sc) || sc < 1 || sc > 5) {
          return NextResponse.json(
            { error: 'Điểm chấm của Hội đồng cho mỗi tiêu chí phải từ 1 đến 5!' },
            { status: 400 }
          );
        }
        detailScoreMap.set(dId, sc);
      }
      for (const d of form.details) {
        if (!detailScoreMap.has(d.id)) {
          return NextResponse.json(
            { error: 'Vui lòng chấm đầy đủ điểm cho tất cả tiêu chí!' },
            { status: 400 }
          );
        }
      }
      computedManagerScore = calculateWeightedScore(
        form.details.map((d) => ({ weight: d.weight, score: detailScoreMap.get(d.id) }))
      );
    } else if (isManagerOrHead && (computedManagerScore === null || computedManagerScore === undefined)) {
      return NextResponse.json(
        { error: 'Vui lòng nhập điểm đánh giá cho Trưởng bộ phận!' },
        { status: 400 }
      );
    }

    // Kiểm tra nhận xét khi Hội đồng chấm Trưởng bộ phận
    const finalNoteText =
      managerNote !== undefined ? String(managerNote).trim() : form.managerNote || '';
    if (isManagerOrHead && Array.isArray(details) && details.length > 0 && !finalNoteText) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nhận xét của Hội đồng đối với Trưởng bộ phận!' },
        { status: 400 }
      );
    }

    // Xác định điểm và xếp loại chính thức
    const baseScore = computedManagerScore ?? form.finalScore ?? 0;
    const baseGrade = resolveGrade(baseScore, scales);

    const hasCustomScore =
      adjustedFinalScore !== undefined &&
      adjustedFinalScore !== null &&
      Math.abs(Number(adjustedFinalScore) - baseScore) > 0.01;
    const hasCustomGrade =
      adjustedFinalGrade !== undefined &&
      adjustedFinalGrade !== null &&
      String(adjustedFinalGrade).trim() !== '' &&
      String(adjustedFinalGrade).trim() !== baseGrade;

    if ((hasCustomScore || hasCustomGrade) && (!adjustmentReason || !String(adjustmentReason).trim())) {
      return NextResponse.json(
        { error: 'Khi điều chỉnh điểm hoặc xếp loại so với kết quả dự kiến, bắt buộc phải ghi rõ lý do điều chỉnh!' },
        { status: 400 }
      );
    }

    const finalScore =
      adjustedFinalScore !== undefined && adjustedFinalScore !== null
        ? Math.round(Number(adjustedFinalScore) * 100) / 100
        : baseScore;

    if (isNaN(finalScore) || finalScore < 0 || finalScore > 100) {
      return NextResponse.json({ error: 'Điểm chốt chính thức phải nằm trong khoảng 0 - 100!' }, { status: 400 });
    }

    const finalGrade =
      adjustedFinalGrade && String(adjustedFinalGrade).trim()
        ? String(adjustedFinalGrade).trim().toUpperCase()
        : resolveGrade(finalScore, scales);

    if (rewardProposal?.type && !VALID_REWARD_TYPES.includes(String(rewardProposal.type))) {
      return NextResponse.json({ error: 'Loại đề xuất đãi ngộ không hợp lệ!' }, { status: 400 });
    }

    const previousState = form.status;
    const nextState = finalize ? 'COMPLETED' : 'MANAGER_REVIEWED';
    const normalizedRewardDecision = rewardDecision === 'REJECTED' ? 'REJECTED' : 'APPROVED';

    const updated = await prisma.$transaction(async (tx) => {
      if (detailScoreMap.size > 0) {
        for (const d of form.details) {
          await tx.evaluationDetail.update({
            where: { id: d.id },
            data: { managerScore: detailScoreMap.get(d.id)! },
          });
        }
      }

      if (rewardProposal?.type) {
        await tx.rewardProposal.deleteMany({ where: { formId: form.id, status: 'PENDING' } });
        if (rewardProposal.type !== 'NONE') {
          await tx.rewardProposal.create({
            data: {
              formId: form.id,
              type: String(rewardProposal.type),
              reason: rewardProposal.reason ? String(rewardProposal.reason).trim() : null,
              status: finalize ? normalizedRewardDecision : 'PENDING',
            },
          });
        }
      } else if (finalize) {
        await tx.rewardProposal.updateMany({
          where: { formId: form.id, status: 'PENDING' },
          data: { status: normalizedRewardDecision },
        });
      }

      const f = await tx.evaluationForm.update({
        where: { id: form.id },
        data: {
          managerTotalScore: computedManagerScore,
          finalScore,
          finalGrade,
          managerNote: finalNoteText || null,
          status: nextState,
        },
        include: evaluationFormInclude,
      });

      const actionName =
        hasCustomScore || hasCustomGrade
          ? 'COUNCIL_ADJUST'
          : isManagerOrHead && detailScoreMap.size > 0
          ? 'COUNCIL_SCORE_MANAGER'
          : 'COUNCIL_APPROVE';

      const logParts: string[] = [];
      if (detailScoreMap.size > 0) {
        logParts.push(`Hội đồng chấm điểm Trưởng bộ phận: ${computedManagerScore}/100`);
      }
      if (hasCustomScore || hasCustomGrade) {
        logParts.push(
          `Điều chỉnh kết quả từ ${baseScore} (${baseGrade}) thành ${finalScore} (${finalGrade}). Lý do: ${String(
            adjustmentReason
          ).trim()}`
        );
      } else {
        logParts.push(`Kết quả chốt: ${finalScore}/100 (Hạng ${finalGrade})`);
      }
      if (form.rewardProposals.length > 0 && !rewardProposal) {
        logParts.push(`Đãi ngộ: ${normalizedRewardDecision}`);
      }
      if (comment && String(comment).trim()) {
        logParts.push(String(comment).trim());
      }

      await tx.approvalLog.create({
        data: {
          formId: form.id,
          action: actionName,
          actorId: session.userId,
          previousState,
          newState: nextState,
          comment: logParts.join(' • '),
        },
      });

      return f;
    });

    return NextResponse.json({
      message: finalize
        ? `Đã chốt kết quả chính thức (${finalScore}/100 - Hạng ${finalGrade}) và khóa dữ liệu!`
        : `Đã lưu rà soát của Hội đồng (${finalScore}/100 - Hạng ${finalGrade})!`,
      form: updated,
    });
  } catch (error) {
    console.error('Error approving evaluation by council:', error);
    return NextResponse.json({ error: 'Lỗi phê duyệt kết quả đánh giá' }, { status: 500 });
  }
}
