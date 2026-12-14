import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const REWARD_PROPOSAL_TYPES = ['KHEN_THUONG', 'TANG_LUONG', 'DAO_TAO_LAI'] as const;
export type RewardProposalType = (typeof REWARD_PROPOSAL_TYPES)[number];

export const REWARD_PROPOSAL_LABELS: Record<RewardProposalType, string> = {
  KHEN_THUONG: 'Khen thưởng',
  TANG_LUONG: 'Tăng lương',
  DAO_TAO_LAI: 'Đào tạo lại',
};

const ALLOWED_EXTENSION_MIMES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

/**
 * Parse positive integer route params strictly to reject malformed IDs (e.g. "12abc").
 */
export function parsePositiveInt(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const val = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}

/**
 * Compute weighted total score on a 0-100 scale from 1-5 Rubric scores.
 * Formula: sum((score / 5) * weight), rounded to 2 decimal places.
 */
export function computeWeightedScore(
  details: Array<{ score: number | null | undefined; weight: number }>
): number | null {
  let hasScore = false;
  let total = 0;

  for (const item of details) {
    if (item.score !== null && item.score !== undefined && Number.isFinite(item.score)) {
      hasScore = true;
      total += (item.score / 5) * item.weight;
    }
  }

  if (!hasScore) return null;
  return Math.round(total * 100) / 100;
}

/**
 * Resolve matching grading scale entry (A/B/C/D) for a 0-100 score.
 */
export function resolveGrade<
  T extends { grade: string; minScore: number; maxScore: number; description?: string | null },
>(score: number | null | undefined, scales: T[]): T | null {
  if (score === null || score === undefined || !Number.isFinite(score) || scales.length === 0) {
    return null;
  }

  const sorted = [...scales].sort((a, b) => b.minScore - a.minScore);
  const exact = sorted.find((s) => score >= s.minScore && score <= s.maxScore);
  if (exact) return exact;

  const thresholdMatch = sorted.find((s) => score >= s.minScore);
  return thresholdMatch || sorted[sorted.length - 1];
}

/**
 * Compute deadline and status lock flags consistently across form endpoints.
 */
export function getPeriodLocks(
  period: {
    status: string;
    selfReviewDeadline: Date | string;
    managerReviewDeadline: Date | string;
  },
  formStatus: string
) {
  const now = new Date();
  const isPastSelfDeadline = now > new Date(period.selfReviewDeadline);
  const isPastMgrDeadline = now > new Date(period.managerReviewDeadline);
  const isClosed = period.status === 'CLOSED';
  const isDraft = period.status === 'DRAFT';

  const isSelfReviewLocked =
    isDraft ||
    isPastSelfDeadline ||
    isClosed ||
    formStatus === 'SELF_SUBMITTED' ||
    formStatus === 'MANAGER_REVIEWED' ||
    formStatus === 'COMPLETED';

  const isManagerReviewLocked =
    isDraft || isPastMgrDeadline || isClosed || formStatus === 'COMPLETED';

  return {
    isDraft,
    isClosed,
    isPastSelfDeadline,
    isPastMgrDeadline,
    isSelfReviewLocked,
    isManagerReviewLocked,
  };
}

const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';
const HAS_TZ_SUFFIX_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parse date input for AppraisalPeriod and Goal timelines in Vietnam business timezone (+07:00).
 * Date-only YYYY-MM-DD defaults to 00:00:00.000+07:00 (start) or 23:59:59.999+07:00 (deadlines).
 */
export function parsePeriodDateInput(raw: unknown, endOfDay = false): Date | null {
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}${endOfDay ? 'T23:59:59.999+07:00' : 'T00:00:00.000+07:00'}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed) && !HAS_TZ_SUFFIX_RE.test(trimmed)) {
    const d = new Date(`${trimmed}+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateVN(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { timeZone: VN_TIMEZONE });
}

export function formatDateTimeVN(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', { timeZone: VN_TIMEZONE });
}

export function formatDateInputVN(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Validate uploaded evidence file extension, size (<= 5 MB), and normalized MIME type.
 */
export function validateEvidenceFile(file: File): {
  ok: true;
  fileName: string;
  mimeType: string;
  fileSize: number;
} | { ok: false; error: string } {
  const rawName = (file.name || 'minh-chung').trim();
  const sanitizedName = rawName.replace(/[\\/:*?"<>|]/g, '_');
  const dotIdx = sanitizedName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? sanitizedName.slice(dotIdx).toLowerCase() : '';

  const expectedMime = ALLOWED_EXTENSION_MIMES[ext];
  if (!expectedMime) {
    return {
      ok: false,
      error: 'Định dạng tệp không hợp lệ! Chỉ hỗ trợ .pdf, .docx, .png, .jpg, .jpeg, .webp.',
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'Tệp tải lên rỗng.' };
  }

  if (file.size > MAX_EVIDENCE_SIZE_BYTES) {
    return { ok: false, error: 'Dung lượng tệp minh chứng tối đa là 5 MB.' };
  }

  const normalizedMime =
    file.type && (Object.values(ALLOWED_EXTENSION_MIMES).includes(file.type) || file.type.startsWith('image/'))
      ? file.type
      : expectedMime;

  return {
    ok: true,
    fileName: sanitizedName,
    mimeType: normalizedMime,
    fileSize: file.size,
  };
}

export interface AuditChangeItem {
  label: string;
  before: string;
  after: string;
}

export const EVALUATION_EVIDENCE_PUBLIC_SELECT = {
  id: true,
  detailId: true,
  fileName: true,
  fileUrl: true,
  fileType: true,
  mimeType: true,
  fileSize: true,
  description: true,
  createdAt: true,
  _count: {
    select: {
      discussionComments: true,
    },
  },
} satisfies Prisma.EvidenceSelect;

/**
 * Shared Prisma include for EvaluationForm queries without loading heavy binary Evidence.fileData.
 */
export const EVALUATION_FORM_INCLUDE = {
  period: true,
  employee: {
    select: {
      id: true,
      code: true,
      fullName: true,
      email: true,
      phone: true,
      managerId: true,
      isActive: true,
      department: {
        select: { id: true, name: true, code: true },
      },
      position: {
        select: { id: true, name: true, code: true },
      },
      manager: {
        select: { id: true, code: true, fullName: true, email: true },
      },
      user: {
        select: {
          role: { select: { name: true } },
        },
      },
    },
  },
  template: {
    select: {
      id: true,
      name: true,
      description: true,
    },
  },
  details: {
    include: {
      criterion: true,
      evidences: {
        select: EVALUATION_EVIDENCE_PUBLIC_SELECT,
        orderBy: { createdAt: 'asc' },
      },
      _count: {
        select: {
          discussionComments: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  },
  feedbacks: {
    orderBy: { createdAt: 'desc' },
  },
  rewardProposals: {
    orderBy: { id: 'asc' },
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
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.EvaluationFormInclude;

/**
 * Lightweight list include omitting large Rubric JSON (behaviorGuide) on multi-form company/history tables.
 */
export const EVALUATION_FORM_LIST_INCLUDE = {
  period: true,
  employee: {
    select: {
      id: true,
      code: true,
      fullName: true,
      email: true,
      phone: true,
      managerId: true,
      isActive: true,
      department: {
        select: { id: true, name: true, code: true },
      },
      position: {
        select: { id: true, name: true, code: true },
      },
      manager: {
        select: { id: true, code: true, fullName: true, email: true },
      },
      user: {
        select: {
          role: { select: { name: true } },
        },
      },
    },
  },
  template: {
    select: {
      id: true,
      name: true,
      description: true,
    },
  },
  details: {
    include: {
      criterion: {
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
        },
      },
      evidences: {
        select: EVALUATION_EVIDENCE_PUBLIC_SELECT,
        orderBy: { createdAt: 'asc' },
      },
      _count: {
        select: {
          discussionComments: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  },
  feedbacks: {
    orderBy: { createdAt: 'desc' },
  },
  rewardProposals: {
    orderBy: { id: 'asc' },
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
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.EvaluationFormInclude;

export async function fetchFullEvaluationForm(formId: number) {
  return prisma.evaluationForm.findUnique({
    relationLoadStrategy: 'join',
    where: { id: formId },
    include: EVALUATION_FORM_INCLUDE,
  });
}

export function buildBatchSelfDetailsQuery(
  formId: number,
  patches: Array<{ id: number; selfScore: number | null; hasNote: boolean; note: string | null }>
): Prisma.PrismaPromise<number> | null {
  if (patches.length === 0) return null;
  const payload = JSON.stringify(patches);
  return prisma.$executeRaw`
    UPDATE "EvaluationDetail" AS d
    SET
      "selfScore" = v."selfScore",
      note = CASE WHEN v."hasNote" THEN v.note ELSE d.note END,
      "updatedAt" = NOW()
    FROM jsonb_to_recordset(${payload}::jsonb) AS v(
      id int,
      "selfScore" double precision,
      "hasNote" boolean,
      note text
    )
    WHERE d.id = v.id AND d."formId" = ${formId}
  `;
}

export function buildBatchManagerDetailsQuery(
  formId: number,
  patches: Array<{ id: number; managerScore: number | null }>
): Prisma.PrismaPromise<number> | null {
  if (patches.length === 0) return null;
  const payload = JSON.stringify(patches);
  return prisma.$executeRaw`
    UPDATE "EvaluationDetail" AS d
    SET
      "managerScore" = v."managerScore",
      "updatedAt" = NOW()
    FROM jsonb_to_recordset(${payload}::jsonb) AS v(
      id int,
      "managerScore" double precision
    )
    WHERE d.id = v.id AND d."formId" = ${formId}
  `;
}

export function isDepartmentHeadEmployee(emp: {
  position?: { code?: string | null } | null;
  user?: { role?: { name?: string | null } | null } | null;
}) {
  if (emp.user?.role?.name === 'HR') return false;
  return emp.position?.code === 'HEAD' || emp.user?.role?.name === 'MANAGER';
}

export interface AnalyticsFormInput {
  id: number;
  status: string;
  selfTotalScore: number | null;
  managerTotalScore: number | null;
  finalScore: number | null;
  finalGrade: string | null;
  employee: {
    id: number;
    code: string;
    department?: { id: number; name: string; code: string } | null;
    position?: { id: number; name: string; code: string } | null;
    user?: { role?: { name: string } | null } | null;
  };
  rewardProposals?: Array<{ id: number; type: string; status: string }>;
}

/**
 * Compute company-wide score histogram, Bell-curve target, grade ratios, and per-department Grade-A quota warnings.
 */
export function buildCouncilAnalytics<
  T extends AnalyticsFormInput,
  S extends { grade: string; minScore: number; maxScore: number; description?: string | null },
>(forms: T[], gradingScales: S[], gradeAQuota = 20) {
  const safeQuota = Number.isFinite(gradeAQuota) && gradeAQuota > 0 ? Math.min(100, gradeAQuota) : 20;

  const gradeCounts: Record<'A' | 'B' | 'C' | 'D' | 'UNGRADED', number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    UNGRADED: 0,
  };

  const bucketDefs = [
    { key: 'UNDER_50', label: '< 50', min: 0, max: 49.999, bellPct: 0.06 },
    { key: '50_59', label: '50 - 59.9', min: 50, max: 59.999, bellPct: 0.12 },
    { key: '60_74', label: '60 - 74.9', min: 60, max: 74.999, bellPct: 0.34 },
    { key: '75_84', label: '75 - 84.9', min: 75, max: 84.999, bellPct: 0.28 },
    { key: '85_89', label: '85 - 89.9', min: 85, max: 89.999, bellPct: 0.12 },
    { key: '90_100', label: '90 - 100', min: 90, max: 100.01, bellPct: 0.08 },
  ];
  const bucketCounts = bucketDefs.map((b) => ({ ...b, count: 0 }));

  const deptMap = new Map<
    number,
    {
      departmentId: number;
      departmentCode: string;
      departmentName: string;
      totalForms: number;
      scoredForms: number;
      completedForms: number;
      scoreSum: number;
      gradeCounts: { A: number; B: number; C: number; D: number; UNGRADED: number };
      rewardCounts: {
        KHEN_THUONG: number;
        TANG_LUONG: number;
        DAO_TAO_LAI: number;
        approvedCount: number;
        pendingCount: number;
      };
    }
  >();

  let scoredForms = 0;
  let totalScoreSum = 0;
  let totalHeads = 0;
  let headsScored = 0;
  let headsCompleted = 0;

  for (const form of forms) {
    const effectiveScore = form.finalScore ?? form.managerTotalScore ?? null;
    const rawGrade =
      form.finalGrade ||
      (effectiveScore !== null ? resolveGrade(effectiveScore, gradingScales)?.grade || null : null);
    const gradeKey: 'A' | 'B' | 'C' | 'D' | 'UNGRADED' =
      rawGrade === 'A' || rawGrade === 'B' || rawGrade === 'C' || rawGrade === 'D'
        ? rawGrade
        : 'UNGRADED';

    gradeCounts[gradeKey] += 1;

    if (effectiveScore !== null && Number.isFinite(effectiveScore)) {
      scoredForms += 1;
      totalScoreSum += effectiveScore;
      const bucket = bucketCounts.find(
        (b) => effectiveScore >= b.min && effectiveScore <= b.max
      );
      if (bucket) bucket.count += 1;
    }

    if (isDepartmentHeadEmployee(form.employee)) {
      totalHeads += 1;
      if (effectiveScore !== null || form.status === 'MANAGER_REVIEWED' || form.status === 'COMPLETED') {
        headsScored += 1;
      }
      if (form.status === 'COMPLETED') {
        headsCompleted += 1;
      }
    }

    const dept = form.employee.department;
    if (dept) {
      let entry = deptMap.get(dept.id);
      if (!entry) {
        entry = {
          departmentId: dept.id,
          departmentCode: dept.code,
          departmentName: dept.name,
          totalForms: 0,
          scoredForms: 0,
          completedForms: 0,
          scoreSum: 0,
          gradeCounts: { A: 0, B: 0, C: 0, D: 0, UNGRADED: 0 },
          rewardCounts: {
            KHEN_THUONG: 0,
            TANG_LUONG: 0,
            DAO_TAO_LAI: 0,
            approvedCount: 0,
            pendingCount: 0,
          },
        };
        deptMap.set(dept.id, entry);
      }

      entry.totalForms += 1;
      if (form.status === 'COMPLETED') entry.completedForms += 1;
      entry.gradeCounts[gradeKey] += 1;
      if (effectiveScore !== null && Number.isFinite(effectiveScore)) {
        entry.scoredForms += 1;
        entry.scoreSum += effectiveScore;
      }

      for (const rp of form.rewardProposals || []) {
        if (rp.type === 'KHEN_THUONG') entry.rewardCounts.KHEN_THUONG += 1;
        else if (rp.type === 'TANG_LUONG') entry.rewardCounts.TANG_LUONG += 1;
        else if (rp.type === 'DAO_TAO_LAI') entry.rewardCounts.DAO_TAO_LAI += 1;
        if (rp.status === 'APPROVED') entry.rewardCounts.approvedCount += 1;
        else if (rp.status === 'PENDING') entry.rewardCounts.pendingCount += 1;
      }
    }
  }

  const departmentStats = Array.from(deptMap.values())
    .map((d) => {
      const gradeARate =
        d.totalForms > 0 ? Math.round((d.gradeCounts.A / d.totalForms) * 1000) / 10 : 0;
      const maxAllowedA = Math.floor((d.totalForms * safeQuota) / 100);
      const isOverQuotaA = d.gradeCounts.A > 0 && gradeARate > safeQuota + 0.01;
      const excessA = isOverQuotaA ? Math.max(1, d.gradeCounts.A - maxAllowedA) : 0;
      const avgScore =
        d.scoredForms > 0 ? Math.round((d.scoreSum / d.scoredForms) * 100) / 100 : null;

      return {
        departmentId: d.departmentId,
        departmentCode: d.departmentCode,
        departmentName: d.departmentName,
        totalForms: d.totalForms,
        scoredForms: d.scoredForms,
        completedForms: d.completedForms,
        avgScore,
        gradeCounts: d.gradeCounts,
        gradeARate,
        maxAllowedA,
        excessA,
        isOverQuotaA,
        rewardCounts: d.rewardCounts,
      };
    })
    .sort((a, b) => Number(b.isOverQuotaA) - Number(a.isOverQuotaA) || b.gradeARate - a.gradeARate || a.departmentName.localeCompare(b.departmentName, 'vi'));

  const overQuotaDepartments = departmentStats.filter((d) => d.isOverQuotaA);
  const companyAvgScore =
    scoredForms > 0 ? Math.round((totalScoreSum / scoredForms) * 100) / 100 : null;
  const companyGradeARate =
    forms.length > 0 ? Math.round((gradeCounts.A / forms.length) * 1000) / 10 : 0;

  return {
    gradeAQuota: safeQuota,
    totalForms: forms.length,
    scoredForms,
    companyAvgScore,
    companyGradeARate,
    isCompanyOverQuotaA: gradeCounts.A > 0 && companyGradeARate > safeQuota + 0.01,
    gradeDistribution: (['A', 'B', 'C', 'D', 'UNGRADED'] as const).map((grade) => ({
      grade,
      label: grade === 'UNGRADED' ? 'Chưa xếp loại' : `Hạng ${grade}`,
      count: gradeCounts[grade],
      percentage: forms.length > 0 ? Math.round((gradeCounts[grade] / forms.length) * 1000) / 10 : 0,
      scoredPercentage:
        grade !== 'UNGRADED' && scoredForms > 0
          ? Math.round((gradeCounts[grade] / scoredForms) * 1000) / 10
          : 0,
    })),
    scoreBuckets: bucketCounts.map((b) => ({
      key: b.key,
      label: b.label,
      count: b.count,
      bellTarget: Math.round(b.bellPct * scoredForms * 10) / 10,
    })),
    departmentStats,
    overQuotaDepartments,
    headsSummary: {
      totalHeads,
      headsScored,
      headsCompleted,
    },
  };
}
