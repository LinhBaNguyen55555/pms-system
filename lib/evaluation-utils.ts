import type { Prisma } from '@prisma/client';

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

  const isSelfReviewLocked =
    isPastSelfDeadline ||
    isClosed ||
    formStatus === 'SELF_SUBMITTED' ||
    formStatus === 'MANAGER_REVIEWED' ||
    formStatus === 'COMPLETED';

  const isManagerReviewLocked = isPastMgrDeadline || isClosed || formStatus === 'COMPLETED';

  return {
    isClosed,
    isPastSelfDeadline,
    isPastMgrDeadline,
    isSelfReviewLocked,
    isManagerReviewLocked,
  };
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
    },
  },
  template: {
    include: {
      items: {
        include: {
          criterion: true,
        },
        orderBy: { id: 'asc' },
      },
    },
  },
  details: {
    include: {
      criterion: true,
      evidences: {
        select: EVALUATION_EVIDENCE_PUBLIC_SELECT,
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { id: 'asc' },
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
