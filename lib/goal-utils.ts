import type { GoalSource, GoalStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { parsePeriodDateInput, parsePositiveInt } from '@/lib/evaluation-utils';

export type GoalAggregateStatus =
  | 'EMPTY'
  | 'DRAFT'
  | 'REVISION_REQUESTED'
  | 'SUBMITTED'
  | 'PARTIAL_APPROVED'
  | 'APPROVED';

export const EMPLOYEE_GOAL_INCLUDE = {
  period: {
    select: {
      id: true,
      name: true,
      status: true,
      startDate: true,
      endDate: true,
      goalDeadline: true,
      selfReviewDeadline: true,
      managerReviewDeadline: true,
    },
  },
  employee: {
    select: {
      id: true,
      code: true,
      fullName: true,
      email: true,
      managerId: true,
      department: { select: { id: true, name: true, code: true } },
      position: { select: { id: true, name: true, code: true } },
    },
  },
  reviewedBy: {
    select: {
      id: true,
      code: true,
      fullName: true,
    },
  },
  assignedBy: {
    select: {
      id: true,
      code: true,
      fullName: true,
    },
  },
  catalogItem: {
    select: {
      id: true,
      issueContext: true,
      departmentId: true,
    },
  },
  _count: {
    select: {
      discussionComments: true,
    },
  },
} satisfies Prisma.EmployeeGoalInclude;

export const GOAL_CATALOG_INCLUDE = {
  period: {
    select: {
      id: true,
      name: true,
      status: true,
      goalDeadline: true,
    },
  },
  department: {
    select: {
      id: true,
      name: true,
      code: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      code: true,
      fullName: true,
    },
  },
  _count: {
    select: {
      pickedGoals: true,
    },
  },
} satisfies Prisma.GoalCatalogInclude;

export type EmployeeGoalWithRelations = Prisma.EmployeeGoalGetPayload<{
  include: typeof EMPLOYEE_GOAL_INCLUDE;
}>;

export function serializeGoal(goal: {
  id: number;
  employeeId: number;
  periodId: number;
  title: string;
  description: string | null;
  expectedOutput: string;
  weight: Prisma.Decimal | number | string;
  dueDate: Date | string;
  status: GoalStatus | string;
  source?: GoalSource | string;
  catalogItemId?: number | null;
  issueContext?: string | null;
  assignedById?: number | null;
  reviewNote: string | null;
  reviewedById: number | null;
  reviewedAt: Date | string | null;
  submittedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  period?: unknown;
  employee?: unknown;
  reviewedBy?: { id: number; code: string; fullName: string } | null;
  assignedBy?: { id: number; code: string; fullName: string } | null;
  catalogItem?: { id: number; issueContext: string; departmentId: number | null } | null;
  _count?: { discussionComments: number };
}) {
  return {
    ...goal,
    weight: Number(goal.weight),
    commentCount: goal._count?.discussionComments ?? 0,
  };
}

export function serializeGoalCatalog(item: {
  id: number;
  periodId: number;
  departmentId: number | null;
  createdById: number;
  issueContext: string;
  title: string;
  description: string | null;
  expectedOutput: string;
  suggestedWeight: Prisma.Decimal | number | string;
  defaultDueDate: Date | string;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  period?: unknown;
  department?: { id: number; name: string; code: string } | null;
  createdBy?: { id: number; code: string; fullName: string } | null;
  _count?: { pickedGoals: number };
}) {
  return {
    ...item,
    suggestedWeight: Number(item.suggestedWeight),
    pickedCount: item._count?.pickedGoals ?? 0,
  };
}

export function getGoalPeriodState(period: {
  status: string;
  goalDeadline: Date | string | null;
}) {
  const now = new Date();
  const isClosed = period.status === 'CLOSED';
  const isDraft = period.status === 'DRAFT';
  const isPastGoalDeadline = Boolean(
    period.goalDeadline && now > new Date(period.goalDeadline)
  );
  const isGoalLocked = isClosed || isDraft || isPastGoalDeadline;

  return {
    isDraft,
    isClosed,
    isPastGoalDeadline,
    isGoalLocked,
    goalDeadline: period.goalDeadline,
  };
}

export function summarizeGoals(
  goals: Array<{ status: string; weight: Prisma.Decimal | number | string }>
) {
  let totalWeight = 0;
  let draftCount = 0;
  let submittedCount = 0;
  let approvedCount = 0;
  let revisionCount = 0;

  for (const g of goals) {
    totalWeight += Number(g.weight) || 0;
    if (g.status === 'DRAFT') draftCount += 1;
    else if (g.status === 'SUBMITTED') submittedCount += 1;
    else if (g.status === 'APPROVED') approvedCount += 1;
    else if (g.status === 'REVISION_REQUESTED') revisionCount += 1;
  }

  totalWeight = Math.round(totalWeight * 100) / 100;
  const totalCount = goals.length;

  let aggregateStatus: GoalAggregateStatus = 'EMPTY';
  if (totalCount > 0) {
    if (approvedCount === totalCount) aggregateStatus = 'APPROVED';
    else if (revisionCount > 0) aggregateStatus = 'REVISION_REQUESTED';
    else if (submittedCount > 0 && draftCount === 0) aggregateStatus = 'SUBMITTED';
    else if (approvedCount > 0) aggregateStatus = 'PARTIAL_APPROVED';
    else aggregateStatus = 'DRAFT';
  }

  return {
    totalCount,
    totalWeight,
    draftCount,
    submittedCount,
    approvedCount,
    revisionCount,
    aggregateStatus,
  };
}

export async function resolveTargetPeriod(periodIdParam?: string | number | null) {
  if (periodIdParam !== undefined && periodIdParam !== null && String(periodIdParam).trim() !== '') {
    const parsedId = parsePositiveInt(periodIdParam);
    if (!parsedId) {
      return { error: 'Mã kỳ đánh giá không hợp lệ', status: 400 as const, period: null };
    }
    const period = await prisma.appraisalPeriod.findUnique({ where: { id: parsedId } });
    if (!period) {
      return { error: 'Không tìm thấy kỳ đánh giá', status: 404 as const, period: null };
    }
    return { error: null, status: 200 as const, period };
  }

  const period =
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

  return { error: null, status: 200 as const, period };
}

export function parsePositiveIntArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const result = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' || typeof item === 'string') {
      const parsed = parsePositiveInt(item);
      if (parsed !== null) result.add(parsed);
    }
  }
  return Array.from(result);
}

export function validateGoalPayload(body: Record<string, unknown>):
  | {
      ok: true;
      data: {
        title: string;
        description: string | null;
        expectedOutput: string;
        weight: number;
        dueDate: Date;
      };
    }
  | { ok: false; error: string } {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const descriptionRaw = typeof body.description === 'string' ? body.description.trim() : '';
  const expectedOutput =
    typeof body.expectedOutput === 'string' ? body.expectedOutput.trim() : '';
  const weightNum = Number(body.weight);
  const dueDate = parsePeriodDateInput(body.dueDate, true);

  if (!title) {
    return { ok: false, error: 'Tên mục tiêu KPI không được để trống' };
  }
  if (title.length > 200) {
    return { ok: false, error: 'Tên mục tiêu KPI tối đa 200 ký tự' };
  }
  if (!expectedOutput) {
    return { ok: false, error: 'Kết quả đầu ra / chỉ tiêu cần đạt không được để trống' };
  }
  if (!Number.isFinite(weightNum) || weightNum <= 0 || weightNum > 100) {
    return { ok: false, error: 'Tỷ trọng KPI phải lớn hơn 0% và không vượt quá 100%' };
  }
  if (!dueDate || Number.isNaN(dueDate.getTime())) {
    return { ok: false, error: 'Hạn hoàn thành mục tiêu không hợp lệ' };
  }

  return {
    ok: true,
    data: {
      title,
      description: descriptionRaw || null,
      expectedOutput,
      weight: Math.round(weightNum * 100) / 100,
      dueDate,
    },
  };
}

export function validateCatalogItemPayload(body: Record<string, unknown>):
  | {
      ok: true;
      data: {
        title: string;
        description: string | null;
        expectedOutput: string;
        suggestedWeight: number;
        defaultDueDate: Date;
      };
    }
  | { ok: false; error: string } {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const descriptionRaw = typeof body.description === 'string' ? body.description.trim() : '';
  const expectedOutput =
    typeof body.expectedOutput === 'string' ? body.expectedOutput.trim() : '';
  const weightNum = Number(body.suggestedWeight ?? body.weight ?? 25);
  const dueDate = parsePeriodDateInput(body.defaultDueDate ?? body.dueDate, true);

  if (!title) {
    return { ok: false, error: 'Tên công việc / mục tiêu KPI không được để trống' };
  }
  if (title.length > 200) {
    return { ok: false, error: 'Tên mục tiêu KPI tối đa 200 ký tự' };
  }
  if (!expectedOutput) {
    return { ok: false, error: 'Kết quả đầu ra / chỉ tiêu cần đạt không được để trống' };
  }
  if (!Number.isFinite(weightNum) || weightNum <= 0 || weightNum > 100) {
    return { ok: false, error: 'Tỷ trọng gợi ý phải lớn hơn 0% và không vượt quá 100%' };
  }
  if (!dueDate || Number.isNaN(dueDate.getTime())) {
    return { ok: false, error: 'Hạn hoàn thành dự kiến không hợp lệ' };
  }

  return {
    ok: true,
    data: {
      title,
      description: descriptionRaw || null,
      expectedOutput,
      suggestedWeight: Math.round(weightNum * 100) / 100,
      defaultDueDate: dueDate,
    },
  };
}

/**
 * Shared atomic review helper for single-goal and per-employee batch review by Direct Manager (US-05).
 */
export async function executeManagerGoalReview(params: {
  goals: EmployeeGoalWithRelations[];
  managerEmployeeId: number;
  managerName: string;
  action: 'APPROVE' | 'REQUEST_REVISION';
  reviewNote: string;
}) {
  const { goals, managerEmployeeId, managerName, action, reviewNote } = params;

  if (goals.length === 0) {
    return { ok: false as const, status: 400, error: 'Không tìm thấy mục tiêu KPI nào để xử lý' };
  }

  for (const goal of goals) {
    if (goal.employee.managerId !== managerEmployeeId) {
      return {
        ok: false as const,
        status: 403,
        error: 'Bạn chỉ được phép rà soát và phê duyệt KPI của nhân sự thuộc quyền quản lý trực tiếp!',
      };
    }
    if (goal.period.status === 'CLOSED') {
      return {
        ok: false as const,
        status: 403,
        error: 'Kỳ đánh giá đã khóa sổ (CLOSED), không thể thay đổi trạng thái KPI!',
      };
    }
    if (goal.status === 'APPROVED') {
      return {
        ok: false as const,
        status: 403,
        error: 'Mục tiêu KPI đã được phê duyệt và khóa làm căn cứ đánh giá cuối kỳ!',
      };
    }
    if (goal.status !== 'SUBMITTED') {
      return {
        ok: false as const,
        status: 400,
        error: 'Chỉ có thể xử lý các mục tiêu đang ở trạng thái chờ phê duyệt (SUBMITTED)!',
      };
    }
  }

  if (action === 'REQUEST_REVISION' && !reviewNote.trim()) {
    return {
      ok: false as const,
      status: 400,
      error: 'Vui lòng nhập ghi chú lý do bắt buộc khi yêu cầu nhân viên sửa lại KPI!',
    };
  }

  const nextStatus: GoalStatus = action === 'APPROVE' ? 'APPROVED' : 'REVISION_REQUESTED';
  const cleanedNote = reviewNote.trim() || null;
  const now = new Date();
  const targetEmployee = goals[0].employee;
  const targetPeriod = goals[0].period;
  const goalIds = goals.map((g) => g.id);

  const updatedGoals = await prisma.$transaction(async (tx) => {
    await tx.employeeGoal.updateMany({
      where: { id: { in: goalIds } },
      data: {
        status: nextStatus,
        reviewNote: cleanedNote,
        reviewedById: managerEmployeeId,
        reviewedAt: now,
      },
    });

    const refreshed = await tx.employeeGoal.findMany({
      where: { id: { in: goalIds } },
      include: EMPLOYEE_GOAL_INCLUDE,
      orderBy: { id: 'asc' },
    });

    await tx.notification.create({
      data: {
        employeeId: targetEmployee.id,
        periodId: targetPeriod.id,
        type: action === 'APPROVE' ? 'GOAL_APPROVED' : 'GOAL_REVISION_REQUESTED',
        title:
          action === 'APPROVE'
            ? `Mục tiêu KPI đầu kỳ đã được phê duyệt (${targetPeriod.name})`
            : `Yêu cầu điều chỉnh mục tiêu KPI đầu kỳ (${targetPeriod.name})`,
        message:
          action === 'APPROVE'
            ? `${managerName} đã phê duyệt và khóa ${goalIds.length} mục tiêu KPI của bạn làm căn cứ đánh giá cuối kỳ.${cleanedNote ? ` Ghi chú: ${cleanedNote}` : ''}`
            : `${managerName} yêu cầu bạn chỉnh sửa ${goalIds.length} mục tiêu KPI. Lý do: ${cleanedNote}`,
        senderName: managerName,
      },
    });

    return refreshed;
  });

  return {
    ok: true as const,
    status: 200,
    updatedGoals: updatedGoals.map(serializeGoal),
    message:
      action === 'APPROVE'
        ? `Đã phê duyệt và khóa ${updatedGoals.length} mục tiêu KPI thành công!`
        : `Đã gửi yêu cầu chỉnh sửa ${updatedGoals.length} mục tiêu KPI kèm ghi chú tới nhân viên!`,
  };
}

/**
 * Batch-attach approved KPI goals for evaluation forms (Phân hệ 4 -> Phân hệ 5 cross-reference).
 */
export async function attachApprovedGoalsToForms<
  T extends { employeeId: number; periodId: number },
>(
  forms: T[],
  preloadedGoals?: Awaited<ReturnType<typeof prisma.employeeGoal.findMany<{
    include: {
      reviewedBy: { select: { id: true; code: true; fullName: true } };
      assignedBy: { select: { id: true; code: true; fullName: true } };
      catalogItem: { select: { id: true; issueContext: true; departmentId: true } };
      _count: { select: { discussionComments: true } };
    };
  }>>>
) {
  if (forms.length === 0) return forms.map((f) => ({ ...f, approvedGoals: [] }));

  const employeeIds = Array.from(new Set(forms.map((f) => f.employeeId)));
  const periodIds = Array.from(new Set(forms.map((f) => f.periodId)));

  const approvedGoals =
    preloadedGoals ??
    (await prisma.employeeGoal.findMany({
      where: {
        employeeId: { in: employeeIds },
        periodId: { in: periodIds },
        status: 'APPROVED',
      },
      include: {
        reviewedBy: {
          select: { id: true, code: true, fullName: true },
        },
        assignedBy: {
          select: { id: true, code: true, fullName: true },
        },
        catalogItem: {
          select: { id: true, issueContext: true, departmentId: true },
        },
        _count: {
          select: { discussionComments: true },
        },
      },
      orderBy: { id: 'asc' },
    }));

  const bucket = new Map<string, ReturnType<typeof serializeGoal>[]>();
  for (const goal of approvedGoals) {
    const key = `${goal.employeeId}:${goal.periodId}`;
    const list = bucket.get(key) || [];
    list.push(serializeGoal(goal));
    bucket.set(key, list);
  }

  return forms.map((form) => ({
    ...form,
    approvedGoals: bucket.get(`${form.employeeId}:${form.periodId}`) || [],
  }));
}
