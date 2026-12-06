import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  getGoalPeriodState,
  resolveTargetPeriod,
  serializeGoal,
  summarizeGoals,
} from '@/lib/goal-utils';

// GET: Danh sách mục tiêu KPI đầu kỳ của nhân sự cấp dưới trực thuộc (Trưởng bộ phận - US-05)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận hoặc HR mới có quyền xem danh sách KPI đội ngũ' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const resolved = await resolveTargetPeriod(searchParams.get('periodId'));
    if (resolved.error) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }

    const targetPeriod = resolved.period;
    if (!targetPeriod) {
      return NextResponse.json({
        period: null,
        teams: [],
        summary: {
          totalSubordinates: 0,
          notRegistered: 0,
          pendingReview: 0,
          revisionRequested: 0,
          approvedAll: 0,
        },
      });
    }

    const subordinates = await prisma.employee.findMany({
      relationLoadStrategy: 'join',
      where: {
        managerId: session.employeeId,
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        fullName: true,
        email: true,
        phone: true,
        department: { select: { id: true, name: true, code: true } },
        position: { select: { id: true, name: true, code: true } },
        goals: {
          where: { periodId: targetPeriod.id },
          include: {
            reviewedBy: { select: { id: true, code: true, fullName: true } },
            assignedBy: { select: { id: true, code: true, fullName: true } },
            catalogItem: { select: { id: true, issueContext: true, departmentId: true } },
            _count: { select: { discussionComments: true } },
          },
          orderBy: { id: 'asc' },
        },
      },
      orderBy: { code: 'asc' },
    });

    const teams = subordinates.map((emp) => {
      const { goals, ...empInfo } = emp;
      return {
        employee: empInfo,
        goals: goals.map(serializeGoal),
        summary: summarizeGoals(goals),
      };
    });

    const summary = {
      totalSubordinates: teams.length,
      notRegistered: teams.filter((t) => t.summary.totalCount === 0 || t.summary.aggregateStatus === 'DRAFT').length,
      pendingReview: teams.filter((t) => t.summary.submittedCount > 0).length,
      revisionRequested: teams.filter((t) => t.summary.revisionCount > 0).length,
      approvedAll: teams.filter((t) => t.summary.aggregateStatus === 'APPROVED').length,
    };

    return NextResponse.json({
      period: targetPeriod,
      lockState: getGoalPeriodState(targetPeriod),
      teams,
      summary,
    });
  } catch (error) {
    console.error('Error fetching team goals:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách mục tiêu KPI đội ngũ' }, { status: 500 });
  }
}
