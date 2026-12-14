import type { EmployeeGoalItem } from '@/components/goals/types';

export type RewardType = 'KHEN_THUONG' | 'TANG_LUONG' | 'DAO_TAO_LAI';

export interface GradingScaleItem {
  id: number;
  grade: string;
  minScore: number;
  maxScore: number;
  description?: string | null;
}

export interface EvidenceItem {
  id: number;
  detailId: number;
  fileName: string;
  fileUrl: string;
  fileType: 'FILE' | 'LINK' | string;
  mimeType?: string | null;
  fileSize?: number | null;
  description?: string | null;
  createdAt: string;
  _count?: { discussionComments: number };
}

export interface CriterionInfo {
  id: number;
  name: string;
  category: string;
  description?: string | null;
  behaviorGuide?: string | null;
}

export interface EvaluationDetailItem {
  id: number;
  formId: number;
  criterionId: number;
  weight: number;
  selfScore: number | null;
  managerScore: number | null;
  note?: string | null;
  criterion: CriterionInfo;
  evidences?: EvidenceItem[];
  _count?: { discussionComments: number };
}

export interface RewardProposalItem {
  id: number;
  formId: number;
  type: RewardType | string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  createdAt: string;
}

export interface AuditChangeItem {
  label: string;
  before: string;
  after: string;
}

export interface ApprovalLogItem {
  id: number;
  formId?: number | null;
  periodId?: number | null;
  action: string;
  actorId: number;
  previousState?: string | null;
  newState: string;
  comment?: string | null;
  changes?: AuditChangeItem[] | null;
  createdAt: string;
  actor?: {
    id: number;
    username: string;
    role?: { name: string };
    employee?: { fullName: string; code: string } | null;
  };
}

export interface EvaluationFeedbackItem {
  id: number;
  formId: number;
  employeeId: number;
  content: string;
  status: 'PENDING' | 'RESOLVED' | 'REJECTED' | string;
  response?: string | null;
  respondedByName?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  form?: {
    id: number;
    periodId: number;
    status: string;
    selfTotalScore: number | null;
    managerTotalScore: number | null;
    finalScore: number | null;
    finalGrade: string | null;
    managerNote?: string | null;
    councilNote?: string | null;
    confirmedAt?: string | null;
    period?: {
      id: number;
      name: string;
      startDate: string;
      endDate: string;
      status: string;
    };
  };
  employee?: {
    id: number;
    code: string;
    fullName: string;
    email: string;
    managerId?: number | null;
    department?: { id: number; name: string; code: string } | null;
    position?: { id: number; name: string; code: string } | null;
    manager?: { id: number; code: string; fullName: string } | null;
  };
}

export interface EvaluationFormRecord {
  id: number;
  employeeId: number;
  periodId: number;
  templateId: number;
  selfTotalScore: number | null;
  managerTotalScore: number | null;
  finalScore: number | null;
  finalGrade: string | null;
  status: string;
  managerNote?: string | null;
  councilNote?: string | null;
  confirmedAt?: string | null;
  updatedAt: string;
  isSelfReviewLocked?: boolean;
  isManagerReviewLocked?: boolean;
  isPastSelfDeadline?: boolean;
  isPastMgrDeadline?: boolean;
  isClosed?: boolean;
  period: {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    selfReviewDeadline: string;
    managerReviewDeadline: string;
    status: string;
    gradeAQuota?: number;
  };
  employee: {
    id: number;
    code: string;
    fullName: string;
    email: string;
    phone?: string | null;
    managerId?: number | null;
    isActive?: boolean;
    department?: { id: number; name: string; code: string };
    position?: { id: number; name: string; code: string };
    manager?: { id: number; code: string; fullName: string; email?: string } | null;
    user?: { role?: { name: string } | null } | null;
  };
  template?: {
    id: number;
    name: string;
    description?: string | null;
  };
  details: EvaluationDetailItem[];
  approvedGoals?: EmployeeGoalItem[];
  feedbacks?: EvaluationFeedbackItem[];
  rewardProposals?: RewardProposalItem[];
  approvalLogs?: ApprovalLogItem[];
}

export interface NotificationItem {
  id: number;
  employeeId: number;
  periodId?: number | null;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  senderName?: string | null;
  createdAt: string;
}

export const REWARD_TYPE_CONFIG: Record<
  RewardType,
  { label: string; color: string; hint: string }
> = {
  KHEN_THUONG: {
    label: 'Khen thưởng',
    color: 'emerald',
    hint: 'Đề xuất thưởng thành tích / danh hiệu xuất sắc cuối kỳ',
  },
  TANG_LUONG: {
    label: 'Tăng lương',
    color: 'blue',
    hint: 'Đề xuất xem xét nâng bậc / điều chỉnh thu nhập',
  },
  DAO_TAO_LAI: {
    label: 'Đào tạo lại',
    color: 'amber',
    hint: 'Đề xuất kế hoạch kèm cặp hoặc đào tạo bổ sung năng lực (PIP)',
  },
};

export const FORM_STATUS_CONFIG: Record<
  string,
  { label: string; tagColor: string }
> = {
  NOT_STARTED: { label: 'Chưa tự chấm', tagColor: 'default' },
  DRAFT: { label: 'Đang lưu nháp', tagColor: 'orange' },
  SELF_SUBMITTED: { label: 'Đã tự chấm (chờ QL)', tagColor: 'blue' },
  MANAGER_REVIEWED: { label: 'QL đã chấm (chờ HR)', tagColor: 'cyan' },
  COMPLETED: { label: 'Hội đồng đã chốt', tagColor: 'green' },
};

export const FEEDBACK_STATUS_CONFIG: Record<
  string,
  { label: string; tagColor: string }
> = {
  PENDING: { label: 'Chờ phúc khảo', tagColor: 'orange' },
  RESOLVED: { label: 'Đã giải quyết phúc khảo', tagColor: 'green' },
  REJECTED: { label: 'Không chấp thuận khiếu nại', tagColor: 'red' },
};

export function computeWeightedScoreClient(
  rows: Array<{ score: number | null | undefined; weight: number }>
): number | null {
  let hasScore = false;
  let total = 0;
  for (const row of rows) {
    if (row.score !== null && row.score !== undefined && Number.isFinite(row.score)) {
      hasScore = true;
      total += (row.score / 5) * row.weight;
    }
  }
  return hasScore ? Math.round(total * 100) / 100 : null;
}

export function resolveGradeClient(
  score: number | null | undefined,
  scales: GradingScaleItem[]
): GradingScaleItem | null {
  if (score === null || score === undefined || !Number.isFinite(score) || scales.length === 0) {
    return null;
  }
  const sorted = [...scales].sort((a, b) => b.minScore - a.minScore);
  return (
    sorted.find((s) => score >= s.minScore && score <= s.maxScore) ||
    sorted.find((s) => score >= s.minScore) ||
    sorted[sorted.length - 1]
  );
}

export function parseRubricLevels(raw?: string | null): Array<{ level: number; label: string; desc: string }> {
  let parsed: Record<string, string> = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  return [
    { level: 1, label: 'Mức 1 — Chưa đạt', desc: parsed.level1 || 'Chưa hoàn thành chỉ tiêu, cần giám sát liên tục.' },
    { level: 2, label: 'Mức 2 — Cần cải thiện', desc: parsed.level2 || 'Đạt một phần chỉ tiêu, cần hỗ trợ thường xuyên.' },
    { level: 3, label: 'Mức 3 — Đạt chuẩn', desc: parsed.level3 || 'Hoàn thành đầy đủ chỉ tiêu theo chuẩn quy định.' },
    { level: 4, label: 'Mức 4 — Tốt', desc: parsed.level4 || 'Hoàn thành vượt chỉ tiêu, chủ động tối ưu.' },
    { level: 5, label: 'Mức 5 — Xuất sắc', desc: parsed.level5 || 'Xuất sắc vượt bậc, tạo giá trị nổi bật.' },
  ];
}

export interface CouncilDepartmentAnalytics {
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  totalForms: number;
  scoredForms: number;
  completedForms: number;
  avgScore: number | null;
  gradeCounts: { A: number; B: number; C: number; D: number; UNGRADED: number };
  gradeARate: number;
  maxAllowedA: number;
  excessA: number;
  isOverQuotaA: boolean;
  rewardCounts: {
    KHEN_THUONG: number;
    TANG_LUONG: number;
    DAO_TAO_LAI: number;
    approvedCount: number;
    pendingCount: number;
  };
}

export interface CouncilAnalyticsData {
  gradeAQuota: number;
  totalForms: number;
  scoredForms: number;
  companyAvgScore: number | null;
  companyGradeARate: number;
  isCompanyOverQuotaA: boolean;
  gradeDistribution: Array<{
    grade: 'A' | 'B' | 'C' | 'D' | 'UNGRADED';
    label: string;
    count: number;
    percentage: number;
    scoredPercentage: number;
  }>;
  scoreBuckets: Array<{
    key: string;
    label: string;
    count: number;
    bellTarget: number;
  }>;
  departmentStats: CouncilDepartmentAnalytics[];
  overQuotaDepartments: CouncilDepartmentAnalytics[];
  headsSummary: {
    totalHeads: number;
    headsScored: number;
    headsCompleted: number;
  };
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function formatDateVN(value?: Date | string | null): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { timeZone: VN_TIMEZONE });
}

export function formatDateTimeVN(value?: Date | string | null): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', { timeZone: VN_TIMEZONE });
}

export function formatDateInputVN(value?: Date | string | null): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}
