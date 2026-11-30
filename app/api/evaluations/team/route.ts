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
      return NextResponse.json({ error: 'Chỉ Trưởng bộ phận hoặc HR mới có quyền xem danh sách chấm điểm cấp dưới' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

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
        missingFormSubordinates: [],
        gradingScales,
        summary: { total: 0, notStarted: 0, selfSubmitted: 0, managerReviewed: 0, completed: 0 },
      });
    }

    const forms = await prisma.evaluationForm.findMany({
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
    });

    const formEmpIds = new Set(forms.map((f) => f.employeeId));
    const missingFormSubordinates = await prisma.employee.findMany({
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
    });

    const formsWithLocks = forms.map((form) => ({
      ...form,
      ...getPeriodLocks(form.period, form.status),
    }));
    const enrichedForms = await attachApprovedGoalsToForms(formsWithLocks);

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
