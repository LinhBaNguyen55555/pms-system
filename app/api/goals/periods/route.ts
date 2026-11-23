import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { getGoalDeadline, isGoalWindowOpen } from '@/lib/goals';

// GET: Danh sách kỳ đánh giá dùng cho dropdown đăng ký / duyệt KPI (bỏ qua kỳ còn ở trạng thái DRAFT)
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc phiên làm việc hết hạn' }, { status: 401 });
    }

    const periods = await prisma.appraisalPeriod.findMany({
      where: { status: { not: 'DRAFT' } },
      orderBy: { startDate: 'desc' },
    });

    return NextResponse.json({
      periods: periods.map((p) => ({
        id: p.id,
        name: p.name,
        startDate: p.startDate,
        endDate: p.endDate,
        status: p.status,
        goalDeadline: getGoalDeadline(p),
        isGoalOpen: isGoalWindowOpen(p),
      })),
    });
  } catch (error) {
    console.error('Error fetching goal periods:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách kỳ đánh giá' }, { status: 500 });
  }
}
