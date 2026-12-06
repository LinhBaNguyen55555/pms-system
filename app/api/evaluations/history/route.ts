import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_FORM_LIST_INCLUDE,
  getPeriodLocks,
  parsePositiveInt,
  resolveGrade,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';

const GRADE_RANK: Record<string, number> = { A: 4, B: 3, C: 2, D: 1 };

// GET: Tra cứu kết quả chính thức & Lịch sử các kỳ đánh giá của bản thân qua nhiều năm (US-08)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json(
        { error: 'Chưa đăng nhập hoặc tài khoản chưa gắn hồ sơ nhân sự' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get('year');
    const statusParam = searchParams.get('status');
    const periodIdParam = searchParams.get('periodId');

    let yearFilter: number | null = null;
    if (yearParam && yearParam !== 'ALL') {
      const parsedYear = Number(yearParam);
      if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        return NextResponse.json({ error: 'Tham số năm tra cứu không hợp lệ' }, { status: 400 });
      }
      yearFilter = parsedYear;
    }

    let periodIdFilter: number | null = null;
    if (periodIdParam && periodIdParam !== 'ALL') {
      periodIdFilter = parsePositiveInt(periodIdParam);
      if (!periodIdFilter) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
    }

    const [rawForms, gradingScales] = await Promise.all([
      prisma.evaluationForm.findMany({
        relationLoadStrategy: 'join',
        where: { employeeId: session.employeeId },
        include: EVALUATION_FORM_LIST_INCLUDE,
        orderBy: [{ period: { startDate: 'desc' } }, { id: 'desc' }],
      }),
      prisma.gradingScale.findMany({
        orderBy: { minScore: 'desc' },
      }),
    ]);

    const formsWithGoals = await attachApprovedGoalsToForms(rawForms);
    const enrichedAll = formsWithGoals.map((form) => ({
      ...form,
      ...getPeriodLocks(form.period, form.status),
    }));

    const yearSet = new Set<number>();
    let completedCount = 0;
    let confirmedCount = 0;
    let scoreSum = 0;
    let scoredCount = 0;
    let bestGrade: string | null = null;
    let openAppealsCount = 0;
    let totalAppealsCount = 0;

    for (const f of enrichedAll) {
      yearSet.add(new Date(f.period.startDate).getFullYear());
      yearSet.add(new Date(f.period.endDate).getFullYear());

      if (f.status === 'COMPLETED') {
        completedCount += 1;
      }
      if (f.confirmedAt) {
        confirmedCount += 1;
      }

      const effectiveScore = f.finalScore ?? f.managerTotalScore ?? null;
      if (effectiveScore !== null) {
        scoreSum += effectiveScore;
        scoredCount += 1;
      }

      const grade =
        f.finalGrade ||
        (effectiveScore !== null ? resolveGrade(effectiveScore, gradingScales)?.grade || null : null);
      if (grade && GRADE_RANK[grade]) {
        if (!bestGrade || GRADE_RANK[grade] > (GRADE_RANK[bestGrade] || 0)) {
          bestGrade = grade;
        }
      }

      const feedbacks = f.feedbacks || [];
      totalAppealsCount += feedbacks.length;
      openAppealsCount += feedbacks.filter((fb) => fb.status === 'PENDING').length;
    }

    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    const filteredForms = enrichedAll.filter((f) => {
      if (yearFilter !== null) {
        const startYear = new Date(f.period.startDate).getFullYear();
        const endYear = new Date(f.period.endDate).getFullYear();
        if (startYear !== yearFilter && endYear !== yearFilter) return false;
      }
      if (statusParam && statusParam !== 'ALL' && f.status !== statusParam) {
        return false;
      }
      if (periodIdFilter !== null && f.periodId !== periodIdFilter) {
        return false;
      }
      return true;
    });

    return NextResponse.json({
      forms: filteredForms,
      totalCount: enrichedAll.length,
      availableYears,
      gradingScales,
      summary: {
        totalPeriods: enrichedAll.length,
        completedCount,
        confirmedCount,
        averageFinalScore: scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 100) / 100 : null,
        bestGrade,
        openAppealsCount,
        totalAppealsCount,
      },
    });
  } catch (error) {
    console.error('Error fetching evaluation history:', error);
    return NextResponse.json(
      { error: 'Lỗi tải lịch sử kết quả đánh giá của nhân sự' },
      { status: 500 }
    );
  }
}
