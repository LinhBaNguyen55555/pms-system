import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// GET: Lấy phiếu đánh giá của nhân sự đang đăng nhập (US-03.3)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc không phải tài khoản nhân sự' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

    let periodId: number;
    if (periodIdParam) {
      periodId = parseInt(periodIdParam, 10);
    } else {
      const activePeriod = await prisma.appraisalPeriod.findFirst({
        where: { status: 'OPEN' },
        orderBy: { startDate: 'desc' },
      });
      if (!activePeriod) {
        return NextResponse.json({ form: null, message: 'Hiện không có kỳ đánh giá nào đang mở' });
      }
      periodId = activePeriod.id;
    }

    const form = await prisma.evaluationForm.findUnique({
      where: {
        employeeId_periodId: {
          employeeId: session.employeeId,
          periodId,
        },
      },
      include: {
        period: true,
        template: {
          include: {
            items: {
              include: {
                criterion: true,
              },
            },
          },
        },
        details: {
          include: {
            criterion: true,
          },
          orderBy: {
            criterion: {
              category: 'asc',
            },
          },
        },
      },
    });

    if (!form) {
      return NextResponse.json({ form: null, message: 'Chưa có phiếu đánh giá được phát hành cho bạn trong kỳ này' });
    }

    const now = new Date();
    const isPastSelfDeadline = now > new Date(form.period.selfReviewDeadline);
    const isPastMgrDeadline = now > new Date(form.period.managerReviewDeadline);
    const isClosed = form.period.status === 'CLOSED';

    // RÀNG BUỘC TỰ ĐỘNG KHÓA / MỞ FORM THEO THỜI GIAN
    const isSelfReviewLocked =
      isPastSelfDeadline ||
      isClosed ||
      form.status === 'SELF_SUBMITTED' ||
      form.status === 'MANAGER_REVIEWED' ||
      form.status === 'COMPLETED';

    const isManagerReviewLocked =
      isPastMgrDeadline ||
      isClosed ||
      form.status === 'COMPLETED';

    return NextResponse.json({
      form,
      isSelfReviewLocked,
      isManagerReviewLocked,
      isPastSelfDeadline,
      isPastMgrDeadline,
      isClosed,
    });
  } catch (error) {
    console.error('Error fetching employee evaluation form:', error);
    return NextResponse.json({ error: 'Lỗi tải phiếu đánh giá của nhân sự' }, { status: 500 });
  }
}
