import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST /api/evaluations/council-batch-finalize — Hội đồng chốt hàng loạt toàn bộ phiếu MANAGER_REVIEWED trong kỳ
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền chốt kết quả hàng loạt!' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodId = parseInt(String(body.periodId), 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'Vui lòng chọn kỳ đánh giá hợp lệ!' }, { status: 400 });
    }

    const targets = await prisma.evaluationForm.findMany({
      where: { periodId, status: 'MANAGER_REVIEWED' },
      select: { id: true, finalScore: true, managerTotalScore: true, finalGrade: true },
    });

    if (targets.length === 0) {
      return NextResponse.json(
        { error: 'Không có phiếu nào đang ở trạng thái chờ Hội đồng chốt trong kỳ này!' },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      const targetIds = targets.map((t) => t.id);

      await tx.rewardProposal.updateMany({
        where: { formId: { in: targetIds }, status: 'PENDING' },
        data: { status: 'APPROVED' },
      });

      await tx.evaluationForm.updateMany({
        where: { id: { in: targetIds } },
        data: { status: 'COMPLETED' },
      });

      await tx.approvalLog.createMany({
        data: targets.map((t) => ({
          formId: t.id,
          action: 'COUNCIL_APPROVE',
          actorId: session.userId,
          previousState: 'MANAGER_REVIEWED',
          newState: 'COMPLETED',
          comment: `Hội đồng Nhân sự chốt đồng loạt kết quả chính thức (${t.finalScore ?? t.managerTotalScore ?? 0}/100 - Hạng ${t.finalGrade || '—'}).`,
        })),
      });
    });

    return NextResponse.json({
      message: `Đã chốt chính thức và khóa dữ liệu cho ${targets.length} phiếu đánh giá!`,
      finalizedCount: targets.length,
    });
  } catch (error) {
    console.error('Error batch finalizing evaluations:', error);
    return NextResponse.json({ error: 'Lỗi chốt kết quả hàng loạt' }, { status: 500 });
  }
}
