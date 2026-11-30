import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST /api/goals/submit — Nhân viên gửi bộ mục tiêu KPI cho Trưởng bộ phận duyệt
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { periodId } = await request.json();
    const pid = parseInt(String(periodId), 10);
    if (isNaN(pid)) {
      return NextResponse.json({ error: 'Kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: pid } });
    if (!period || period.status === 'CLOSED') {
      return NextResponse.json({ error: 'Kỳ đánh giá không tồn tại hoặc đã đóng!' }, { status: 400 });
    }

    const goals = await prisma.employeeGoal.findMany({
      where: { employeeId: session.employeeId, periodId: pid },
    });

    if (goals.length === 0) {
      return NextResponse.json({ error: 'Bạn chưa tạo mục tiêu KPI nào để gửi duyệt!' }, { status: 400 });
    }

    const totalWeight = goals.reduce((sum, g) => sum + Number(g.weight), 0);
    if (Math.abs(totalWeight - 100) > 0.01) {
      return NextResponse.json(
        {
          error: `Tổng trọng số bộ KPI phải đạt đúng 100% trước khi gửi Trưởng bộ phận duyệt! Hiện tại: ${totalWeight.toFixed(1)}%.`,
        },
        { status: 400 }
      );
    }

    const submittableIds = goals
      .filter((g) => g.status === 'DRAFT' || g.status === 'REVISION_REQUESTED')
      .map((g) => g.id);

    if (submittableIds.length === 0) {
      return NextResponse.json(
        { error: 'Tất cả mục tiêu KPI của bạn đã được gửi duyệt hoặc phê duyệt!' },
        { status: 400 }
      );
    }

    await prisma.employeeGoal.updateMany({
      where: { id: { in: submittableIds } },
      data: {
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    return NextResponse.json({
      message: `Đã gửi ${submittableIds.length} mục tiêu KPI lên Trưởng bộ phận phê duyệt!`,
      submittedCount: submittableIds.length,
    });
  } catch (error) {
    console.error('Error submitting goals:', error);
    return NextResponse.json({ error: 'Lỗi gửi duyệt mục tiêu KPI' }, { status: 500 });
  }
}
