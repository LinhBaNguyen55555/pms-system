import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_FORM_INCLUDE,
  getPeriodLocks,
  parsePositiveInt,
  resolveGrade,
} from '@/lib/evaluation-utils';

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
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền phê duyệt chốt kết quả' }, { status: 403 });
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const councilNote = typeof body.councilNote === 'string' ? body.councilNote.trim() : '';
    const rewardDecisions = Array.isArray(body.rewardDecisions) ? body.rewardDecisions : [];

    const form = await prisma.evaluationForm.findUnique({
      where: { id: formId },
      include: {
        period: true,
        employee: {
          select: { id: true, code: true, fullName: true, managerId: true },
        },
        rewardProposals: true,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }

    const canApproveDirectlyWithoutManager =
      form.employee.managerId === null && form.status === 'SELF_SUBMITTED';

    if (
      form.status !== 'MANAGER_REVIEWED' &&
      form.status !== 'COMPLETED' &&
      !canApproveDirectlyWithoutManager
    ) {
      return NextResponse.json(
        { error: 'Phiếu đánh giá phải được Trưởng bộ phận chấm đối chiếu xong trước khi Hội đồng chốt kết quả' },
        { status: 400 }
      );
    }

    const gradingScales = await prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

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

    const updatedForm = await prisma.$transaction(async (tx) => {
      for (const dec of decisionUpdates) {
        await tx.rewardProposal.update({
          where: { id: dec.id },
          data: { status: dec.status },
        });
      }

      await tx.approvalLog.create({
        data: {
          formId: form.id,
          action: 'COUNCIL_APPROVE',
          actorId: session.userId,
          previousState: form.status,
          newState: 'COMPLETED',
          comment:
            councilNote ||
            `Hội đồng HR chốt điểm chung cuộc ${finalScore}/100 • Xếp loại chính thức Hạng ${finalGrade || '—'}`,
        },
      });

      await tx.notification.create({
        data: {
          employeeId: form.employee.id,
          periodId: form.periodId,
          title: 'Hội đồng Nhân sự đã chốt kết quả đánh giá',
          message: `Kết quả đánh giá kỳ "${form.period.name}" của bạn đã được Hội đồng Nhân sự chốt chính thức: ${finalScore}/100 điểm • Xếp loại Hạng ${finalGrade || '—'}.`,
          type: 'COMPLETED',
          senderName: session.fullName || 'Hội đồng Nhân sự',
        },
      });

      return tx.evaluationForm.update({
        where: { id: form.id },
        data: {
          finalScore,
          finalGrade,
          councilNote: councilNote || null,
          status: 'COMPLETED',
        },
        include: EVALUATION_FORM_INCLUDE,
      });
    });

    return NextResponse.json({
      message: `Đã chốt kết quả chính thức cho ${form.employee.fullName}: ${finalScore}/100 • Hạng ${finalGrade || '—'}!`,
      form: {
        ...updatedForm,
        ...getPeriodLocks(updatedForm.period, updatedForm.status),
      },
      gradingScales,
    });
  } catch (error) {
    console.error('Error finalizing council approval:', error);
    return NextResponse.json({ error: 'Lỗi Hội đồng phê duyệt chốt kết quả' }, { status: 500 });
  }
}
