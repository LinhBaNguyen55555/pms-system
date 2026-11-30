import { prisma } from '@/lib/prisma';

export const LOCKED_SELF_FORM_STATUSES = new Set([
  'SELF_SUBMITTED',
  'MANAGER_REVIEWED',
  'COMPLETED',
]);

/**
 * Tính điểm tổng hợp theo trọng số (%).
 * Thang điểm từng tiêu chí: 1 - 5.
 * Quy đổi về thang 100: sum((score / 5) * weight).
 */
export function calculateWeightedScore(
  items: Array<{ weight: number; score: number | null | undefined }>
): number {
  let total = 0;
  for (const item of items) {
    if (item.score !== null && item.score !== undefined && !Number.isNaN(Number(item.score))) {
      total += (Number(item.score) / 5) * Number(item.weight);
    }
  }
  return Math.round(total * 100) / 100;
}

/**
 * Xác định hạng xếp loại (A, B, C, D) dựa vào bảng GradingScale trong DB.
 */
export function resolveGrade(
  score: number,
  scales: Array<{ grade: string; minScore: number; maxScore: number }>
): string {
  const sorted = [...scales].sort((a, b) => b.minScore - a.minScore);
  for (const s of sorted) {
    if (score >= s.minScore && score <= s.maxScore + 0.01) {
      return s.grade;
    }
  }
  for (const s of sorted) {
    if (score >= s.minScore) {
      return s.grade;
    }
  }
  return sorted[sorted.length - 1]?.grade || 'D';
}

export const evaluationFormInclude = {
  period: true,
  template: {
    include: {
      position: true,
    },
  },
  employee: {
    include: {
      department: true,
      position: true,
      user: {
        select: {
          role: { select: { name: true } },
        },
      },
      manager: {
        select: {
          id: true,
          code: true,
          fullName: true,
          email: true,
        },
      },
    },
  },
  feedbacks: {
    orderBy: { createdAt: 'desc' as const },
  },
  details: {
    include: {
      criterion: true,
      evidences: {
        orderBy: { createdAt: 'desc' as const },
      },
    },
    orderBy: { id: 'asc' as const },
  },
  rewardProposals: {
    orderBy: { createdAt: 'desc' as const },
  },
  approvalLogs: {
    include: {
      actor: {
        select: {
          id: true,
          username: true,
          role: { select: { name: true } },
          employee: { select: { fullName: true, code: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

/**
 * Đảm bảo nhân viên có sẵn EvaluationForm & EvaluationDetail cho kỳ đánh giá.
 * Nếu chưa có sẽ tự động sinh dựa theo AppraisalTemplate của chức danh nhân viên.
 */
export async function ensureEvaluationFormForEmployee(employeeId: number, periodId: number) {
  const existing = await prisma.evaluationForm.findUnique({
    where: {
      employeeId_periodId: { employeeId, periodId },
    },
    include: evaluationFormInclude,
  });

  if (existing) {
    return existing;
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { position: true },
  });

  if (!employee) {
    return null;
  }

  // Tìm mẫu phiếu theo chức danh, fallback sang mẫu đầu tiên nếu chức danh chưa gán mẫu riêng
  let template = await prisma.appraisalTemplate.findFirst({
    where: { positionId: employee.positionId },
    include: { items: true },
  });

  if (!template) {
    template = await prisma.appraisalTemplate.findFirst({
      include: { items: true },
      orderBy: { id: 'asc' },
    });
  }

  if (!template) {
    throw new Error('Hệ thống chưa có mẫu phiếu đánh giá nào để khởi tạo!');
  }

  return prisma.evaluationForm.create({
    data: {
      employeeId,
      periodId,
      templateId: template.id,
      status: 'NOT_STARTED',
      details: {
        create: template.items.map((item) => ({
          criterionId: item.criterionId,
          weight: item.weight,
        })),
      },
    },
    include: evaluationFormInclude,
  });
}
