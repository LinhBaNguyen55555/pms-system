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

    let periodId: number | null = null;
    let preloadedScales: Awaited<ReturnType<typeof prisma.gradingScale.findMany>> | null = null;

    if (periodIdParam) {
      periodId = parsePositiveInt(periodIdParam);
      if (!periodId) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
    } else {
      const [scales, openPeriod] = await Promise.all([
        prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
        prisma.appraisalPeriod.findFirst({
          where: { status: 'OPEN' },
          orderBy: { startDate: 'desc' },
          select: { id: true },
        }),
      ]);
      preloadedScales = scales;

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
          select: { id: true },
        });
        if (!reviewingOrLatestWithForm) {
          return NextResponse.json({
            form: null,
            gradingScales: scales,
            message: 'Hiện không có kỳ đánh giá nào đang mở',
          });
        }
        periodId = reviewingOrLatestWithForm.id;
      }
    }

    const [gradingScales, form, enrichedStubs] = await Promise.all([
      preloadedScales
        ? Promise.resolve(preloadedScales)
        : prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
      prisma.evaluationForm.findUnique({
        relationLoadStrategy: 'join',
        where: {
          employeeId_periodId: {
            employeeId: session.employeeId,
            periodId,
          },
        },
        include: EVALUATION_FORM_INCLUDE,
      }),
      attachApprovedGoalsToForms([{ employeeId: session.employeeId, periodId }]),
    ]);

    if (!form) {
      return NextResponse.json({
        form: null,
        gradingScales,
        message: 'Chưa có phiếu đánh giá được phát hành cho bạn trong kỳ này',
      });
    }

    const locks = getPeriodLocks(form.period, form.status);
    const enrichedForm = {
      ...form,
      approvedGoals: enrichedStubs[0]?.approvedGoals || [],
    };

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
