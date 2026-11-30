import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_FORM_INCLUDE,
  getPeriodLocks,
  parsePositiveInt,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// GET: Danh sách toàn bộ phiếu đánh giá & đề xuất đãi ngộ cho Hội đồng Nhân sự (HR)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền truy cập' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const departmentIdParam = searchParams.get('departmentId');
    const statusParam = searchParams.get('status')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';

    const gradingScales = await prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

    let targetPeriod = null;
    if (periodIdParam) {
      const parsedId = parsePositiveInt(periodIdParam);
      if (!parsedId) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
      targetPeriod = await prisma.appraisalPeriod.findUnique({ where: { id: parsedId } });
    } else {
      targetPeriod =
        (await prisma.appraisalPeriod.findFirst({
          where: { status: 'OPEN' },
          orderBy: { startDate: 'desc' },
        })) ||
        (await prisma.appraisalPeriod.findFirst({
          where: { status: 'REVIEWING' },
          orderBy: { startDate: 'desc' },
        })) ||
        (await prisma.appraisalPeriod.findFirst({
          orderBy: { startDate: 'desc' },
        }));
    }

    if (!targetPeriod) {
      return NextResponse.json({
        period: null,
        forms: [],
        gradingScales,
        summary: {
          total: 0,
          notStarted: 0,
          selfSubmitted: 0,
          managerReviewed: 0,
          completed: 0,
          withProposals: 0,
        },
      });
    }

    const where: Prisma.EvaluationFormWhereInput = {
      periodId: targetPeriod.id,
    };

    const empWhere: Prisma.EmployeeWhereInput = {};
    if (departmentIdParam && departmentIdParam !== 'all') {
      const deptId = parsePositiveInt(departmentIdParam);
      if (deptId) empWhere.departmentId = deptId;
    }

    if (search) {
      empWhere.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (Object.keys(empWhere).length > 0) {
      where.employee = empWhere;
    }

    if (statusParam && statusParam !== 'ALL') {
      where.status = statusParam;
    }

    const [forms, allFormsStatus] = await Promise.all([
      prisma.evaluationForm.findMany({
        where,
        include: EVALUATION_FORM_INCLUDE,
        orderBy: [
          { updatedAt: 'desc' },
          { id: 'asc' },
        ],
      }),
      prisma.evaluationForm.findMany({
        where: { periodId: targetPeriod.id },
        select: {
          status: true,
          _count: { select: { rewardProposals: true } },
        },
      }),
    ]);

    const formsWithLocks = forms.map((f) => ({
      ...f,
      ...getPeriodLocks(f.period, f.status),
    }));
    const enrichedForms = await attachApprovedGoalsToForms(formsWithLocks);

    const summary = {
      total: allFormsStatus.length,
      notStarted: allFormsStatus.filter((f) => f.status === 'NOT_STARTED' || f.status === 'DRAFT').length,
      selfSubmitted: allFormsStatus.filter((f) => f.status === 'SELF_SUBMITTED').length,
      managerReviewed: allFormsStatus.filter((f) => f.status === 'MANAGER_REVIEWED').length,
      completed: allFormsStatus.filter((f) => f.status === 'COMPLETED').length,
      withProposals: allFormsStatus.filter((f) => f._count.rewardProposals > 0).length,
    };

    return NextResponse.json({
      period: targetPeriod,
      forms: enrichedForms,
      gradingScales,
      summary,
    });
  } catch (error) {
    console.error('Error fetching council evaluations:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phiếu đánh giá Hội đồng' }, { status: 500 });
  }
}
