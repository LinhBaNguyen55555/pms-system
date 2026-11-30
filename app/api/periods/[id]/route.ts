import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

const VALID_PERIOD_STATUSES = ['DRAFT', 'OPEN', 'REVIEWING', 'CLOSED'];

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền cập nhật kỳ đánh giá' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'ID kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const { name, status, startDate, endDate, goalDeadline, selfReviewDeadline, managerReviewDeadline } = body;

    if (status && !VALID_PERIOD_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Trạng thái kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const period = await prisma.appraisalPeriod.update({
      where: { id: periodId },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(status ? { status } : {}),
        ...(startDate ? { startDate: new Date(startDate) } : {}),
        ...(endDate ? { endDate: new Date(endDate) } : {}),
        ...(goalDeadline !== undefined ? { goalDeadline: goalDeadline ? new Date(goalDeadline) : null } : {}),
        ...(selfReviewDeadline ? { selfReviewDeadline: new Date(selfReviewDeadline) } : {}),
        ...(managerReviewDeadline ? { managerReviewDeadline: new Date(managerReviewDeadline) } : {}),
      },
    });

    return NextResponse.json({ message: 'Cập nhật kỳ đánh giá thành công!', period });
  } catch (error) {
    console.error('Error updating period:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật kỳ đánh giá' }, { status: 500 });
  }
}
