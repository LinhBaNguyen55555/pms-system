import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_FORM_INCLUDE,
  getPeriodLocks,
  parsePositiveInt,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';

// GET: Danh sách phiếu đánh giá của nhân sự cấp dưới trực tiếp cho Trưởng bộ phận (US-06)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ trưởng bộ phận hoặc HR mới có quyền xem danh sách chấm điểm cấp dưới' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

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
        missingFormSubordinates: [],
        gradingScales,
        summary: { total: 0, notStarted: 0, selfSubmitted: 0, managerReviewed: 0, completed: 0 },
      });
    }

    const [forms, approvedPeriodGoals] = await Promise.all([
      prisma.evaluationForm.findMany({
        relationLoadStrategy: 'join',
        where: {
          periodId: targetPeriod.id,
          employee: {
            managerId: session.employeeId,
          },
        },
        include: EVALUATION_FORM_INCLUDE,
        orderBy: {
          employee: {
            code: 'asc',
          },
        },
      }),
      prisma.employeeGoal.findMany({
        where: {
          periodId: targetPeriod.id,
          status: 'APPROVED',
          employee: { managerId: session.employeeId },
        },
        include: {
          reviewedBy: { select: { id: true, code: true, fullName: true } },
          assignedBy: { select: { id: true, code: true, fullName: true } },
          catalogItem: { select: { id: true, issueContext: true, departmentId: true } },
          _count: { select: { discussionComments: true } },
        },
        orderBy: { id: 'asc' },
      }),
    ]);

    const formEmpIds = new Set(forms.map((f) => f.employeeId));
    const formsWithLocks = forms.map((form) => ({
      ...form,
      ...getPeriodLocks(form.period, form.status),
    }));

    const [missingFormSubordinates, enrichedForms] = await Promise.all([
      prisma.employee.findMany({
        relationLoadStrategy: 'join',
        where: {
          managerId: session.employeeId,
          isActive: true,
          id: { notIn: Array.from(formEmpIds) },
        },
        select: {
          id: true,
          code: true,
          fullName: true,
          email: true,
          phone: true,
          department: { select: { id: true, name: true, code: true } },
          position: { select: { id: true, name: true, code: true } },
        },
        orderBy: { code: 'asc' },
      }),
      attachApprovedGoalsToForms(formsWithLocks, approvedPeriodGoals),
    ]);

    const summary = {
      total: enrichedForms.length,
      notStarted: enrichedForms.filter((f) => f.status === 'NOT_STARTED' || f.status === 'DRAFT').length,
      selfSubmitted: enrichedForms.filter((f) => f.status === 'SELF_SUBMITTED').length,
      managerReviewed: enrichedForms.filter((f) => f.status === 'MANAGER_REVIEWED').length,
      completed: enrichedForms.filter((f) => f.status === 'COMPLETED').length,
    };

    return NextResponse.json({
      period: targetPeriod,
      forms: enrichedForms,
      missingFormSubordinates,
      gradingScales,
      summary,
      periodLocks: getPeriodLocks(targetPeriod, 'DRAFT'),
    });
  } catch (error) {
    console.error('Error fetching team evaluations:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phiếu chấm điểm đội ngũ' }, { status: 500 });
  }
}
