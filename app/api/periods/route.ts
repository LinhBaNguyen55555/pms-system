import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const periods = await prisma.appraisalPeriod.findMany({
      include: {
        _count: {
          select: {
            goals: true,
            evaluationForms: true,
          },
        },
      },
      orderBy: [{ id: 'desc' }],
    });

    return NextResponse.json({ periods });
  } catch (error) {
    console.error('Error fetching appraisal periods:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách kỳ đánh giá' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền tạo kỳ đánh giá' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, startDate, endDate, goalDeadline, selfReviewDeadline, managerReviewDeadline, status } = body;

    if (!name || !name.trim() || !startDate || !endDate || !selfReviewDeadline || !managerReviewDeadline) {
      return NextResponse.json(
        { error: 'Vui lòng điền đầy đủ tên kỳ đánh giá và các mốc thời gian!' },
        { status: 400 }
      );
    }

    const period = await prisma.appraisalPeriod.create({
      data: {
        name: name.trim(),
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        goalDeadline: goalDeadline ? new Date(goalDeadline) : null,
        selfReviewDeadline: new Date(selfReviewDeadline),
        managerReviewDeadline: new Date(managerReviewDeadline),
        status: status || 'OPEN',
      },
    });

    return NextResponse.json({ message: 'Tạo kỳ đánh giá thành công!', period }, { status: 201 });
  } catch (error) {
    console.error('Error creating appraisal period:', error);
    return NextResponse.json({ error: 'Lỗi tạo kỳ đánh giá' }, { status: 500 });
  }
}
