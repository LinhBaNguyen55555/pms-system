import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildCouncilAnalytics,
  EVALUATION_FORM_LIST_INCLUDE,
  getPeriodLocks,
  isDepartmentHeadEmployee,
  parsePositiveInt,
  resolveGrade,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';
import type { Prisma } from '@prisma/client';

// GET: Danh sách phiếu đánh giá, thống kê phổ điểm Bell-curve, hạn mức A & đề xuất đãi ngộ (HR Council - US-04)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền truy cập' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const departmentIdParam = searchParams.get('departmentId');
    const statusParam = searchParams.get('status')?.trim() || '';
    const gradeParam = searchParams.get('grade')?.trim().toUpperCase() || '';
    const scopeParam = searchParams.get('scope')?.trim().toUpperCase() || 'ALL';
    const search = searchParams.get('search')?.trim() || '';

    const gradingScalesPromise = prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

    let targetPeriod = null;
    let gradingScales;
    if (periodIdParam) {
      const parsedId = parsePositiveInt(periodIdParam);
      if (!parsedId) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
      [gradingScales, targetPeriod] = await Promise.all([
        gradingScalesPromise,
        prisma.appraisalPeriod.findUnique({ where: { id: parsedId } }),
      ]);
    } else {
      const [scales, openPeriod] = await Promise.all([
        gradingScalesPromise,
        prisma.appraisalPeriod.findFirst({
          where: { status: 'OPEN' },
          orderBy: { startDate: 'desc' },
        }),
      ]);
      gradingScales = scales;
      targetPeriod =
        openPeriod ||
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
        allFormsCompact: [],
        gradingScales,
        summary: {
          total: 0,
          notStarted: 0,
          selfSubmitted: 0,
          managerReviewed: 0,
          completed: 0,
          withProposals: 0,
          pendingRewards: 0,
          headsTotal: 0,
          headsCompleted: 0,
        },
        analytics: buildCouncilAnalytics([], gradingScales, 20),
      });
    }

    const where: Prisma.EvaluationFormWhereInput = {
      periodId: targetPeriod.id,
    };

    const empWhere: Prisma.EmployeeWhereInput = {};
    if (departmentIdParam && departmentIdParam !== 'all') {
      const deptId = parsePositiveInt(departmentIdParam);
      if (!deptId) {
        return NextResponse.json({ error: 'Mã phòng ban không hợp lệ' }, { status: 400 });
      }
      empWhere.departmentId = deptId;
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

    const hasExtraWhere = Object.keys(where).length > 1;
    const [forms, extraPeriodForms, approvedPeriodGoals] = await Promise.all([
      prisma.evaluationForm.findMany({
        relationLoadStrategy: 'join',
        where,
        include: EVALUATION_FORM_LIST_INCLUDE,
        orderBy: [
          { updatedAt: 'desc' },
          { id: 'asc' },
        ],
      }),
      hasExtraWhere
        ? prisma.evaluationForm.findMany({
            relationLoadStrategy: 'join',
            where: { periodId: targetPeriod.id },
            select: {
              id: true,
              status: true,
              selfTotalScore: true,
              managerTotalScore: true,
              finalScore: true,
              finalGrade: true,
              employee: {
                select: {
                  id: true,
                  code: true,
                  fullName: true,
                  department: { select: { id: true, name: true, code: true } },
                  position: { select: { id: true, name: true, code: true } },
                  user: { select: { role: { select: { name: true } } } },
                },
              },
              rewardProposals: {
                select: { id: true, type: true, status: true, reason: true },
              },
            },
          })
        : Promise.resolve(null),
      prisma.employeeGoal.findMany({
        where: { periodId: targetPeriod.id, status: 'APPROVED' },
        include: {
          reviewedBy: { select: { id: true, code: true, fullName: true } },
          assignedBy: { select: { id: true, code: true, fullName: true } },
          catalogItem: { select: { id: true, issueContext: true, departmentId: true } },
          _count: { select: { discussionComments: true } },
        },
        orderBy: { id: 'asc' },
      }),
    ]);

    const allPeriodForms = extraPeriodForms ?? forms;

    const filteredForms = forms.filter((f) => {
      if (scopeParam === 'HEADS' && !isDepartmentHeadEmployee(f.employee)) return false;
      if (scopeParam === 'STAFF' && isDepartmentHeadEmployee(f.employee)) return false;

      if (gradeParam && gradeParam !== 'ALL') {
        const effScore = f.finalScore ?? f.managerTotalScore ?? null;
        const effGrade =
          f.finalGrade ||
          (effScore !== null ? resolveGrade(effScore, gradingScales)?.grade || null : null);
        if (gradeParam === 'UNGRADED') {
          if (effGrade !== null) return false;
        } else if (effGrade !== gradeParam) {
          return false;
        }
      }
      return true;
    });

    const formsWithLocks = filteredForms.map((f) => ({
      ...f,
      ...getPeriodLocks(f.period, f.status),
    }));
    const enrichedForms = await attachApprovedGoalsToForms(formsWithLocks, approvedPeriodGoals);

    const analytics = buildCouncilAnalytics(
      allPeriodForms,
      gradingScales,
      targetPeriod.gradeAQuota ?? 20
    );

    const pendingRewards = allPeriodForms.reduce(
      (sum, f) => sum + f.rewardProposals.filter((rp) => rp.status === 'PENDING').length,
      0
    );

    const summary = {
      total: allPeriodForms.length,
      notStarted: allPeriodForms.filter((f) => f.status === 'NOT_STARTED' || f.status === 'DRAFT').length,
      selfSubmitted: allPeriodForms.filter((f) => f.status === 'SELF_SUBMITTED').length,
      managerReviewed: allPeriodForms.filter((f) => f.status === 'MANAGER_REVIEWED').length,
      completed: allPeriodForms.filter((f) => f.status === 'COMPLETED').length,
      withProposals: allPeriodForms.filter((f) => f.rewardProposals.length > 0).length,
      pendingRewards,
      headsTotal: analytics.headsSummary.totalHeads,
      headsCompleted: analytics.headsSummary.headsCompleted,
    };

    return NextResponse.json({
      period: targetPeriod,
      forms: enrichedForms,
      gradingScales,
      summary,
      analytics,
    });
  } catch (error) {
    console.error('Error fetching council evaluations:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phiếu đánh giá hội đồng' }, { status: 500 });
  }
}
