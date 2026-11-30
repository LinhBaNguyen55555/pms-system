export interface AppraisalPeriod {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  goalDeadline?: string | null;
  selfReviewDeadline: string;
  managerReviewDeadline: string;
  status: 'DRAFT' | 'OPEN' | 'REVIEWING' | 'CLOSED' | string;
  _count?: {
    goals: number;
    evaluationForms: number;
  };
}

export interface EmployeeGoalItem {
  id: number;
  employeeId: number;
  periodId: number;
  title: string;
  description?: string | null;
  expectedOutput: string;
  weight: number;
  dueDate: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REVISION_REQUESTED' | string;
  reviewNote?: string | null;
  reviewedById?: number | null;
  reviewedAt?: string | null;
  submittedAt?: string | null;
  period?: AppraisalPeriod;
  employee?: {
    id: number;
    code: string;
    fullName: string;
    email: string;
    department?: { id: number; name: string; code: string };
    position?: { id: number; name: string; code: string };
  };
  reviewedBy?: {
    id: number;
    code: string;
    fullName: string;
  } | null;
}

export interface EvidenceItem {
  id: number;
  detailId: number;
  fileName: string;
  fileUrl: string;
  description?: string | null;
  createdAt: string;
}

export interface EvaluationDetailItem {
  id: number;
  formId: number;
  criterionId: number;
  weight: number;
  selfScore?: number | null;
  managerScore?: number | null;
  note?: string | null;
  criterion: {
    id: number;
    name: string;
    category: string;
    description?: string | null;
    behaviorGuide?: string | null;
  };
  evidences: EvidenceItem[];
}

export interface RewardProposalItem {
  id: number;
  formId: number;
  type: 'KHEN_THUONG' | 'TANG_LUONG' | 'THANG_CHUC' | 'DAO_TAO_LAI' | string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  createdAt: string;
}

export interface ApprovalLogItem {
  id: number;
  formId: number;
  action: string;
  actorId: number;
  previousState?: string | null;
  newState: string;
  comment?: string | null;
  createdAt: string;
  actor?: {
    id: number;
    username: string;
    role?: { name: string };
    employee?: { fullName: string; code: string } | null;
  };
}

export interface EvaluationFormItem {
  id: number;
  employeeId: number;
  periodId: number;
  templateId: number;
  selfTotalScore?: number | null;
  managerTotalScore?: number | null;
  finalScore?: number | null;
  finalGrade?: string | null;
  status: 'NOT_STARTED' | 'DRAFT' | 'SELF_SUBMITTED' | 'MANAGER_REVIEWED' | 'COMPLETED' | string;
  managerNote?: string | null;
  createdAt: string;
  updatedAt: string;
  period: AppraisalPeriod;
  template: {
    id: number;
    name: string;
    position?: { id: number; name: string; code: string };
  };
  employee: {
    id: number;
    code: string;
    fullName: string;
    email: string;
    department?: { id: number; name: string; code: string };
    position?: { id: number; name: string; code: string };
    user?: { role?: { name: string } | null } | null;
    manager?: { id: number; code: string; fullName: string; email: string } | null;
  };
  details: EvaluationDetailItem[];
  rewardProposals: RewardProposalItem[];
  approvalLogs: ApprovalLogItem[];
  feedbacks?: EvaluationFeedbackItem[];
}

export interface EvaluationFeedbackItem {
  id: number;
  formId: number;
  employeeId: number;
  content: string;
  status: 'PENDING' | 'RESOLVED' | 'REJECTED' | string;
  response?: string | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: number;
    code: string;
    fullName: string;
    department?: { id: number; name: string; code: string };
    position?: { id: number; name: string; code: string };
  };
  form?: {
    id: number;
    periodId: number;
    finalScore?: number | null;
    finalGrade?: string | null;
    status: string;
    period?: AppraisalPeriod;
  };
}

export interface GradingScaleItem {
  id: number;
  grade: string;
  minScore: number;
  maxScore: number;
  description?: string | null;
}

export function calcWeightedScoreClient(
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

export function predictGradeClient(score: number, scales: GradingScaleItem[]): string {
  const sorted = [...scales].sort((a, b) => b.minScore - a.minScore);
  for (const s of sorted) {
    if (score >= s.minScore && score <= s.maxScore + 0.01) return s.grade;
  }
  for (const s of sorted) {
    if (score >= s.minScore) return s.grade;
  }
  return sorted[sorted.length - 1]?.grade || 'D';
}

export function formatDateVN(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

export const GOAL_STATUS_META: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Lưu nháp', color: 'default' },
  SUBMITTED: { label: 'Chờ Trưởng bộ phận duyệt', color: 'processing' },
  APPROVED: { label: 'Đã phê duyệt', color: 'success' },
  REVISION_REQUESTED: { label: 'Yêu cầu chỉnh sửa', color: 'error' },
};

export const FORM_STATUS_META: Record<string, { label: string; color: string }> = {
  NOT_STARTED: { label: 'Chưa thực hiện', color: 'default' },
  DRAFT: { label: 'Đang lưu nháp', color: 'warning' },
  SELF_SUBMITTED: { label: 'Đã nộp (Chờ quản lý chấm)', color: 'processing' },
  MANAGER_REVIEWED: { label: 'Quản lý đã chấm (Chờ Hội đồng)', color: 'purple' },
  COMPLETED: { label: 'Hoàn tất (Hội đồng đã duyệt)', color: 'success' },
};

export const REWARD_TYPE_LABELS: Record<string, string> = {
  NONE: 'Không đề xuất đãi ngộ đặc biệt',
  KHEN_THUONG: 'Khen thưởng / Thưởng nóng hiệu suất',
  TANG_LUONG: 'Đề xuất tăng lương / điều chỉnh bậc',
  THANG_CHUC: 'Đề xuất quy hoạch / thăng chức',
  DAO_TAO_LAI: 'Đưa vào kế hoạch đào tạo / PIP',
};
