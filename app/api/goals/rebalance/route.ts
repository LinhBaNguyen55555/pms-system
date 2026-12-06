import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { getGoalPeriodState } from '@/lib/goal-utils';

// POST: Tự động cân đối tỷ trọng các mục tiêu còn mở để tổng KPI kỳ đạt đúng 100%
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const periodId = parsePositiveInt(body?.periodId as string | number | null | undefined);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const lockState = getGoalPeriodState(period);
    if (lockState.isGoalLocked) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá chưa mở chính thức, đã đóng hoặc hết hạn đăng ký KPI đầu kỳ!' },
        { status: 403 }
      );
    }

    const goals = await prisma.employeeGoal.findMany({
      where: {
        employeeId: session.employeeId,
        periodId,
      },
      orderBy: { id: 'asc' },
    });

    const lockedGoals = goals.filter(
      (g) => g.status === 'APPROVED' || g.status === 'SUBMITTED'
    );
    const editableGoals = goals.filter(
      (g) => g.status === 'DRAFT' || g.status === 'REVISION_REQUESTED'
    );

    if (editableGoals.length === 0) {
      return NextResponse.json(
        { error: 'Không có mục tiêu nháp hoặc cần sửa để cân đối tỷ trọng!' },
        { status: 400 }
      );
    }

    const lockedWeight = lockedGoals.reduce((sum, g) => sum + Number(g.weight), 0);
    const remaining = Math.round((100 - lockedWeight) * 100) / 100;
    const count = editableGoals.length;

    if (remaining < count * 0.01) {
      return NextResponse.json(
        { error: 'Phần tỷ trọng còn lại không đủ để chia tối thiểu 0.01% cho mỗi mục tiêu (đã đạt hoặc vượt 100%)!' },
        { status: 400 }
      );
    }
    const baseWeight = Math.floor((remaining * 100) / count) / 100;
    const firstRemainder = Math.round((remaining - baseWeight * count) * 100) / 100;

    await prisma.$transaction(
      editableGoals.map((goal, idx) =>
        prisma.employeeGoal.update({
          where: { id: goal.id },
          data: {
            weight: idx === 0 ? Math.round((baseWeight + firstRemainder) * 100) / 100 : baseWeight,
          },
        })
      )
    );

    return NextResponse.json({
      message: 'Đã tự động cân đối tổng tỷ trọng KPI về đúng 100%!',
    });
  } catch (error) {
    console.error('Error rebalancing employee goals:', error);
    return NextResponse.json({ error: 'Lỗi cân đối tỷ trọng KPI' }, { status: 500 });
  }
}
