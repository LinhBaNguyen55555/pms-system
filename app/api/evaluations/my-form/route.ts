import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_FORM_INCLUDE,
  getPeriodLocks,
  parsePositiveInt,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';

// GET: Lấy phiếu đánh giá của nhân sự đang đăng nhập (US-03.3 & US-07)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc không phải tài khoản nhân sự' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

    const gradingScales = await prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

    let periodId: number | null = null;
    if (periodIdParam) {
      periodId = parsePositiveInt(periodIdParam);
      if (!periodId) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
    } else {
      const openPeriod = await prisma.appraisalPeriod.findFirst({
        where: { status: 'OPEN' },
        orderBy: { startDate: 'desc' },
      });
      if (openPeriod) {
        periodId = openPeriod.id;
      } else {
        const reviewingOrLatestWithForm = await prisma.appraisalPeriod.findFirst({
          where: {
            OR: [
              { status: 'REVIEWING' },
              {
                status: 'CLOSED',
                evaluationForms: {
                  some: { employeeId: session.employeeId },
                },
              },
            ],
          },
          orderBy: { startDate: 'desc' },
        });
        if (!reviewingOrLatestWithForm) {
          return NextResponse.json({
            form: null,
            gradingScales,
            message: 'Hiện không có kỳ đánh giá nào đang mở',
          });
        }
        periodId = reviewingOrLatestWithForm.id;
      }
    }

    const form = await prisma.evaluationForm.findUnique({
      where: {
        employeeId_periodId: {
          employeeId: session.employeeId,
          periodId,
        },
      },
      include: EVALUATION_FORM_INCLUDE,
    });

    if (!form) {
      return NextResponse.json({
        form: null,
        gradingScales,
        message: 'Chưa có phiếu đánh giá được phát hành cho bạn trong kỳ này',
      });
    }

    const locks = getPeriodLocks(form.period, form.status);
    const [enrichedForm] = await attachApprovedGoalsToForms([form]);

    return NextResponse.json({
      form: enrichedForm,
      gradingScales,
      ...locks,
    });
  } catch (error) {
    console.error('Error fetching employee evaluation form:', error);
    return NextResponse.json({ error: 'Lỗi tải phiếu đánh giá của nhân sự' }, { status: 500 });
  }
}
