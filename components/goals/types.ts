export type GoalStatusType = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REVISION_REQUESTED';

export interface GoalPeriodOption {
  id: number;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  goalDeadline?: string | null;
  selfReviewDeadline: string;
  managerReviewDeadline: string;
}

export interface GoalSummary {
  totalCount: number;
  totalWeight: number;
  draftCount: number;
  submittedCount: number;
  approvedCount: number;
  revisionCount: number;
  aggregateStatus:
    | 'EMPTY'
    | 'DRAFT'
    | 'REVISION_REQUESTED'
    | 'SUBMITTED'
    | 'PARTIAL_APPROVED'
    | 'APPROVED';
}

export interface GoalLockState {
  isClosed: boolean;
  isPastGoalDeadline: boolean;
  isGoalLocked: boolean;
  goalDeadline: string | null;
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
  status: GoalStatusType | string;
  reviewNote?: string | null;
  reviewedById?: number | null;
  reviewedAt?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: {
    id: number;
    code: string;
    fullName: string;
  } | null;
}

export interface TeamGoalGroup {
  employee: {
    id: number;
    code: string;
    fullName: string;
    email: string;
    phone?: string | null;
    department?: { id: number; name: string; code: string };
    position?: { id: number; name: string; code: string };
  };
  goals: EmployeeGoalItem[];
  summary: GoalSummary;
}

export const GOAL_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Bản nháp', color: 'default' },
  SUBMITTED: { label: 'Chờ QL phê duyệt', color: 'blue' },
  APPROVED: { label: 'Đã duyệt (Khóa)', color: 'green' },
  REVISION_REQUESTED: { label: 'Yêu cầu chỉnh sửa', color: 'orange' },
};

export const AGGREGATE_GOAL_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  EMPTY: { label: 'Chưa đăng ký KPI', color: 'default' },
  DRAFT: { label: 'Đang soạn nháp', color: 'gold' },
  REVISION_REQUESTED: { label: 'Cần chỉnh sửa lại', color: 'orange' },
  SUBMITTED: { label: 'Chờ phê duyệt', color: 'blue' },
  PARTIAL_APPROVED: { label: 'Duyệt một phần', color: 'cyan' },
  APPROVED: { label: 'Đã duyệt & Khóa', color: 'green' },
};
