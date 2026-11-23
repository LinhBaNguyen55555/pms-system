import { NextRequest, NextResponse } from 'next/server';
import type { GoalStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  GOAL_STATUSES,
  periodIdSchema,
  requireReviewer,
  reviewScopeWhere,
  findPeriodOrThrow,
  getGoalDeadline,
  sumWeights,
  serializeGoal,
  goalErrorResponse,
} from '@/lib/goals';

// GET: Danh sách nhân viên thuộc thẩm quyền duyệt, nhóm mục tiêu theo nhân viên + đếm theo trạng thái
// Query: periodId (bắt buộc), status (tùy chọn: SUBMITTED | APPROVED | REVISION_REQUESTED)
export async function GET(request: NextRequest) {
  try {
    const session = await requireReviewer();
    const { searchParams } = new URL(request.url);

    const rawPeriodId = searchParams.get('periodId');
    if (!rawPeriodId) throw new GoalError(400, 'Vui lòng chọn kỳ đánh giá (periodId)');
    const periodId = periodIdSchema.parse(rawPeriodId);
    const period = await findPeriodOrThrow(periodId);

    const rawStatus = searchParams.get('status');
    let statusFilter: GoalStatus | null = null;
    if (rawStatus && rawStatus !== 'ALL') {
      if (!GOAL_STATUSES.includes(rawStatus as GoalStatus) || rawStatus === 'DRAFT') {
        throw new GoalError(400, 'Trạng thái lọc không hợp lệ');
      }
      statusFilter = rawStatus as GoalStatus;
    }

    const employees = await prisma.employee.findMany({
      where: reviewScopeWhere(session),
      select: {
        id: true,
        code: true,
        fullName: true,
        email: true,
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        goals: {
          where: { periodId },
          orderBy: { createdAt: 'asc' },
          include: { reviewedBy: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { code: 'asc' },
    });

    const result = employees
      .map((emp) => {
        const counts: Record<GoalStatus, number> = {
          DRAFT: 0,
          SUBMITTED: 0,
          APPROVED: 0,
          REVISION_REQUESTED: 0,
        };
        emp.goals.forEach((g) => {
          counts[g.status]++;
        });

        // Bản nháp là riêng tư của nhân viên: quản lý chỉ thấy số lượng, không thấy nội dung
        const visibleGoals = emp.goals.filter(
          (g) => g.status !== 'DRAFT' && (!statusFilter || g.status === statusFilter)
        );

        return {
          id: emp.id,
          code: emp.code,
          fullName: emp.fullName,
          email: emp.email,
          department: emp.department,
          position: emp.position,
          counts,
          totalGoals: emp.goals.length,
          totalWeight: sumWeights(emp.goals),
          goals: visibleGoals.map(serializeGoal),
        };
      })
      .filter((emp) => !statusFilter || emp.goals.length > 0);

    const summary = result.reduce(
      (acc, e) => {
        acc.SUBMITTED += e.counts.SUBMITTED;
        acc.APPROVED += e.counts.APPROVED;
        acc.REVISION_REQUESTED += e.counts.REVISION_REQUESTED;
        if (e.totalGoals === 0) acc.notRegistered++;
        return acc;
      },
      { SUBMITTED: 0, APPROVED: 0, REVISION_REQUESTED: 0, notRegistered: 0 }
    );

    return NextResponse.json({
      period: { id: period.id, name: period.name, status: period.status, goalDeadline: getGoalDeadline(period) },
      reviewerScope: session.role === 'HR' ? 'HR' : 'MANAGER',
      summary,
      employees: result,
    });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi tải danh sách mục tiêu KPI cấp dưới');
  }
}
