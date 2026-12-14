'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Space,
  Modal,
  Form,
  App,
  Upload,
  Popconfirm,
  Badge,
  Avatar,
  Tooltip,
  Drawer,
  Descriptions,
  Progress,
  InputNumber,
  Divider,
  Switch,
  Radio,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { UploadFile } from 'antd/es/upload/interface';
import { motion, AnimatePresence } from 'motion/react';
import { gsap } from 'gsap';
import confetti from 'canvas-confetti';
import NotificationPanel from '@/components/evaluations/NotificationPanel';
import SelfEvaluationPanel from '@/components/evaluations/SelfEvaluationPanel';
import EvaluationHistoryPanel from '@/components/evaluations/EvaluationHistoryPanel';
import ManagerEvaluationWorkspace from '@/components/evaluations/ManagerEvaluationWorkspace';
import CouncilReviewSection from '@/components/evaluations/CouncilReviewSection';
import AuditLogAndBackupWorkspace from '@/components/evaluations/AuditLogAndBackupWorkspace';
import EmployeeGoalPanel from '@/components/goals/EmployeeGoalPanel';
import ManagerGoalReviewWorkspace from '@/components/goals/ManagerGoalReviewWorkspace';
import GoalCatalogSection from '@/components/goals/GoalCatalogSection';
import FloatingRoleNav, { type RoleNavTabItem } from '@/components/FloatingRoleNav';
import {
  formatDateInputVN,
  formatDateVN,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type NotificationItem,
} from '@/components/evaluations/types';
import {
  Users,
  Building2,
  Briefcase,
  GitFork,
  Crown,
  ShieldCheck,
  FileSpreadsheet,
  UploadCloud,
  UserPlus,
  Search,
  KeyRound,
  LogOut,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit3,
  Trash2,
  RotateCcw,
  Lock,
  ArrowRight,
  TrendingUp,
  UserCheck,
  Building,
  Fingerprint,
  Award,
  Check,
  Calendar,
  Target,
  Star,
  Plus,
  Sliders,
  AlertTriangle,
  BookOpen,
  Clock,
  Send,
  Play,
  RefreshCw,
  Bell,
  BarChart3,
  Timer,
  Unlock,
  Copy,
  ClipboardCheck,
  BookOpenCheck,
  DatabaseBackup,
  History as HistoryIcon,
} from 'lucide-react';

// ==========================================
// TYPE DEFINITIONS
// ==========================================

interface Department {
  id: number;
  name: string;
  code: string;
  employeeCount: number;
  head?: {
    id: number;
    fullName: string;
    email: string;
    code: string;
  } | null;
}

interface Position {
  id: number;
  name: string;
  code: string;
  employeeCount: number;
}

interface Employee {
  id: number;
  code: string;
  fullName: string;
  email: string;
  phone?: string | null;
  departmentId: number;
  department: {
    id: number;
    name: string;
    code: string;
  };
  positionId: number;
  position: {
    id: number;
    name: string;
    code: string;
  };
  managerId?: number | null;
  manager?: {
    id: number;
    fullName: string;
    code: string;
    email: string;
  } | null;
  subordinateCount?: number;
  isActive?: boolean;
  role: string;
  roleDescription?: string;
  username?: string;
}

interface UserSession {
  userId: number;
  username: string;
  role: string;
  roleDescription?: string;
  employeeId?: number;
  code?: string;
  fullName: string;
  email?: string;
  phone?: string | null;
  department?: {
    id: number;
    name: string;
    code: string;
  };
  position?: {
    id: number;
    name: string;
    code: string;
  };
  manager?: {
    id: number;
    fullName: string;
    code: string;
    email: string;
  } | null;
}

interface OrgChartNode {
  id: number;
  code: string;
  name: string;
  totalEmployees: number;
  heads: Array<{
    id: number;
    code: string;
    fullName: string;
    email: string;
    phone?: string;
    position: string;
    role: string;
    subordinates: Array<{
      id: number;
      code: string;
      fullName: string;
      email: string;
      position: string;
    }>;
  }>;
  staffWithoutHead: Array<{
    id: number;
    code: string;
    fullName: string;
    email: string;
    position: string;
  }>;
}

interface BehaviorGuide {
  level1?: string;
  level2?: string;
  level3?: string;
  level4?: string;
  level5?: string;
}

interface Criterion {
  id: number;
  name: string;
  category: 'KPI' | 'NĂNG LỰC' | 'THÁI ĐỘ' | string;
  description?: string | null;
  behaviorGuide?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    templateItems: number;
    evaluationDetails: number;
  };
}

interface AppraisalTemplate {
  id: number;
  name: string;
  positionId: number;
  description?: string | null;
  totalWeight: number;
  createdAt?: string;
  updatedAt?: string;
  position: {
    id: number;
    name: string;
    code: string;
  };
  items: Array<{
    id: number;
    templateId: number;
    criterionId: number;
    weight: number;
    criterion: Criterion;
  }>;
  _count?: {
    evaluationForms: number;
  };
}

interface GradingScale {
  id: number;
  grade: 'A' | 'B' | 'C' | 'D' | string;
  minScore: number;
  maxScore: number;
  description?: string | null;
}

// ==========================================
// US-03: APPRAISAL PERIODS & DASHBOARD TYPES
// ==========================================
interface AppraisalPeriod {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  goalDeadline?: string | null;
  selfReviewDeadline: string;
  managerReviewDeadline: string;
  status: 'DRAFT' | 'OPEN' | 'REVIEWING' | 'CLOSED';
  createdAt?: string;
  updatedAt?: string;
  isPastGoalDeadline?: boolean;
  isPastSelfDeadline?: boolean;
  isPastMgrDeadline?: boolean;
  isClosed?: boolean;
  autoPhase?: string;
  _count?: {
    evaluationForms: number;
    goals?: number;
  };
}

interface StaffProgressItem {
  id: number;
  code: string;
  fullName: string;
  email: string;
  position: string;
  formId: number | null;
  status: 'NOT_STARTED' | 'DRAFT' | 'SELF_SUBMITTED' | 'MANAGER_REVIEWED' | 'COMPLETED' | string;
  selfTotalScore: number | null;
  managerTotalScore: number | null;
  finalGrade: string | null;
  updatedAt: string | null;
}

interface DeptProgressItem {
  id: number;
  name: string;
  code: string;
  headName: string;
  headCode: string;
  totalStaff: number;
  notStarted: number;
  selfSubmitted: number;
  managerReviewed: number;
  submissionRate: number;
  reviewRate: number;
  statusTag: string;
  statusColor: string;
  staffList: StaffProgressItem[];
}

interface ProgressDashboardData {
  period: {
    id: number;
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    selfReviewDeadline: string;
    managerReviewDeadline: string;
    isSelfReviewLocked: boolean;
    isManagerReviewLocked: boolean;
    daysUntilSelfDeadline: number;
    daysUntilMgrDeadline: number;
  };
  summary: {
    totalEmployees: number;
    totalForms: number;
    notStartedTotal: number;
    selfSubmittedTotal: number;
    managerReviewedTotal: number;
    companySubmissionRate: number;
    companyReviewRate: number;
  };
  departments: DeptProgressItem[];
}

interface MyEvaluationForm {
  form: EvaluationFormRecord | null;
  gradingScales?: GradingScaleItem[];
  isSelfReviewLocked?: boolean;
  isManagerReviewLocked?: boolean;
  isPastSelfDeadline?: boolean;
  isPastMgrDeadline?: boolean;
  isClosed?: boolean;
  message?: string;
}

// ==========================================
// GSAP CANVAS CONSTELLATION COMPONENT
// ==========================================
function ConstellationBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = canvas.offsetWidth || (typeof window !== 'undefined' ? window.innerWidth : 800));
    let height = (canvas.height = canvas.offsetHeight || (typeof window !== 'undefined' ? window.innerHeight : 600));

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || window.innerWidth || 800;
      height = canvas.height = canvas.offsetHeight || window.innerHeight || 600;
    };
    window.addEventListener('resize', handleResize);

    const mouse = { x: -1000, y: -1000 };
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    window.addEventListener('mousemove', handleMouseMove);

    const numNodes = 48;
    const colors = [
      'rgba(37, 99, 235, ',
      'rgba(79, 70, 229, ',
      'rgba(147, 51, 234, ',
      'rgba(14, 165, 233, ',
    ];

    const nodes = Array.from({ length: numNodes }, () => ({
      x: Math.random() * (width || 800),
      y: Math.random() * (height || 600),
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      radius: Math.random() * 2.5 + 1.5,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const render = () => {
      if (width <= 0 || height <= 0) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        node.x += node.vx;
        node.y += node.vy;

        if (node.x < 0 || node.x > width) node.vx *= -1;
        if (node.y < 0 || node.y > height) node.vy *= -1;

        const mdx = mouse.x - node.x;
        const mdy = mouse.y - node.y;
        const mDist = Math.sqrt(mdx * mdx + mdy * mdy);
        if (mDist < 130) {
          node.x -= (mdx / mDist) * 0.6;
          node.y -= (mdy / mDist) * 0.6;

          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(99, 102, 241, ${0.35 * (1 - mDist / 130)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        const innerR = Math.max(0.1, node.radius * 0.1);
        const outerR = Math.max(innerR + 0.5, node.radius * 1.5);
        const grad = ctx.createRadialGradient(
          node.x - node.radius * 0.35,
          node.y - node.radius * 0.35,
          innerR,
          node.x,
          node.y,
          outerR
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, node.color + '0.9)');
        grad.addColorStop(1, node.color + '0.3)');

        ctx.save();
        ctx.shadowColor = node.color + '0.35)';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        for (let j = i + 1; j < nodes.length; j++) {
          const other = nodes[j];
          const dx = other.x - node.x;
          const dy = other.y - node.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(other.x, other.y);
            ctx.strokeStyle = `rgba(99, 102, 241, ${0.28 * (1 - dist / 120)})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

export default function PMSDashboard() {
  const { message } = App.useApp();

  // Session & View State
  const [session, setSession] = useState<UserSession | null>(null);
  const sessionRoleRef = useRef<string | undefined>(undefined);
  const sessionEmployeeIdRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    sessionRoleRef.current = session?.role;
    sessionEmployeeIdRef.current = session?.employeeId;
  }, [session?.role, session?.employeeId]);

  const [activeTab, setActiveTab] = useState<
    | 'employees'
    | 'departments'
    | 'positions'
    | 'criteria'
    | 'templates'
    | 'grading_scales'
    | 'periods'
    | 'progress_dashboard'
    | 'council_review'
    | 'audit_backup'
    | 'org_chart'
  >('employees');
  const [managerViewTab, setManagerViewTab] = useState<'evaluations' | 'goals' | 'subordinates' | 'self_eval'>('evaluations');
  const [employeeViewTab, setEmployeeViewTab] = useState<'current' | 'history'>('current');
  const [historyRefreshTrigger, setHistoryRefreshTrigger] = useState(0);
  const [loading, setLoading] = useState(false);

  // Core Data State
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [orgChart, setOrgChart] = useState<OrgChartNode[]>([]);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [templates, setTemplates] = useState<AppraisalTemplate[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScale[]>([]);
  const [periods, setPeriods] = useState<AppraisalPeriod[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Filter State - US-01
  const [searchText, setSearchText] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [selectedPos, setSelectedPos] = useState<string>('all');
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Filter State - US-02
  const [selectedCriterionCategory, setSelectedCriterionCategory] = useState<string>('ALL');
  const [criterionSearchText, setCriterionSearchText] = useState<string>('');
  const [selectedTemplatePosition, setSelectedTemplatePosition] = useState<string>('all');

  // Self Phone Edit & Template Clone Modals
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [cloneSourceTemplate, setCloneSourceTemplate] = useState<AppraisalTemplate | null>(null);
  const [cloneForm] = Form.useForm();
  const [cloningTemplate, setCloningTemplate] = useState(false);

  // Modals & Drawers - US-01
  const [viewEmployee, setViewEmployee] = useState<Employee | null>(null);
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [employeeForm] = Form.useForm();
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm] = Form.useForm();
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [posForm] = Form.useForm();
  const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
  const [changePasswordForm] = Form.useForm();
  const [changingPassword, setChangingPassword] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    successCount: number;
    errors: string[];
  } | null>(null);

  // Modals & Drawers - US-02: Criteria
  const [criterionModalOpen, setCriterionModalOpen] = useState(false);
  const [editingCriterion, setEditingCriterion] = useState<Criterion | null>(null);
  const [criterionForm] = Form.useForm();
  const [savingCriterion, setSavingCriterion] = useState(false);
  const [behaviorDrawerOpen, setBehaviorDrawerOpen] = useState(false);
  const [viewingCriterion, setViewingCriterion] = useState<Criterion | null>(null);

  // Modals & Drawers - US-02: Templates
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<AppraisalTemplate | null>(null);
  const [templateForm] = Form.useForm();
  const [templateItemsDraft, setTemplateItemsDraft] = useState<Array<{ criterionId: number; weight: number }>>([]);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Template Preview Modal
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<AppraisalTemplate | null>(null);

  // Modals & Drawers - US-02: Grading Scales
  const [gradingModalOpen, setGradingModalOpen] = useState(false);
  const [editingScale, setEditingScale] = useState<GradingScale | null>(null);
  const [scaleForm] = Form.useForm();
  const [savingScale, setSavingScale] = useState(false);

  // Universal Rubric Lookup for Employee and Manager roles
  const [rubricLookupOpen, setRubricLookupOpen] = useState(false);

  // Modals & State - US-03: Periods & Dashboard
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(null);
  const selectedPeriodIdRef = useRef<number | null>(null);
  useEffect(() => {
    selectedPeriodIdRef.current = selectedPeriodId;
  }, [selectedPeriodId]);
  const [progressData, setProgressData] = useState<ProgressDashboardData | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<AppraisalPeriod | null>(null);
  const [periodForm] = Form.useForm();
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [publishingForms, setPublishingForms] = useState(false);
  const [remindingDeptId, setRemindingDeptId] = useState<number | 'all' | null>(null);
  const [selectedDeptStaffList, setSelectedDeptStaffList] = useState<DeptProgressItem | null>(null);
  const [deptStaffDrawerOpen, setDeptStaffDrawerOpen] = useState(false);
  const [myEvaluation, setMyEvaluation] = useState<MyEvaluationForm | null>(null);
  const [periodSearchText, setPeriodSearchText] = useState('');
  const [periodStatusFilter, setPeriodStatusFilter] = useState<string>('ALL');
  const [hrCatalogModalOpen, setHrCatalogModalOpen] = useState(false);
  const [publishFallbackModal, setPublishFallbackModal] = useState<{
    periodId: number;
    missingPositions: Array<{ positionId: number; positionName: string; employeeCount: number }>;
    availableTemplates: Array<{ id: number; name: string; positionId: number }>;
  } | null>(null);
  const [publishFallbackMode, setPublishFallbackMode] = useState<'FALLBACK' | 'SKIP'>('FALLBACK');
  const [selectedFallbackTemplateId, setSelectedFallbackTemplateId] = useState<number | null>(null);

  // Login Form State
  const [loginForm] = Form.useForm();
  const [loggingIn, setLoggingIn] = useState(false);

  const heroShowcaseRef = useRef<HTMLDivElement | null>(null);

  // ==========================================
  // FETCH DATA
  // ==========================================
  const fetchProgressData = useCallback(async (periodId: number) => {
    setLoadingProgress(true);
    try {
      const res = await fetch(`/api/periods/${periodId}/progress`);
      const data = await res.json();
      if (res.ok) {
        setProgressData(data);
      } else {
        message.error(data.error || 'Lỗi tải tiến độ nộp phiếu');
      }
    } catch (err) {
      console.error(err);
      message.error('Lỗi kết nối khi tải tiến độ nộp phiếu');
    } finally {
      setLoadingProgress(false);
    }
  }, [message]);

  const refreshMyEvaluationOnly = useCallback(async (withNotifs = false) => {
    try {
      const [myFormRes, notifRes] = await Promise.all([
        fetch('/api/evaluations/my-form'),
        withNotifs ? fetch('/api/notifications') : Promise.resolve(null),
      ]);
      const myFormData = await myFormRes.json();
      if (myFormData && (myFormData.form || myFormData.message)) {
        setMyEvaluation(myFormData);
        if (Array.isArray(myFormData.gradingScales)) {
          setGradingScales(myFormData.gradingScales);
        }
      }
      if (notifRes) {
        const notifData = await notifRes.json();
        if (notifData && Array.isArray(notifData.notifications)) {
          setNotifications(notifData.notifications);
          setUnreadNotifCount(Number(notifData.unreadCount) || 0);
        }
      }
    } catch {
      // Keep current state cleanly
    }
  }, []);

  const refreshResource = useCallback(
    async (
      ...resources: Array<
        | 'employees'
        | 'departments'
        | 'positions'
        | 'org_chart'
        | 'criteria'
        | 'templates'
        | 'grading_scales'
        | 'periods'
      >
    ) => {
      try {
        await Promise.all(
          resources.map(async (resName) => {
            if (resName === 'employees') {
              const r = await fetch('/api/employees');
              const d = await r.json();
              if (Array.isArray(d)) setEmployees(d);
            } else if (resName === 'departments') {
              const r = await fetch('/api/departments');
              const d = await r.json();
              if (Array.isArray(d)) setDepartments(d);
            } else if (resName === 'positions') {
              const r = await fetch('/api/positions');
              const d = await r.json();
              if (Array.isArray(d)) setPositions(d);
            } else if (resName === 'org_chart') {
              const r = await fetch('/api/org-chart');
              const d = await r.json();
              if (Array.isArray(d)) setOrgChart(d);
            } else if (resName === 'criteria') {
              const r = await fetch('/api/criteria');
              const d = await r.json();
              if (Array.isArray(d?.criteria)) setCriteria(d.criteria);
            } else if (resName === 'templates') {
              const r = await fetch('/api/templates');
              const d = await r.json();
              if (Array.isArray(d?.templates)) setTemplates(d.templates);
            } else if (resName === 'grading_scales') {
              const r = await fetch('/api/grading-scales');
              const d = await r.json();
              if (Array.isArray(d?.gradingScales)) setGradingScales(d.gradingScales);
            } else if (resName === 'periods') {
              const r = await fetch('/api/periods');
              const d = await r.json();
              if (Array.isArray(d?.periods)) setPeriods(d.periods);
            }
          })
        );
      } catch {
        // Silent background refresh
      }
    },
    []
  );

  const handleOpenRubricLookup = useCallback(() => {
    setRubricLookupOpen(true);
    if (criteria.length === 0) {
      void refreshResource('criteria', 'grading_scales');
    }
  }, [criteria.length, refreshResource]);

  const fetchData = useCallback(
    async (roleOverride?: unknown, opts?: { background?: boolean; employeeId?: number }) => {
      if (!opts?.background) {
        setLoading(true);
      }
      try {
        const targetRole =
          typeof roleOverride === 'string' ? roleOverride : sessionRoleRef.current;
        const targetEmpId = opts?.employeeId ?? sessionEmployeeIdRef.current;

        if (targetRole === 'EMPLOYEE') {
          const [myFormRes, notifRes, periodRes] = await Promise.all([
            fetch('/api/evaluations/my-form'),
            fetch('/api/notifications'),
            fetch('/api/periods'),
          ]);
          const [myFormData, notifData, periodData] = await Promise.all([
            myFormRes.json(),
            notifRes.json(),
            periodRes.json(),
          ]);
          if (Array.isArray(periodData?.periods)) {
            setPeriods(periodData.periods);
          }
          if (myFormData && (myFormData.form || myFormData.message)) {
            setMyEvaluation(myFormData);
            if (Array.isArray(myFormData.gradingScales)) {
              setGradingScales(myFormData.gradingScales);
            }
          }
          if (notifData && Array.isArray(notifData.notifications)) {
            setNotifications(notifData.notifications);
            setUnreadNotifCount(Number(notifData.unreadCount) || 0);
          }
          return;
        }

        if (targetRole === 'MANAGER') {
          const empUrl = targetEmpId
            ? `/api/employees?managerId=${targetEmpId}`
            : '/api/employees';
          const [empRes, critRes, gradeRes, periodRes, myFormRes, notifRes] = await Promise.all([
            fetch(empUrl),
            fetch('/api/criteria'),
            fetch('/api/grading-scales'),
            fetch('/api/periods'),
            fetch('/api/evaluations/my-form'),
            fetch('/api/notifications'),
          ]);
          const [empData, critData, gradeData, periodData, myFormData, notifData] =
            await Promise.all([
              empRes.json(),
              critRes.json(),
              gradeRes.json(),
              periodRes.json(),
              myFormRes.json(),
              notifRes.json(),
            ]);

          if (Array.isArray(empData)) setEmployees(empData);
          if (critData?.criteria && Array.isArray(critData.criteria)) setCriteria(critData.criteria);
          if (gradeData?.gradingScales && Array.isArray(gradeData.gradingScales)) {
            setGradingScales(gradeData.gradingScales);
          }
          if (periodData?.periods && Array.isArray(periodData.periods)) {
            setPeriods(periodData.periods);
            if (periodData.periods.length > 0) {
              const openPeriod = periodData.periods.find((p: AppraisalPeriod) => p.status === 'OPEN');
              const defaultPid = openPeriod ? openPeriod.id : periodData.periods[0].id;
              const prevPid = selectedPeriodIdRef.current;
              const stillExists =
                prevPid && periodData.periods.some((p: AppraisalPeriod) => p.id === prevPid);
              setSelectedPeriodId(stillExists ? prevPid : defaultPid);
            } else {
              setSelectedPeriodId(null);
            }
          }
          if (myFormData && (myFormData.form || myFormData.message)) {
            setMyEvaluation(myFormData);
          }
          if (notifData && Array.isArray(notifData.notifications)) {
            setNotifications(notifData.notifications);
            setUnreadNotifCount(Number(notifData.unreadCount) || 0);
          }
          return;
        }

        const [empRes, deptRes, posRes, orgRes, critRes, tmplRes, gradeRes, periodRes, notifRes] =
          await Promise.all([
            fetch('/api/employees'),
            fetch('/api/departments'),
            fetch('/api/positions'),
            fetch('/api/org-chart'),
            fetch('/api/criteria'),
            fetch('/api/templates'),
            fetch('/api/grading-scales'),
            fetch('/api/periods'),
            fetch('/api/notifications'),
          ]);

        const [empData, deptData, posData, orgData, critData, tmplData, gradeData, periodData, notifData] =
          await Promise.all([
            empRes.json(),
            deptRes.json(),
            posRes.json(),
            orgRes.json(),
            critRes.json(),
            tmplRes.json(),
            gradeRes.json(),
            periodRes.json(),
            notifRes.json(),
          ]);

        if (Array.isArray(empData)) setEmployees(empData);
        if (Array.isArray(deptData)) setDepartments(deptData);
        if (Array.isArray(posData)) setPositions(posData);
        if (Array.isArray(orgData)) setOrgChart(orgData);
        if (critData?.criteria && Array.isArray(critData.criteria)) setCriteria(critData.criteria);
        if (tmplData?.templates && Array.isArray(tmplData.templates)) setTemplates(tmplData.templates);
        if (gradeData?.gradingScales && Array.isArray(gradeData.gradingScales)) {
          setGradingScales(gradeData.gradingScales);
        }
        if (periodData?.periods && Array.isArray(periodData.periods)) {
          setPeriods(periodData.periods);
          if (periodData.periods.length > 0) {
            const openPeriod = periodData.periods.find((p: AppraisalPeriod) => p.status === 'OPEN');
            const defaultPid = openPeriod ? openPeriod.id : periodData.periods[0].id;
            const prevPid = selectedPeriodIdRef.current;
            const stillExists =
              prevPid && periodData.periods.some((p: AppraisalPeriod) => p.id === prevPid);
            const resolvedPid = stillExists ? prevPid : defaultPid;
            setSelectedPeriodId(resolvedPid);
            if (targetRole === 'HR') {
              fetchProgressData(resolvedPid);
            }
          } else {
            setSelectedPeriodId(null);
            setProgressData(null);
          }
        }
        if (notifData && Array.isArray(notifData.notifications)) {
          setNotifications(notifData.notifications);
          setUnreadNotifCount(Number(notifData.unreadCount) || 0);
        }
      } catch (err) {
        console.error(err);
        if (!opts?.background) {
          message.error('Lỗi khi tải dữ liệu hệ thống!');
        }
      } finally {
        if (!opts?.background) {
          setLoading(false);
        }
      }
    },
    [fetchProgressData, message]
  );

  const handleMarkNotificationRead = async (id?: number) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : { markAll: true }),
      });
      if (res.ok) {
        if (id) {
          setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
          setUnreadNotifCount((prev) => Math.max(0, prev - 1));
        } else {
          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
          setUnreadNotifCount(0);
        }
      }
    } catch {
      message.error('Lỗi cập nhật trạng thái thông báo');
    }
  };

  const handleUpdateOwnPhone = async () => {
    if (!session?.employeeId) return;
    setSavingPhone(true);
    try {
      const cleanPhone = phoneInput.trim();
      const res = await fetch(`/api/employees/${session.employeeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: session.fullName,
          phone: cleanPhone || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSession((prev) => (prev ? { ...prev, phone: cleanPhone || null } : prev));
        setPhoneModalOpen(false);
        message.success('Đã cập nhật số điện thoại cá nhân!');
      } else {
        message.error(data.error || 'Không thể cập nhật số điện thoại');
      }
    } catch {
      message.error('Lỗi kết nối khi cập nhật số điện thoại');
    } finally {
      setSavingPhone(false);
    }
  };

  // Login Handler
  const handleLogin = async (values: { username: string; password: string }) => {
    setLoggingIn(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.ok) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('pms_session_active', 'true');
        }
        const activeUser = data.user;
        sessionRoleRef.current = activeUser?.role;
        sessionEmployeeIdRef.current = activeUser?.employeeId;
        setSession(activeUser);
        setLoggingIn(false);
        message.success(data.message || 'Đăng nhập thành công!');
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
        void fetchData(activeUser?.role, { employeeId: activeUser?.employeeId });
      } else {
        message.error(data.error || 'Đăng nhập thất bại');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    } finally {
      setLoggingIn(false);
    }
  };

  // Logout Handler
  const handleLogout = async () => {
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('pms_session_active');
      }
      await fetch('/api/auth/logout', { method: 'POST' });
      sessionRoleRef.current = undefined;
      sessionEmployeeIdRef.current = undefined;
      setSession(null);
      setEmployeeViewTab('current');
      setManagerViewTab('evaluations');
      setEmployees([]);
      setDepartments([]);
      setPositions([]);
      setOrgChart([]);
      setCriteria([]);
      setTemplates([]);
      setGradingScales([]);
      setPeriods([]);
      setProgressData(null);
      setSelectedPeriodId(null);
      setMyEvaluation(null);
      setNotifications([]);
      setUnreadNotifCount(0);
      message.info('Đã đăng xuất khỏi hệ thống');
    } catch {
      message.error('Lỗi đăng xuất');
    }
  };

  // Change Password Handler
  const handleChangePassword = async () => {
    try {
      const values = await changePasswordForm.validateFields();
      setChangingPassword(true);
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đổi mật khẩu thành công!');
        setChangePasswordModalOpen(false);
        changePasswordForm.resetFields();
      } else {
        message.error(data.error || 'Đổi mật khẩu thất bại');
      }
    } catch {
      // Form validation error
    } finally {
      setChangingPassword(false);
    }
  };

  // Reset Password for Employee (HR Only)
  const handleResetPassword = async (empId: number) => {
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId: empId }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã cấp lại mật khẩu mặc định: password123');
      } else {
        message.error(data.error || 'Lỗi cấp lại mật khẩu');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  // GSAP Entrance & Floating Animation for Login Hero Showcase
  useEffect(() => {
    if (session) return;
    let ctx: gsap.Context | undefined;
    try {
      ctx = gsap.context(() => {
        gsap.from('.gsap-hero-title', {
          opacity: 0,
          y: 25,
          duration: 0.9,
          ease: 'power3.out',
        });
        gsap.from('.gsap-hero-sub', {
          opacity: 0,
          y: 20,
          duration: 0.8,
          delay: 0.2,
          ease: 'power3.out',
        });
        gsap.from('.gsap-badge-group', {
          opacity: 0,
          y: 15,
          duration: 0.7,
          delay: 0.35,
          ease: 'power3.out',
        });
        gsap.from('.gsap-float-card-1', {
          opacity: 0,
          scale: 0.85,
          y: 30,
          duration: 0.9,
          delay: 0.5,
          ease: 'back.out(1.5)',
        });
        gsap.from('.gsap-float-card-2', {
          opacity: 0,
          scale: 0.85,
          y: 30,
          duration: 0.9,
          delay: 0.65,
          ease: 'back.out(1.5)',
        });

        // Smooth Infinite Floating
        gsap.to('.gsap-float-card-1', {
          y: -12,
          repeat: -1,
          yoyo: true,
          duration: 3.8,
          ease: 'sine.inOut',
        });
        gsap.to('.gsap-float-card-2', {
          y: 12,
          repeat: -1,
          yoyo: true,
          duration: 4.4,
          ease: 'sine.inOut',
          delay: 0.5,
        });
      }, heroShowcaseRef);
    } catch (e) {
      console.warn('GSAP animation skipped:', e);
    }

    return () => {
      ctx?.revert();
    };
  }, [session]);

  // Initial Authentication Check
  useEffect(() => {
    let ignore = false;

    async function checkAuthSession() {
      // Yêu cầu đăng nhập tường minh trong phiên tab trình duyệt hiện tại
      const isExplicitlyLoggedIn =
        typeof window !== 'undefined' &&
        sessionStorage.getItem('pms_session_active') === 'true';

      if (!isExplicitlyLoggedIn) {
        setSession(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const sessionRes = await fetch('/api/auth/me');
        const sessionData = await sessionRes.json();

        if (ignore) return;

        if (sessionData?.user) {
          sessionRoleRef.current = sessionData.user.role;
          sessionEmployeeIdRef.current = sessionData.user.employeeId;
          setSession(sessionData.user);
          fetchData(sessionData.user.role, { employeeId: sessionData.user.employeeId });
        } else {
          setSession(null);
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem('pms_session_active');
          }
        }
      } catch (e) {
        if (!ignore) {
          console.error('Session check error:', e);
          setSession(null);
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem('pms_session_active');
          }
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    checkAuthSession();

    return () => {
      ignore = true;
    };
  }, [fetchData]);

  // ==========================================
  // EMPLOYEE CRUD HANDLERS
  // ==========================================
  const handleOpenEmployeeModal = (emp?: Employee) => {
    if (emp) {
      setEditingEmployee(emp);
      employeeForm.setFieldsValue({
        code: emp.code,
        fullName: emp.fullName,
        email: emp.email,
        phone: emp.phone,
        departmentId: emp.departmentId,
        positionId: emp.positionId,
        managerId: emp.managerId || undefined,
        role: emp.role,
        isActive: emp.isActive !== false,
      });
    } else {
      setEditingEmployee(null);
      employeeForm.resetFields();
      employeeForm.setFieldsValue({
        role: 'EMPLOYEE',
        isActive: true,
      });
    }
    setEmployeeModalOpen(true);
  };

  const handleToggleEmployeeActive = async (emp: Employee) => {
    try {
      const nextActive = emp.isActive === false;
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: emp.fullName,
          phone: emp.phone,
          isActive: nextActive,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(
          nextActive
            ? `Đã kích hoạt lại tài khoản "${emp.fullName}"`
            : `Đã khóa mềm nhân sự "${emp.fullName}" (bảo toàn lịch sử đánh giá)`
        );
        void refreshResource('employees', 'org_chart');
      } else {
        message.error(data.error || 'Không thể thay đổi trạng thái nhân sự');
      }
    } catch {
      message.error('Lỗi kết nối khi cập nhật trạng thái');
    }
  };

  const handleSaveEmployee = async () => {
    try {
      const values = await employeeForm.validateFields();
      const isEdit = !!editingEmployee;
      const url = isEdit ? `/api/employees/${editingEmployee.id}` : '/api/employees';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật nhân viên thành công!' : 'Thêm mới nhân viên thành công!');
        setEmployeeModalOpen(false);
        void refreshResource('employees', 'org_chart');
      } else {
        message.error(data.error || 'Thao tác không thành công');
      }
    } catch {
      // Form validation error
    }
  };

  const handleDeleteEmployee = async (id: number) => {
    try {
      const res = await fetch(`/api/employees/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa nhân sự!');
        void refreshResource('employees', 'org_chart');
      } else {
        message.error(data.error || 'Lỗi khi xóa nhân sự');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  // ==========================================
  // DEPARTMENT CRUD HANDLERS
  // ==========================================
  const handleOpenDeptModal = (dept?: Department) => {
    if (dept) {
      setEditingDept(dept);
      deptForm.setFieldsValue({ name: dept.name, code: dept.code });
    } else {
      setEditingDept(null);
      deptForm.resetFields();
    }
    setDeptModalOpen(true);
  };

  const handleSaveDept = async () => {
    try {
      const values = await deptForm.validateFields();
      const isEdit = !!editingDept;
      const url = isEdit ? `/api/departments/${editingDept.id}` : '/api/departments';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật phòng ban thành công!' : 'Thêm mới phòng ban thành công!');
        setDeptModalOpen(false);
        void refreshResource('departments', 'employees', 'org_chart');
      } else {
        message.error(data.error || 'Lỗi lưu phòng ban');
      }
    } catch {
      // Validation error
    }
  };

  const handleDeleteDept = async (id: number) => {
    try {
      const res = await fetch(`/api/departments/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa phòng ban!');
        void refreshResource('departments', 'org_chart');
      } else {
        message.error(data.error || 'Lỗi xóa phòng ban');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  // ==========================================
  // POSITION CRUD HANDLERS
  // ==========================================
  const handleOpenPosModal = (pos?: Position) => {
    if (pos) {
      setEditingPos(pos);
      posForm.setFieldsValue({ name: pos.name, code: pos.code });
    } else {
      setEditingPos(null);
      posForm.resetFields();
    }
    setPosModalOpen(true);
  };

  const handleSavePos = async () => {
    try {
      const values = await posForm.validateFields();
      const isEdit = !!editingPos;
      const url = isEdit ? `/api/positions/${editingPos.id}` : '/api/positions';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật chức vụ thành công!' : 'Thêm mới chức vụ thành công!');
        setPosModalOpen(false);
        void refreshResource('positions', 'employees');
      } else {
        message.error(data.error || 'Lỗi lưu chức vụ');
      }
    } catch {
      // Validation error
    }
  };

  const handleDeletePos = async (id: number) => {
    try {
      const res = await fetch(`/api/positions/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa chức vụ!');
        void refreshResource('positions');
      } else {
        message.error(data.error || 'Lỗi xóa chức vụ');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  // ==========================================
  // EXCEL IMPORT & EXPORT
  // ==========================================
  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch('/api/employees/export-template');
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        message.error(data.error || 'Không thể tải file mẫu Excel!');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Mau_Nhap_Nhan_Su_PMS.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('Đã tải xuống file mẫu Excel!');
    } catch {
      message.error('Lỗi kết nối khi tải file mẫu Excel');
    }
  };

  const handleImportExcel = async () => {
    if (fileList.length === 0) {
      message.warning('Vui lòng chọn file Excel để import!');
      return;
    }

    const formData = new FormData();
    formData.append('file', fileList[0] as unknown as Blob);

    setImporting(true);
    try {
      const res = await fetch('/api/employees/import', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        setImportResult(data);
        message.success(`Đã import thành công ${data.successCount} nhân viên!`);
        void refreshResource('employees', 'org_chart');
      } else {
        message.error(data.error || 'Import thất bại');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi import');
    } finally {
      setImporting(false);
    }
  };

  // ==========================================
  // US-02: CRITERIA CRUD HANDLERS
  // ==========================================
  const parseBehaviorGuide = (guideStr?: string | null): BehaviorGuide => {
    if (!guideStr) return {};
    try {
      return JSON.parse(guideStr);
    } catch {
      return {};
    }
  };

  const handleOpenCriterionModal = (crit?: Criterion) => {
    if (crit) {
      setEditingCriterion(crit);
      const bg = parseBehaviorGuide(crit.behaviorGuide);
      criterionForm.setFieldsValue({
        name: crit.name,
        category: crit.category,
        description: crit.description,
        level1: bg.level1 || '',
        level2: bg.level2 || '',
        level3: bg.level3 || '',
        level4: bg.level4 || '',
        level5: bg.level5 || '',
      });
    } else {
      setEditingCriterion(null);
      criterionForm.resetFields();
      criterionForm.setFieldsValue({
        category: 'KPI',
      });
    }
    setCriterionModalOpen(true);
  };

  const handleSaveCriterion = async () => {
    try {
      const values = await criterionForm.validateFields();
      setSavingCriterion(true);

      const behaviorGuide = {
        level1: values.level1?.trim() || 'Chưa hoàn thành chỉ tiêu, vi phạm quy trình hoặc cần giám sát liên tục.',
        level2: values.level2?.trim() || 'Đạt một phần chỉ tiêu, cần hỗ trợ thường xuyên từ quản lý.',
        level3: values.level3?.trim() || 'Hoàn thành đầy đủ chỉ tiêu công việc theo chuẩn quy định.',
        level4: values.level4?.trim() || 'Hoàn thành vượt chỉ tiêu, chủ động đề xuất sáng kiến tối ưu.',
        level5: values.level5?.trim() || 'Xuất sắc vượt bậc, dẫn dắt đội ngũ và là hình mẫu tiêu biểu.',
      };

      const payload = {
        name: values.name.trim(),
        category: values.category,
        description: values.description?.trim() || null,
        behaviorGuide: JSON.stringify(behaviorGuide),
      };

      const isEdit = !!editingCriterion;
      const url = isEdit ? `/api/criteria/${editingCriterion.id}` : '/api/criteria';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật tiêu chí thành công!' : 'Tạo mới tiêu chí thành công!');
        setCriterionModalOpen(false);
        void refreshResource('criteria', 'templates');
      } else {
        message.error(data.error || 'Lỗi khi lưu tiêu chí');
      }
    } catch {
      // Form validation error
    } finally {
      setSavingCriterion(false);
    }
  };

  const handleDeleteCriterion = async (id: number) => {
    try {
      const res = await fetch(`/api/criteria/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa tiêu chí khỏi kho chuẩn!');
        void refreshResource('criteria');
      } else {
        message.error(data.error || 'Lỗi xóa tiêu chí');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    }
  };

  const handleOpenBehaviorDrawer = (crit: Criterion) => {
    setViewingCriterion(crit);
    setBehaviorDrawerOpen(true);
  };

  // ==========================================
  // US-02: TEMPLATES CRUD & BUILDER HANDLERS
  // ==========================================
  const handleOpenTemplateModal = (tmpl?: AppraisalTemplate) => {
    if (tmpl) {
      setEditingTemplate(tmpl);
      templateForm.setFieldsValue({
        name: tmpl.name,
        positionId: tmpl.positionId,
        description: tmpl.description,
      });
      setTemplateItemsDraft(
        tmpl.items.map((it) => ({
          criterionId: it.criterionId,
          weight: it.weight,
        }))
      );
    } else {
      setEditingTemplate(null);
      templateForm.resetFields();
      if (criteria.length > 0) {
        // Pre-select first 4 criteria with exact sum = 100%
        const picked = criteria.slice(0, 4);
        const baseWeight = Math.floor(100 / picked.length);
        const remainder = 100 - baseWeight * picked.length;
        const initial = picked.map((c, idx) => ({
          criterionId: c.id,
          weight: idx === 0 ? baseWeight + remainder : baseWeight,
        }));
        setTemplateItemsDraft(initial);
      } else {
        setTemplateItemsDraft([]);
      }
    }
    setTemplateModalOpen(true);
  };

  // Real-time Total Weight calculation
  const currentTotalWeight = useMemo(() => {
    return templateItemsDraft.reduce((sum, item) => sum + (Number(item.weight) || 0), 0);
  }, [templateItemsDraft]);

  const isTotalWeightValid = useMemo(() => {
    return Math.abs(currentTotalWeight - 100) <= 0.01;
  }, [currentTotalWeight]);

  // Auto-balance weights equally among selected items
  const handleAutoBalanceWeights = () => {
    const len = templateItemsDraft.length;
    if (len === 0) return;
    const baseWeight = Math.floor(100 / len);
    const remainder = 100 - baseWeight * len;

    const updated = templateItemsDraft.map((item, idx) => ({
      ...item,
      weight: idx === 0 ? baseWeight + remainder : baseWeight,
    }));
    setTemplateItemsDraft(updated);
    message.success(`Đã tự động cân đối đều trọng số cho ${len} tiêu chí = 100%!`);
  };

  const handleAddCriterionToDraft = (criterionId: number) => {
    if (templateItemsDraft.some((item) => item.criterionId === criterionId)) {
      message.warning('Tiêu chí này đã có trong mẫu phiếu!');
      return;
    }
    setTemplateItemsDraft([...templateItemsDraft, { criterionId, weight: 10 }]);
  };

  const handleRemoveCriterionFromDraft = (criterionId: number) => {
    setTemplateItemsDraft(templateItemsDraft.filter((item) => item.criterionId !== criterionId));
  };

  const handleUpdateWeightInDraft = (criterionId: number, weight: number) => {
    setTemplateItemsDraft(
      templateItemsDraft.map((item) =>
        item.criterionId === criterionId ? { ...item, weight: Number(weight) || 0 } : item
      )
    );
  };

  const handleSaveTemplate = async () => {
    try {
      const values = await templateForm.validateFields();

      if (templateItemsDraft.length === 0) {
        message.error('Mẫu phiếu phải có ít nhất một tiêu chí đánh giá!');
        return;
      }

      if (!isTotalWeightValid) {
        message.error(
          `Ràng buộc nghiệp vụ: Tổng tỷ lệ trọng số phải bằng đúng 100%! Hiện tại là ${currentTotalWeight.toFixed(
            1
          )}%. Vui lòng điều chỉnh hoặc dùng nút "Cân đối đều trọng số"!`
        );
        return;
      }

      setSavingTemplate(true);
      const payload = {
        name: values.name.trim(),
        positionId: values.positionId,
        description: values.description?.trim() || null,
        items: templateItemsDraft,
      };

      const isEdit = !!editingTemplate;
      const url = isEdit ? `/api/templates/${editingTemplate.id}` : '/api/templates';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật mẫu phiếu đánh giá thành công!' : 'Tạo mới mẫu phiếu đánh giá thành công!');
        setTemplateModalOpen(false);
        void refreshResource('templates');
      } else {
        message.error(data.error || 'Lỗi khi lưu mẫu phiếu');
      }
    } catch {
      // Form validation error
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      const res = await fetch(`/api/templates/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa mẫu phiếu đánh giá!');
        void refreshResource('templates');
      } else {
        message.error(data.error || 'Lỗi xóa mẫu phiếu');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    }
  };

  const handleOpenCloneModal = (tmpl: AppraisalTemplate) => {
    setCloneSourceTemplate(tmpl);
    cloneForm.setFieldsValue({
      name: `${tmpl.name} (Bản sao)`,
      positionId: tmpl.positionId,
      description: tmpl.description || '',
    });
  };

  const handleCloneTemplate = async () => {
    if (!cloneSourceTemplate) return;
    try {
      const values = await cloneForm.validateFields();
      setCloningTemplate(true);
      const res = await fetch(`/api/templates/${cloneSourceTemplate.id}/clone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name?.trim(),
          positionId: values.positionId,
          description: values.description?.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã nhân bản mẫu phiếu thành công!');
        setCloneSourceTemplate(null);
        void refreshResource('templates');
      } else {
        message.error(data.error || 'Lỗi nhân bản mẫu phiếu');
      }
    } catch {
      // Validation error
    } finally {
      setCloningTemplate(false);
    }
  };

  const handlePreviewTemplate = (tmpl: AppraisalTemplate) => {
    setPreviewTemplate(tmpl);
    setPreviewModalOpen(true);
  };

  // ==========================================
  // US-02: GRADING SCALES HANDLERS
  // ==========================================
  const handleOpenScaleModal = (scale: GradingScale) => {
    setEditingScale(scale);
    scaleForm.setFieldsValue({
      grade: scale.grade,
      minScore: scale.minScore,
      maxScore: scale.maxScore,
      description: scale.description,
    });
    setGradingModalOpen(true);
  };

  const handleSaveScale = async () => {
    if (!editingScale) return;
    try {
      const values = await scaleForm.validateFields();
      setSavingScale(true);

      const res = await fetch(`/api/grading-scales/${editingScale.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minScore: values.minScore,
          maxScore: values.maxScore,
          description: values.description,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Cập nhật thang điểm xếp loại thành công!');
        setGradingModalOpen(false);
        void refreshResource('grading_scales');
      } else {
        message.error(data.error || 'Lỗi cập nhật thang điểm');
      }
    } catch {
      // Form validation error
    } finally {
      setSavingScale(false);
    }
  };

  // ==========================================
  // US-03: APPRAISAL PERIODS & DASHBOARD HANDLERS
  // ==========================================
  const handleOpenPeriodModal = (period?: AppraisalPeriod) => {
    if (period) {
      setEditingPeriod(period);
      periodForm.setFieldsValue({
        name: period.name,
        startDate: formatDateInputVN(period.startDate),
        goalDeadline: period.goalDeadline ? formatDateInputVN(period.goalDeadline) : '',
        selfReviewDeadline: formatDateInputVN(period.selfReviewDeadline),
        managerReviewDeadline: formatDateInputVN(period.managerReviewDeadline),
        endDate: formatDateInputVN(period.endDate),
        status: period.status,
      });
    } else {
      setEditingPeriod(null);
      periodForm.resetFields();
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const monthStr = month < 10 ? `0${month}` : `${month}`;
      const lastDay = new Date(year, month, 0).getDate();
      periodForm.setFieldsValue({
        name: `Kỳ đánh giá Tháng ${month}/${year}`,
        startDate: `${year}-${monthStr}-01`,
        goalDeadline: `${year}-${monthStr}-10`,
        selfReviewDeadline: `${year}-${monthStr}-20`,
        managerReviewDeadline: `${year}-${monthStr}-27`,
        endDate: `${year}-${monthStr}-${lastDay}`,
        status: 'OPEN',
      });
    }
    setPeriodModalOpen(true);
  };

  const handleApplyPeriodPreset = (
    presetKey: 'this_month' | 'next_month' | 'this_quarter' | 'half_year' | 'full_year'
  ) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    let name = '';
    let start = '';
    let goalDeadline = '';
    let selfDeadline = '';
    let mgrDeadline = '';
    let end = '';

    if (presetKey === 'this_month') {
      const monthStr = month < 10 ? `0${month}` : `${month}`;
      const lastDay = new Date(year, month, 0).getDate();
      name = `Kỳ đánh giá Tháng ${month}/${year}`;
      start = `${year}-${monthStr}-01`;
      goalDeadline = `${year}-${monthStr}-10`;
      selfDeadline = `${year}-${monthStr}-20`;
      mgrDeadline = `${year}-${monthStr}-27`;
      end = `${year}-${monthStr}-${lastDay}`;
    } else if (presetKey === 'next_month') {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      const monthStr = nextMonth < 10 ? `0${nextMonth}` : `${nextMonth}`;
      const lastDay = new Date(nextYear, nextMonth, 0).getDate();
      name = `Kỳ đánh giá Tháng ${nextMonth}/${nextYear}`;
      start = `${nextYear}-${monthStr}-01`;
      goalDeadline = `${nextYear}-${monthStr}-10`;
      selfDeadline = `${nextYear}-${monthStr}-20`;
      mgrDeadline = `${nextYear}-${monthStr}-27`;
      end = `${nextYear}-${monthStr}-${lastDay}`;
    } else if (presetKey === 'this_quarter') {
      const currentQ = Math.floor((month - 1) / 3) + 1;
      const startMonth = (currentQ - 1) * 3 + 1;
      const endMonth = currentQ * 3;
      const startMonthStr = startMonth < 10 ? `0${startMonth}` : `${startMonth}`;
      const endMonthStr = endMonth < 10 ? `0${endMonth}` : `${endMonth}`;
      const lastDay = new Date(year, endMonth, 0).getDate();
      name = `Kỳ đánh giá Quý ${currentQ}/${year}`;
      start = `${year}-${startMonthStr}-01`;
      goalDeadline = `${year}-${startMonthStr}-20`;
      selfDeadline = `${year}-${endMonthStr}-15`;
      mgrDeadline = `${year}-${endMonthStr}-25`;
      end = `${year}-${endMonthStr}-${lastDay}`;
    } else if (presetKey === 'half_year') {
      const isSecondHalf = month > 6;
      name = isSecondHalf ? `Kỳ đánh giá 6 tháng cuối năm ${year}` : `Kỳ đánh giá 6 tháng đầu năm ${year}`;
      start = isSecondHalf ? `${year}-07-01` : `${year}-01-01`;
      goalDeadline = isSecondHalf ? `${year}-07-20` : `${year}-01-20`;
      selfDeadline = isSecondHalf ? `${year}-12-15` : `${year}-06-15`;
      mgrDeadline = isSecondHalf ? `${year}-12-25` : `${year}-06-25`;
      end = isSecondHalf ? `${year}-12-31` : `${year}-06-30`;
    } else if (presetKey === 'full_year') {
      name = `Kỳ đánh giá tổng kết năm ${year}`;
      start = `${year}-01-01`;
      goalDeadline = `${year}-02-15`;
      selfDeadline = `${year}-12-20`;
      mgrDeadline = `${year}-12-28`;
      end = `${year}-12-31`;
    }

    periodForm.setFieldsValue({
      name,
      startDate: start,
      goalDeadline,
      selfReviewDeadline: selfDeadline,
      managerReviewDeadline: mgrDeadline,
      endDate: end,
    });
    message.success(`Đã áp dụng mẫu thiết lập nhanh: ${name}!`);
  };

  const handleSavePeriod = async () => {
    try {
      const values = await periodForm.validateFields();
      const start = new Date(`${values.startDate}T00:00:00.000+07:00`);
      const goalDeadlineVal =
        values.goalDeadline && String(values.goalDeadline).trim() !== ''
          ? new Date(`${values.goalDeadline}T23:59:59.999+07:00`)
          : null;
      const selfDeadline = new Date(`${values.selfReviewDeadline}T23:59:59.999+07:00`);
      const mgrDeadline = new Date(`${values.managerReviewDeadline}T23:59:59.999+07:00`);
      const end = new Date(`${values.endDate}T23:59:59.999+07:00`);

      // Business Rule Validation
      if (start >= selfDeadline) {
        message.error('Ngày mở kỳ (Start Date) phải diễn ra trước hạn chót nhân viên tự đánh giá!');
        return;
      }
      if (goalDeadlineVal && (goalDeadlineVal < start || goalDeadlineVal > selfDeadline)) {
        message.error('Hạn đăng ký KPI đầu kỳ phải nằm từ ngày mở kỳ đến trước hoặc bằng hạn tự đánh giá!');
        return;
      }
      if (selfDeadline >= mgrDeadline) {
        message.error('Hạn chót nhân viên tự đánh giá phải trước hạn chót trưởng bộ phận duyệt!');
        return;
      }
      if (mgrDeadline > end) {
        message.error('Hạn chót trưởng bộ phận duyệt phải trước hoặc bằng ngày kết thúc kỳ!');
        return;
      }

      setSavingPeriod(true);
      const payload = {
        name: values.name.trim(),
        startDate: values.startDate,
        goalDeadline: values.goalDeadline ? values.goalDeadline : null,
        selfReviewDeadline: values.selfReviewDeadline,
        managerReviewDeadline: values.managerReviewDeadline,
        endDate: values.endDate,
        status: values.status || 'OPEN',
      };

      const isEdit = !!editingPeriod;
      const url = isEdit ? `/api/periods/${editingPeriod.id}` : '/api/periods';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        message.success(isEdit ? 'Cập nhật kỳ đánh giá thành công!' : 'Tạo mới kỳ đánh giá thành công!');
        setPeriodModalOpen(false);
        void refreshResource('periods');
        if (data.period?.id) {
          setSelectedPeriodId(data.period.id);
          fetchProgressData(data.period.id);
        }
      } else {
        message.error(data.error || 'Lỗi khi lưu kỳ đánh giá');
      }
    } catch {
      // Form validation error
    } finally {
      setSavingPeriod(false);
    }
  };

  const handlePublishForms = async (
    periodId: number,
    options?: { fallbackTemplateId?: number; missingPolicy?: 'SKIP' }
  ) => {
    setPublishingForms(true);
    try {
      const res = await fetch(`/api/periods/${periodId}/publish-forms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      const data = await res.json();
      if (res.ok) {
        confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
        message.success(data.message || 'Đã phát hành phiếu đánh giá tự động thành công!');
        setPublishFallbackModal(null);
        void refreshResource('periods');
        fetchProgressData(periodId);
      } else if (data.requiresFallbackConfirmation) {
        const templatesList: Array<{ id: number; name: string; positionId: number }> =
          Array.isArray(data.availableTemplates) ? data.availableTemplates : [];
        setPublishFallbackMode('FALLBACK');
        setSelectedFallbackTemplateId(templatesList[0]?.id ?? null);
        setPublishFallbackModal({
          periodId,
          missingPositions: data.missingTemplatePositions || [],
          availableTemplates: templatesList,
        });
      } else {
        message.error(data.error || 'Lỗi phát hành phiếu đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi phát hành phiếu');
    } finally {
      setPublishingForms(false);
    }
  };

  const [downloadingBackupId, setDownloadingBackupId] = useState<number | null>(null);

  const handleDownloadPeriodBackup = async (periodId: number) => {
    setDownloadingBackupId(periodId);
    try {
      const res = await fetch(`/api/periods/${periodId}/backup`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        message.error(errData.error || 'Lỗi xuất bản sao lưu dữ liệu');
        return;
      }
      const checksum = res.headers.get('X-Backup-Checksum-Sha256') || '';
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const fileName = match?.[1] || `PMS_Backup_Ky_${periodId}.json`;

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      message.success(
        checksum
          ? `Đã tải bản sao lưu "${fileName}" (SHA-256: ${checksum.slice(0, 12)}...)`
          : `Đã tải bản sao lưu "${fileName}"`
      );
    } catch {
      message.error('Lỗi kết nối khi sao lưu dữ liệu');
    } finally {
      setDownloadingBackupId(null);
    }
  };

  const handleTogglePeriodStatus = async (period: AppraisalPeriod) => {
    if (period.status === 'CLOSED') {
      message.warning('Kỳ đánh giá đã khóa chỉ đọc (Read-only), không thể mở lại!');
      return;
    }
    try {
      const res = await fetch(`/api/periods/${period.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CLOSED' }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã đóng và khóa chỉ đọc (Read-only) kỳ đánh giá thành công!');
        void refreshResource('periods');
        fetchProgressData(period.id);
      } else {
        message.error(data.error || 'Lỗi cập nhật trạng thái kỳ');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    }
  };

  const handleDeletePeriod = async (periodId: number) => {
    try {
      const res = await fetch(`/api/periods/${periodId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa kỳ đánh giá thành công!');
        void refreshResource('periods');
      } else {
        message.error(data.error || 'Lỗi xóa kỳ đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const handleRemind = async (periodId: number, deptId?: number, empId?: number) => {
    try {
      setRemindingDeptId(deptId ? deptId : 'all');
      const res = await fetch(`/api/periods/${periodId}/remind`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ departmentId: deptId, employeeId: empId }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã gửi đôn đốc thành công!');
      } else {
        message.error(data.error || 'Lỗi gửi đôn đốc');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi gửi đôn đốc');
    } finally {
      setRemindingDeptId(null);
    }
  };

  const handleOpenDeptStaffDrawer = (deptProgress: DeptProgressItem) => {
    setSelectedDeptStaffList(deptProgress);
    setDeptStaffDrawerOpen(true);
  };

  // ==========================================
  // FILTERED DATA SETS
  // ==========================================
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const matchSearch =
        searchText === '' ||
        emp.fullName.toLowerCase().includes(searchText.toLowerCase()) ||
        emp.code.toLowerCase().includes(searchText.toLowerCase()) ||
        emp.email.toLowerCase().includes(searchText.toLowerCase()) ||
        (emp.phone && emp.phone.includes(searchText));

      const matchDept = selectedDept === 'all' || String(emp.departmentId) === selectedDept;
      const matchPos = selectedPos === 'all' || String(emp.positionId) === selectedPos;
      const matchStatus =
        employeeStatusFilter === 'all' ||
        (employeeStatusFilter === 'active' ? emp.isActive !== false : emp.isActive === false);

      return matchSearch && matchDept && matchPos && matchStatus;
    });
  }, [employees, searchText, selectedDept, selectedPos, employeeStatusFilter]);

  const filteredCriteria = useMemo(() => {
    return criteria.filter((c) => {
      const matchCategory = selectedCriterionCategory === 'ALL' || c.category === selectedCriterionCategory;
      const matchSearch =
        criterionSearchText === '' ||
        c.name.toLowerCase().includes(criterionSearchText.toLowerCase()) ||
        (c.description && c.description.toLowerCase().includes(criterionSearchText.toLowerCase()));
      return matchCategory && matchSearch;
    });
  }, [criteria, selectedCriterionCategory, criterionSearchText]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (selectedTemplatePosition === 'all') return true;
      return String(t.positionId) === selectedTemplatePosition;
    });
  }, [templates, selectedTemplatePosition]);

  const filteredPeriods = useMemo(() => {
    return periods.filter((p) => {
      const matchSearch =
        periodSearchText === '' ||
        p.name.toLowerCase().includes(periodSearchText.toLowerCase());
      const matchStatus =
        periodStatusFilter === 'ALL' || p.status === periodStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [periods, periodSearchText, periodStatusFilter]);

  // Current Active Period & Short Name for Header and Forms
  const currentActivePeriod = useMemo(() => {
    if (selectedPeriodId) {
      const found = periods.find((p) => p.id === selectedPeriodId);
      if (found) return found;
    }
    const now = new Date();
    // Prioritize open period encompassing today
    const active = periods.find(
      (p) => p.status === 'OPEN' && new Date(p.startDate) <= now && new Date(p.endDate) >= now
    );
    if (active) return active;
    const anyOpen = periods.find((p) => p.status === 'OPEN');
    if (anyOpen) return anyOpen;
    return periods[0] || (myEvaluation?.form?.period as AppraisalPeriod | undefined) || null;
  }, [periods, selectedPeriodId, myEvaluation?.form?.period]);

  const activePeriodShortName = useMemo(() => {
    if (!currentActivePeriod) return 'Quý 4 / 2026';
    const match = currentActivePeriod.name.match(/Quý\s*(\d)\s*[\/\-]?\s*(\d{4})/i);
    if (match) {
      return `Quý ${match[1]} / ${match[2]}`;
    }
    return currentActivePeriod.name;
  }, [currentActivePeriod]);

  const managerSubordinates = useMemo(() => {
    if (!session?.employeeId) return [];
    return employees.filter((e) => e.managerId === session.employeeId && e.isActive !== false);
  }, [employees, session]);

  const stats = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.isActive !== false);
    const total = activeEmployees.length;
    const withManager = activeEmployees.filter((e) => e.managerId !== null).length;
    const managers = activeEmployees.filter(
      (e) => e.role === 'MANAGER' || (e.subordinateCount && e.subordinateCount > 0)
    ).length;
    const routingRate = total > 0 ? Math.round((withManager / total) * 100) : 0;
    return { total, withManager, managers, routingRate };
  }, [employees]);

  // Criteria Category Counts
  const criteriaStats = useMemo(() => {
    const kpiCount = criteria.filter((c) => c.category === 'KPI').length;
    const compCount = criteria.filter((c) => c.category === 'NĂNG LỰC').length;
    const attCount = criteria.filter((c) => c.category === 'THÁI ĐỘ').length;
    return { total: criteria.length, kpiCount, compCount, attCount };
  }, [criteria]);

  // ==========================================
  // TABLE COLUMNS - EMPLOYEES
  // ==========================================
  const employeeColumns: ColumnsType<Employee> = [
    {
      title: 'Mã NV',
      dataIndex: 'code',
      key: 'code',
      width: 86,
      align: 'center',
      render: (code: string) => (
        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[13px] tabular-nums font-bold bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs whitespace-nowrap">
          {code}
        </span>
      ),
    },
    {
      title: <div className="text-center w-full">Họ và tên</div>,
      dataIndex: 'fullName',
      key: 'fullName',
      width: 220,
      onHeaderCell: () => ({
        style: { textAlign: 'center' },
      }),
      render: (name: string, record: Employee) => (
        <div
          className="flex items-center gap-2.5 cursor-pointer group py-1"
          onClick={() => {
            setViewEmployee(record);
            setDetailDrawerOpen(true);
          }}
        >
          <div className="relative shrink-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm transition-transform duration-200 group-hover:scale-105 ${
                record.role === 'HR'
                  ? 'bg-gradient-to-tr from-rose-500 to-red-400'
                  : record.role === 'MANAGER'
                  ? 'bg-gradient-to-tr from-blue-600 to-indigo-500'
                  : 'bg-gradient-to-tr from-emerald-500 to-teal-400'
              }`}
            >
              {name.charAt(0)}
            </div>
            {record.role === 'MANAGER' && (
              <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-amber-950 flex items-center justify-center shadow-xs">
                <Crown className="w-2.5 h-2.5" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-slate-800 text-[13.5px] leading-snug group-hover:text-blue-600 transition-colors whitespace-nowrap">
              {name}
            </div>
            <div className="text-xs text-slate-600 font-normal whitespace-nowrap mt-0.5">{record.email}</div>
          </div>
        </div>
      ),
    },
    {
      title: <div className="text-center w-full">Phòng ban</div>,
      dataIndex: ['department', 'name'],
      key: 'department',
      width: 210,
      onHeaderCell: () => ({
        style: { textAlign: 'center' },
      }),
      render: (deptName: string, record: Employee) => (
        <div className="py-1">
          <div className="flex items-start gap-1.5">
            <Building className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-800 text-[13px] leading-snug block max-w-[225px]">
                {deptName}
              </span>
              <span className="text-[11px] tabular-nums text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200/80 inline-block mt-1">
                {record.department.code}
              </span>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Chức danh',
      dataIndex: ['position', 'name'],
      key: 'position',
      width: 172,
      align: 'center',
      render: (posName: string) => (
        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-[13px] font-medium bg-slate-100 text-slate-700 border border-slate-200/90 whitespace-nowrap text-center">
          {posName}
        </span>
      ),
    },
    {
      title: 'Quản lý trực tiếp',
      dataIndex: 'manager',
      key: 'manager',
      width: 165,
      align: 'center',
      render: (manager: Employee['manager'], record: Employee) => {
        if (!manager) {
          return (
            <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-medium bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs whitespace-nowrap">
              <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              Chưa gán cấp trên
            </span>
          );
        }
        return (
          <div className="inline-flex items-center justify-center gap-2 py-0.5">
            <div className="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
              <Crown className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <span className="font-semibold text-slate-800 text-[13px] whitespace-nowrap">{manager.fullName}</span>
            {record.subordinateCount && record.subordinateCount > 0 ? (
              <Badge count={`+${record.subordinateCount}`} style={{ backgroundColor: '#4f46e5' }} />
            ) : null}
          </div>
        );
      },
    },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      key: 'role',
      width: 112,
      align: 'center',
      render: (role: string) => {
        const isHr = role === 'HR';
        const isMgr = role === 'MANAGER';
        return (
          <span
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-0.5 rounded-full text-[13px] font-semibold border whitespace-nowrap ${
              isHr
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : isMgr
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isHr ? 'bg-rose-500' : isMgr ? 'bg-blue-500' : 'bg-emerald-500'
              }`}
            />
            {isHr ? 'Hội đồng HR' : isMgr ? 'Trưởng phòng' : 'Nhân viên'}
          </span>
        );
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 120,
      align: 'center',
      render: (isActive: boolean | undefined) =>
        isActive === false ? (
          <Tag color="default" className="m-0 font-semibold rounded-full px-2.5 text-slate-600">
            Ngừng hoạt động
          </Tag>
        ) : (
          <Tag color="green" className="m-0 font-semibold rounded-full px-2.5">
            Đang hoạt động
          </Tag>
        ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 158,
      fixed: 'right',
      align: 'center',
      render: (_: unknown, record: Employee) => (
        <Space size={2}>
          <Tooltip title="Xem chi tiết hồ sơ">
            <Button
              type="text"
              size="small"
              icon={<Eye className="w-4 h-4 text-slate-600 hover:text-blue-600" />}
              onClick={() => {
                setViewEmployee(record);
                setDetailDrawerOpen(true);
              }}
            />
          </Tooltip>
          {session?.role === 'HR' && (
            <>
              <Tooltip title="Chỉnh sửa thông tin">
                <Button
                  type="text"
                  size="small"
                  icon={<Edit3 className="w-4 h-4 text-blue-600" />}
                  onClick={() => handleOpenEmployeeModal(record)}
                />
              </Tooltip>
              <Tooltip title={record.isActive === false ? 'Kích hoạt lại tài khoản' : 'Khóa mềm (Ngừng hoạt động)'}>
                <Popconfirm
                  title={record.isActive === false ? 'Kích hoạt lại nhân sự?' : 'Khóa mềm tài khoản nhân sự?'}
                  description={
                    record.isActive === false
                      ? `Cho phép "${record.fullName}" đăng nhập và tham gia đánh giá trở lại?`
                      : `"${record.fullName}" sẽ không thể đăng nhập và không phát hành phiếu mới, nhưng dữ liệu cũ vẫn được giữ.`
                  }
                  onConfirm={() => handleToggleEmployeeActive(record)}
                  okText="Xác nhận"
                  cancelText="Hủy"
                >
                  <Button
                    type="text"
                    size="small"
                    icon={
                      record.isActive === false ? (
                        <Unlock className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Lock className="w-4 h-4 text-slate-500" />
                      )
                    }
                  />
                </Popconfirm>
              </Tooltip>
              <Tooltip title="Cấp lại mật khẩu (password123)">
                <Popconfirm
                  title="Cấp lại mật khẩu?"
                  description={`Đặt lại mật khẩu mặc định (password123) cho "${record.fullName}"?`}
                  onConfirm={() => handleResetPassword(record.id)}
                  okText="Cấp lại"
                  cancelText="Hủy"
                >
                  <Button type="text" size="small" icon={<KeyRound className="w-4 h-4 text-amber-500" />} />
                </Popconfirm>
              </Tooltip>
              <Tooltip title="Xóa nhân sự">
                <Popconfirm
                  title="Xóa nhân viên này?"
                  description={`Bạn có chắc muốn xóa "${record.fullName}" (${record.code})?`}
                  onConfirm={() => handleDeleteEmployee(record.id)}
                  okText="Xóa"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                >
                  <Button type="text" size="small" icon={<Trash2 className="w-4 h-4 text-rose-500" />} />
                </Popconfirm>
              </Tooltip>
            </>
          )}
        </Space>
      ),
    },
  ];

  // ==========================================
  // TABLE COLUMNS - CRITERIA (US-02)
  // ==========================================
  const criteriaColumns: ColumnsType<Criterion> = [
    {
      title: 'Nhóm cốt lõi',
      dataIndex: 'category',
      key: 'category',
      width: 175,
      align: 'center',
      render: (cat: string) => {
        if (cat === 'KPI') {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
              <Target className="w-3.5 h-3.5 text-blue-600" />
              Kết quả (KPI)
            </span>
          );
        }
        if (cat === 'NĂNG LỰC') {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-bold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
              <Award className="w-3.5 h-3.5 text-purple-600" />
              Năng lực chuyên môn
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            Thái độ kỷ luật
          </span>
        );
      },
    },
    {
      title: 'Tên tiêu chí đánh giá',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Criterion) => (
        <div>
          <div className="font-bold text-slate-800 text-[13.5px] hover:text-blue-600 cursor-pointer" onClick={() => handleOpenBehaviorDrawer(record)}>
            {name}
          </div>
          {record.description && (
            <div className="text-[12.5px] text-slate-600 mt-0.5 text-justify [text-align-last:left] leading-relaxed">{record.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Thư viện thang đo Rubric',
      key: 'rubric',
      width: 230,
      align: 'center',
      render: (_: unknown, record: Criterion) => (
        <Button
          size="small"
          icon={<Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
          className="rounded-lg text-[13px] font-medium border-amber-200 hover:border-amber-400 bg-amber-50/50 hover:bg-amber-100/50 text-amber-900"
          onClick={() => handleOpenBehaviorDrawer(record)}
        >
          Thang 5 mức độ
        </Button>
      ),
    },
    {
      title: 'Áp dụng',
      key: 'usage',
      width: 130,
      align: 'center',
      render: (_: unknown, record: Criterion) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          {record._count?.templateItems || 0} mẫu phiếu
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 120,
      align: 'center',
      render: (_: unknown, record: Criterion) => (
        <Space size="small">
          <Tooltip title="Chỉnh sửa tiêu chí">
            <Button
              type="text"
              size="small"
              icon={<Edit3 className="w-4 h-4 text-blue-600" />}
              onClick={() => handleOpenCriterionModal(record)}
            />
          </Tooltip>
          <Tooltip title="Xóa tiêu chí">
            <Popconfirm
              title="Xóa tiêu chí này?"
              description="Không thể xóa tiêu chí đang được sử dụng trong các mẫu phiếu đánh giá."
              onConfirm={() => handleDeleteCriterion(record.id)}
              okText="Xóa"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
            >
              <Button type="text" size="small" icon={<Trash2 className="w-4 h-4 text-rose-500" />} />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  const navAnchorRef = useRef<HTMLDivElement | null>(null);
  const employeeTabs = useMemo<RoleNavTabItem[]>(
    () => [
      { key: 'current', label: 'Hồ sơ & Đánh giá kỳ hiện tại', icon: FileSpreadsheet },
      { key: 'history', label: 'Lịch sử đánh giá & Khiếu nại', icon: HistoryIcon },
    ],
    []
  );
  const managerTabs = useMemo<RoleNavTabItem[]>(
    () => [
      { key: 'evaluations', label: 'Chấm điểm & Đãi ngộ đội ngũ', icon: ClipboardCheck },
      { key: 'goals', label: 'Phê duyệt KPI đầu kỳ', icon: Target },
      { key: 'subordinates', label: 'Nhân sự trực thuộc', icon: Users },
      {
        key: 'self_eval',
        label: myEvaluation?.form ? 'Tự đánh giá & Lịch sử cá nhân' : 'Lịch sử đánh giá cá nhân',
        icon: FileSpreadsheet,
      },
    ],
    [myEvaluation?.form]
  );
  const hrTabs = useMemo<RoleNavTabItem[]>(
    () => [
      { key: 'employees', label: 'Quản lý nhân sự', icon: Users, count: employees.length },
      { key: 'departments', label: 'Cơ cấu phòng ban', icon: Building2, count: departments.length },
      { key: 'positions', label: 'Chức danh công việc', icon: Briefcase, count: positions.length },
      { key: 'criteria', label: 'Kho tiêu chí Rubric', icon: Target, count: criteria.length },
      { key: 'templates', label: 'Mẫu phiếu đánh giá', icon: FileSpreadsheet, count: templates.length },
      { key: 'grading_scales', label: 'Thang điểm xếp loại', icon: Award, count: gradingScales.length },
      { key: 'periods', label: 'Kỳ đánh giá & Đợt chấm', icon: Calendar, count: periods.length },
      { key: 'progress_dashboard', label: 'Giám sát tiến độ nộp bài', icon: BarChart3, count: null },
      { key: 'council_review', label: 'Hội đồng chốt kết quả', icon: ShieldCheck, count: null },
      { key: 'audit_backup', label: 'Nhật ký kiểm toán & Sao lưu', icon: HistoryIcon, count: null },
      { key: 'org_chart', label: 'Sơ đồ phân cấp', icon: GitFork, count: null },
    ],
    [
      employees.length,
      departments.length,
      positions.length,
      criteria.length,
      templates.length,
      gradingScales.length,
      periods.length,
    ]
  );

  const floatingNavConfig = useMemo(() => {
    if (session?.role === 'HR') {
      return {
        tabs: hrTabs,
        activeKey: activeTab,
        onSelect: (key: string) => setActiveTab(key as typeof activeTab),
      };
    }
    if (session?.role === 'MANAGER') {
      return {
        tabs: managerTabs,
        activeKey: managerViewTab,
        onSelect: (key: string) => setManagerViewTab(key as typeof managerViewTab),
      };
    }
    if (session?.role === 'EMPLOYEE') {
      return {
        tabs: employeeTabs,
        activeKey: employeeViewTab,
        onSelect: (key: string) => setEmployeeViewTab(key as typeof employeeViewTab),
      };
    }
    return { tabs: [] as RoleNavTabItem[], activeKey: '', onSelect: () => {} };
  }, [session?.role, hrTabs, activeTab, managerTabs, managerViewTab, employeeTabs, employeeViewTab]);

  // ==========================================
  // RENDER: CINEMATIC SPLIT LOGIN SCREEN
  // ==========================================
  if (!session) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 via-indigo-50/40 to-blue-50/60 flex flex-col lg:flex-row relative overflow-hidden font-sans">
        <div className="absolute inset-0 bg-grid-pattern opacity-60 pointer-events-none" />
        <ConstellationBackground />

        <div className="absolute -top-36 -left-36 w-[650px] h-[650px] bg-gradient-to-br from-blue-400/20 via-indigo-300/15 to-transparent rounded-full blur-[130px] pointer-events-none" />
        <div className="absolute top-1/3 -right-36 w-[600px] h-[600px] bg-gradient-to-tl from-purple-300/20 via-pink-200/15 to-transparent rounded-full blur-[140px] pointer-events-none" />
        <div className="absolute -bottom-36 left-1/4 w-[600px] h-[600px] bg-gradient-to-tr from-cyan-300/15 via-blue-200/15 to-transparent rounded-full blur-[130px] pointer-events-none" />

        {/* Left Hero Showcase */}
        <div
          ref={heroShowcaseRef}
          className="flex-1 relative z-10 p-8 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200/80"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 ring-2 ring-white">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="font-extrabold text-slate-900 text-base tracking-tight">PMS ENTERPRISE</div>
              <div className="text-xs text-slate-500 font-medium">Hệ thống đánh giá & Xếp loại hiệu suất nhân sự</div>
            </div>
          </div>

          <div className="my-12 lg:my-0 max-w-xl">
            <div className="gsap-badge-group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 border border-blue-200/80 text-blue-700 text-xs font-semibold mb-6 shadow-xs backdrop-blur-md">
              <Award className="w-3.5 h-3.5 text-blue-600" /> Nền tảng đánh giá doanh nghiệp chuẩn 2026
            </div>

            <h1 className="gsap-hero-title text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight leading-tight">
              Định chuẩn hiệu suất, <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600">
                nâng tầm đội ngũ nhân sự
              </span>
            </h1>

            <p className="gsap-hero-sub text-slate-600 text-sm sm:text-base mt-4 leading-relaxed font-normal">
              Nền tảng quản trị mục tiêu, đánh giá và xếp loại hiệu suất nhân sự toàn diện. Tối ưu quy trình xét duyệt minh bạch, chuẩn hóa tiêu chí đánh giá và thúc đẩy năng lực phát triển đội ngũ doanh nghiệp.
            </p>

            <div className="grid grid-cols-2 gap-4 mt-8">
              <div className="gsap-float-card-1 p-5 rounded-3xl bg-white/85 border border-white/90 backdrop-blur-xl shadow-xl shadow-blue-500/8 hover:shadow-blue-500/15 transition-all">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <Users className="w-4 h-4 text-blue-600" /> Cơ cấu nhân sự
                  </div>
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
                </div>
                <div className="text-2xl font-black text-slate-900">120+ nhân viên</div>
                <div className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1.5">
                  <Check className="w-3.5 h-3.5" /> Đã đồng bộ 14 phòng ban
                </div>
              </div>

              <div className="gsap-float-card-2 p-5 rounded-3xl bg-white/85 border border-white/90 backdrop-blur-xl shadow-xl shadow-indigo-500/8 hover:shadow-indigo-500/15 transition-all">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" /> Xác thực & Phân quyền
                  </div>
                  <span className="w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
                </div>
                <div className="text-2xl font-black text-slate-900">3 nhóm vai trò</div>
                <div className="text-[11px] text-indigo-600 font-semibold flex items-center gap-1 mt-1.5">
                  <Fingerprint className="w-3.5 h-3.5" /> Bảo mật tài khoản doanh nghiệp
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-medium flex items-center justify-between pt-6 border-t border-slate-200/60">
            <span>© 2026 Enterprise Corp. PMS System</span>
            <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Sẵn sàng vận hành
            </span>
          </div>
        </div>

        {/* Right Authentication Card */}
        <div className="w-full lg:w-[480px] xl:w-[520px] relative z-10 flex items-center justify-center p-6 lg:p-12 bg-white/40 lg:bg-white/30 backdrop-blur-xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl shadow-indigo-500/10 p-7 sm:p-9 border border-slate-200/90 relative overflow-hidden backdrop-blur-2xl"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600" />

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-50 to-indigo-50 text-blue-600 mx-auto flex items-center justify-center font-bold text-xl mb-3 border border-blue-100 shadow-xs">
                <Lock className="w-6 h-6 text-blue-600" />
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Đăng nhập hệ thống</h2>
              <p className="text-xs text-slate-500 mt-1">
                Nhập thông tin tài khoản công ty để truy cập bảng điều khiển
              </p>
            </div>

            <Form form={loginForm} layout="vertical" onFinish={handleLogin} autoComplete="off">
              <Form.Item
                name="username"
                label={<span className="text-xs font-bold text-slate-700">Tên đăng nhập / Mã nhân viên</span>}
                rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập!' }]}
              >
                <Input
                  prefix={<Users className="w-4 h-4 text-slate-400 mr-1.5" />}
                  placeholder="VD: hr_council, mgr_it, emp_nv0001..."
                  className="h-11 rounded-xl text-sm"
                  autoComplete="username"
                />
              </Form.Item>

              <Form.Item
                name="password"
                label={<span className="text-xs font-bold text-slate-700">Mật khẩu</span>}
                rules={[{ required: true, message: 'Vui lòng nhập mật khẩu!' }]}
              >
                <Input.Password
                  prefix={<Lock className="w-4 h-4 text-slate-400 mr-1.5" />}
                  placeholder="Nhập mật khẩu..."
                  className="h-11 rounded-xl text-sm"
                  autoComplete="current-password"
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                block
                size="large"
                loading={loggingIn}
                className="h-11 rounded-xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 border-none shadow-lg shadow-blue-500/25 mt-2 transition-transform active:scale-[0.99]"
              >
                Đăng nhập <ArrowRight className="w-4 h-4 inline-block ml-1" />
              </Button>
            </Form>

            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Hệ thống bảo mật xác thực chuẩn hóa
              </span>
              <span>Phiên bản Enterprise</span>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: MAIN APPLICATION (ENTERPRISE UI)
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-800 relative selection:bg-blue-500 selection:text-white">
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[1440px] h-64 bg-gradient-to-b from-blue-100/40 via-indigo-50/20 to-transparent blur-2xl pointer-events-none" />

      {/* ================= HEADER ================= */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xl border-b border-slate-200/80 px-3 sm:px-4 xl:px-6 h-[68px] flex items-center justify-between gap-2 xl:gap-4 shadow-xs">
        <div className="flex items-center gap-3 xl:gap-5 min-w-0">
          <div className="flex items-center gap-2.5 xl:gap-3 shrink-0">
            <div className="relative flex items-center justify-center shrink-0">
              <div className="w-9 h-9 xl:w-10 xl:h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-indigo-500 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-indigo-500/25 ring-1 ring-white/40">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full shadow-xs" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 xl:gap-2">
                <span className="font-extrabold text-slate-900 text-[14px] xl:text-[15px] tracking-tight whitespace-nowrap">
                  PMS ENTERPRISE
                </span>
                <span className="text-[10.5px] xl:text-[11px] font-bold tracking-wider uppercase px-1.5 xl:px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 whitespace-nowrap shrink-0">
                  PRO EDITION
                </span>
              </div>
              <div className="hidden sm:block text-[11px] xl:text-xs text-slate-500 font-medium whitespace-nowrap">
                Hệ thống quản lý đánh giá xếp loại nhân viên
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center shrink-0">
            <Tooltip title={currentActivePeriod?.name || 'Kỳ đánh giá Quý 4 / 2026'}>
              <div
                onClick={() => {
                  if (session.role === 'HR') setActiveTab('periods');
                }}
                className={`flex items-center gap-2 xl:gap-2.5 px-2.5 xl:px-3.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-200/80 shadow-2xs whitespace-nowrap shrink-0 ${
                  session.role === 'HR' ? 'cursor-pointer hover:bg-indigo-50/50 hover:border-indigo-200 transition-colors' : ''
                }`}
              >
                <div className="flex items-center gap-1.5 xl:gap-2 text-[12.5px] xl:text-[13px] text-slate-600 font-medium whitespace-nowrap">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="hidden xl:inline whitespace-nowrap">Kỳ đánh giá:</span>
                  <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 shadow-2xs whitespace-nowrap tabular-nums">
                    {activePeriodShortName}
                  </span>
                </div>
                <div className="w-px h-3.5 bg-slate-200 shrink-0" />
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full ${
                        currentActivePeriod?.status === 'OPEN' ? 'bg-emerald-400' : 'bg-slate-400'
                      } opacity-75`}
                    ></span>
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        currentActivePeriod?.status === 'OPEN' ? 'bg-emerald-500' : 'bg-slate-500'
                      }`}
                    ></span>
                  </span>
                  <span
                    className={`text-[12.5px] xl:text-[13px] font-semibold whitespace-nowrap ${
                      currentActivePeriod?.status === 'OPEN' ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {currentActivePeriod?.status === 'OPEN' ? (
                      <>
                        Đang diễn ra<span className="hidden xl:inline"> (Active)</span>
                      </>
                    ) : (
                      'Đã kết thúc'
                    )}
                  </span>
                </div>
              </div>
            </Tooltip>
          </div>
        </div>

        {/* User Profile & Actions */}
        <div className="flex items-center gap-2 xl:gap-3 min-w-0 shrink-0">
          <div className="flex items-center gap-2.5 xl:gap-3 px-2.5 xl:px-3 py-1.5 rounded-xl bg-white/90 border border-slate-200/80 shadow-2xs min-w-0">
            <Avatar
              size={36}
              className={`font-bold text-xs shadow-xs ring-2 shrink-0 ${
                session.role === 'HR'
                  ? 'bg-gradient-to-tr from-indigo-600 to-purple-600 text-white ring-indigo-200'
                  : session.role === 'MANAGER'
                  ? 'bg-gradient-to-tr from-blue-600 to-cyan-600 text-white ring-blue-200'
                  : 'bg-gradient-to-tr from-emerald-600 to-teal-600 text-white ring-emerald-200'
              }`}
            >
              {session.fullName.charAt(0)}
            </Avatar>
            <div className="text-left min-w-0 max-w-[185px] lg:max-w-[215px] xl:max-w-[300px] 2xl:max-w-[380px]">
              <div className="text-[13px] font-bold text-slate-900 leading-tight truncate whitespace-nowrap">
                {session.fullName}
              </div>
              <div className="mt-0.5 flex items-center">
                {session.role === 'HR' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70 max-w-full whitespace-nowrap">
                    <ShieldCheck className="w-3 h-3 text-indigo-600 shrink-0" />
                    <span className="truncate">Hội đồng nhân sự & Đánh giá</span>
                  </span>
                )}
                {session.role === 'MANAGER' && (
                  <Tooltip title={session.department?.name ? `Trưởng bộ phận • ${session.department.name}` : 'Trưởng bộ phận'}>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/70 max-w-full whitespace-nowrap">
                      <Crown className="w-3 h-3 text-blue-600 shrink-0" />
                      <span className="truncate">
                        Trưởng bộ phận {session.department?.name ? `• ${session.department.name}` : ''}
                      </span>
                    </span>
                  </Tooltip>
                )}
                {session.role === 'EMPLOYEE' && (
                  <Tooltip title={session.department?.name ? `Nhân viên • ${session.department.name}` : 'Nhân viên'}>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 max-w-full whitespace-nowrap">
                      <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        Nhân viên {session.department?.name ? `• ${session.department.name}` : ''}
                      </span>
                    </span>
                  </Tooltip>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 pl-1.5 xl:pl-2 border-l border-slate-200 shrink-0">
            <Tooltip title="Đổi mật khẩu tài khoản">
              <Button
                type="text"
                className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:text-blue-600 hover:bg-blue-50/80 transition-colors"
                icon={<KeyRound className="w-4 h-4" />}
                onClick={() => setChangePasswordModalOpen(true)}
              />
            </Tooltip>

            <Popconfirm
              title="Xác nhận đăng xuất"
              description="Bạn có chắc chắn muốn đăng xuất khỏi phiên làm việc hiện tại?"
              okText="Đăng xuất"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
              onConfirm={handleLogout}
            >
              <Tooltip title="Đăng xuất">
                <Button
                  type="text"
                  className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors"
                  icon={<LogOut className="w-4 h-4" />}
                />
              </Tooltip>
            </Popconfirm>
          </div>
        </div>
      </header>

      <FloatingRoleNav
        tabs={floatingNavConfig.tabs}
        activeKey={floatingNavConfig.activeKey}
        onSelect={floatingNavConfig.onSelect}
        anchorRef={navAnchorRef}
      />

      {/* ================= MAIN CONTENT ================= */}
      <main className="p-3 sm:p-4 2xl:p-6 max-w-[1440px] mx-auto space-y-5 xl:space-y-6">
        <NotificationPanel
          notifications={notifications}
          unreadCount={unreadNotifCount}
          onMarkRead={handleMarkNotificationRead}
        />

        {/* ========================================================
            VIEW FOR EMPLOYEE ROLE (NHÂN VIÊN)
            ======================================================== */}
        {session.role === 'EMPLOYEE' && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {/* Sub-tab Switcher for Employee Workspace (Current vs History & Appeals) */}
            <div ref={navAnchorRef} className="flex flex-wrap items-center justify-between gap-3 scroll-mt-[84px]">
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-2xl w-fit">
                {employeeTabs.map((tab) => {
                  const active = employeeViewTab === tab.key;
                  const IconComp = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setEmployeeViewTab(tab.key as 'current' | 'history')}
                      className={`px-4 py-2 rounded-xl text-[13px] font-bold flex items-center gap-2 transition-all cursor-pointer ${
                        active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <IconComp className="w-4 h-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {myEvaluation?.form?.status === 'COMPLETED' && !myEvaluation.form.confirmedAt && (
                <Tag color="gold" className="m-0 font-bold rounded-full px-3 py-1 text-xs">
                  Đã có kết quả chính thức — Vui lòng kiểm tra đối chiếu & Xác nhận
                </Tag>
              )}
            </div>

            {employeeViewTab === 'history' ? (
              <EvaluationHistoryPanel
                refreshTrigger={historyRefreshTrigger}
                onFormChanged={async () => {
                  await refreshMyEvaluationOnly(true);
                  setHistoryRefreshTrigger((n) => n + 1);
                }}
              />
            ) : (
              <>
            <div className="glass-card p-6 rounded-2xl relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-xl border border-emerald-500/20">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 leading-tight">
                      Hồ sơ cá nhân & Định tuyến phê duyệt của tôi
                    </h2>
                    <p className="text-xs text-slate-500">
                      Căn cứ phân cấp để hệ thống tự động chuyển phiếu đăng ký KPI và chấm điểm cuối kỳ.
                    </p>
                  </div>
                </div>
                <Tag color="green" className="text-xs font-semibold px-3 py-1 rounded-full">
                  Vai trò: Nhân viên
                </Tag>
              </div>

              <Descriptions bordered column={2} size="small" className="bg-white/60 rounded-xl overflow-hidden">
                <Descriptions.Item label="Mã nhân viên">
                  <span className="tabular-nums font-bold text-blue-600">{session.code || '—'}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Họ và tên">
                  <span className="font-semibold text-slate-800">{session.fullName}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Email doanh nghiệp">
                  {session.email || '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Số điện thoại">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums">{session.phone || 'Chưa cập nhật'}</span>
                    <Button
                      type="link"
                      size="small"
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setPhoneInput(session.phone || '');
                        setPhoneModalOpen(true);
                      }}
                      className="p-0 h-auto text-xs font-semibold"
                    >
                      Cập nhật SĐT
                    </Button>
                  </div>
                </Descriptions.Item>
                <Descriptions.Item label="Phòng ban">
                  <span className="font-medium text-slate-700">{session.department?.name || 'Phòng ban trực thuộc'}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Chức danh">
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                    {session.position?.name || 'Chuyên viên'}
                  </span>
                </Descriptions.Item>
              </Descriptions>
            </div>

            {/* Widget: Tiến độ kỳ đánh giá của tôi (US-03.3) */}
            <div className="glass-card p-6 rounded-2xl border-blue-200/80 bg-gradient-to-br from-white to-blue-50/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/20">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      {myEvaluation?.form?.period?.name || 'Kỳ đánh giá định kỳ hiện tại'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Theo dõi thời hạn nộp tự đánh giá và tình trạng khóa/mở form của bạn.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {loading && !myEvaluation ? (
                    <Tag color="processing">Đang tải thông tin phiếu...</Tag>
                  ) : myEvaluation?.form ? (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        myEvaluation.form.status === 'MANAGER_REVIEWED' || myEvaluation.form.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : myEvaluation.form.status === 'SELF_SUBMITTED'
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {myEvaluation.form.status === 'COMPLETED'
                        ? '✅ Hội đồng đã chốt kết quả chính thức'
                        : myEvaluation.form.status === 'MANAGER_REVIEWED'
                        ? '✅ Trưởng phòng đã chấm điểm'
                        : myEvaluation.form.status === 'SELF_SUBMITTED'
                        ? '⏳ Đã tự chấm (đang chờ quản lý duyệt)'
                        : myEvaluation.form.status === 'DRAFT'
                        ? '📝 Đang soạn nháp'
                        : '⚠️ Chưa nộp tự đánh giá'}
                    </span>
                  ) : (
                    <Tag color="default">Chưa phát hành phiếu</Tag>
                  )}
                  <Button
                    size="small"
                    icon={<HistoryIcon className="w-3.5 h-3.5" />}
                    onClick={() => setEmployeeViewTab('history')}
                    className="rounded-xl text-xs font-semibold border-indigo-200 text-indigo-700 bg-indigo-50/70"
                  >
                    Tra cứu lịch sử
                  </Button>
                </div>
              </div>

              {myEvaluation?.form?.period && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                  <div className="p-3 bg-white/80 rounded-xl border border-slate-200">
                    <span className="text-slate-500 block mb-0.5">Mở kỳ đánh giá:</span>
                    <span className="tabular-nums font-semibold text-slate-800 text-[13px]">
                      {formatDateVN(myEvaluation.form.period.startDate)}
                    </span>
                  </div>

                  <div
                    className={`p-3 rounded-xl border ${
                      myEvaluation.isSelfReviewLocked
                        ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                        : 'bg-blue-50/80 border-blue-200 text-blue-900'
                    }`}
                  >
                    <span className="block mb-0.5 font-bold">
                      Hạn chót nhân viên tự đánh giá:
                    </span>
                    <span className="tabular-nums font-black text-sm">
                      {formatDateVN(myEvaluation.form.period.selfReviewDeadline)}
                    </span>
                    <div className="text-[11.5px] mt-1 font-medium">
                      {myEvaluation.isSelfReviewLocked
                        ? '🔒 Đã hết hạn hoặc form đã khóa'
                        : '🔓 Đang trong hạn nộp tự đánh giá'}
                    </div>
                  </div>

                  <div className="p-3 bg-white/80 rounded-xl border border-slate-200">
                    <span className="text-slate-500 block mb-0.5">Hạn chót trưởng phòng duyệt:</span>
                    <span className="tabular-nums font-semibold text-slate-800 text-[13px]">
                      {formatDateVN(myEvaluation.form.period.managerReviewDeadline)}
                    </span>
                  </div>
                </div>
              )}

              {/* Automatic Lock Warning Banner (US-03.3) */}
              {myEvaluation?.isSelfReviewLocked && (
                <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 flex items-center gap-3 text-xs text-rose-800">
                  <Lock className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <div>
                    <strong>Cơ chế khóa tự động:</strong> Chức năng chỉnh sửa bản tự đánh giá đã bị khóa theo mốc thời gian quy định hoặc do bạn đã nộp bài thành công.
                  </div>
                </div>
              )}
            </div>

            <EmployeeGoalPanel
              hasManager={Boolean(session.manager)}
              onGoalsChanged={() => refreshMyEvaluationOnly(false)}
            />

            {myEvaluation?.form && (
              <SelfEvaluationPanel
                key={`${myEvaluation.form.id}-${myEvaluation.form.status}-${myEvaluation.form.confirmedAt || ''}-${myEvaluation.form.feedbacks?.length || 0}`}
                form={myEvaluation.form}
                gradingScales={myEvaluation.gradingScales || gradingScales}
                isSelfReviewLocked={myEvaluation.isSelfReviewLocked}
                isPastSelfDeadline={myEvaluation.isPastSelfDeadline}
                onRefresh={async () => {
                  await refreshMyEvaluationOnly(true);
                  setHistoryRefreshTrigger((n) => n + 1);
                }}
                onFormUpdated={(updatedForm) => {
                  setMyEvaluation((prev) =>
                    prev
                      ? { ...prev, form: updatedForm }
                      : { form: updatedForm, gradingScales, message: '' }
                  );
                  setHistoryRefreshTrigger((n) => n + 1);
                }}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 xl:gap-5">
              <motion.div whileHover={{ y: -2 }} className="glass-card p-4 2xl:p-6 rounded-2xl border-amber-200/80 bg-gradient-to-br from-white to-amber-50/40">
                <div className="flex items-center gap-2 text-amber-700 font-bold text-sm mb-3">
                  <Crown className="w-4 h-4 text-amber-500" />
                  Người quản lý trực tiếp (managerId)
                </div>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  Trưởng bộ phận dưới đây là người có thẩm quyền phê duyệt bảng đăng ký mục tiêu KPI đầu kỳ và chấm điểm đối chiếu cuối kỳ cho bạn:
                </p>
                {session.manager ? (
                  <div className="p-3.5 xl:p-4 bg-white/80 rounded-xl border border-amber-200 flex flex-col gap-2 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <div className="font-bold text-slate-800 text-base leading-snug">
                        {session.manager.fullName}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0">
                        Cấp duyệt trực tiếp
                      </span>
                    </div>
                    <div className="text-[12.5px] text-slate-600 tabular-nums break-words">
                      Mã: <span className="font-semibold text-slate-800">{session.manager.code}</span>
                      {session.manager.email ? ` • ${session.manager.email}` : ''}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-white/80 rounded-xl border border-dashed border-amber-300 flex items-center justify-between shadow-xs gap-3">
                    <div>
                      <div className="font-bold text-amber-900 text-sm">
                        Chưa gán người quản lý trực tiếp
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Vui lòng liên hệ hội đồng nhân sự để cập nhật người quản lý trực tiếp.
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                      Chưa gán cấp trên
                    </span>
                  </div>
                )}
              </motion.div>

              <motion.div whileHover={{ y: -2 }} className="glass-card p-4 2xl:p-6 rounded-2xl border-indigo-200/80 bg-gradient-to-br from-white to-indigo-50/40">
                <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm mb-3">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Kho tiêu chí Rubric & Thang điểm
                </div>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  Tìm hiểu thang đo hành vi 5 mức độ và mẫu phiếu đánh giá áp dụng cho chức danh của bạn để chủ động nâng cao hiệu suất:
                </p>
                <Button
                  icon={<Search className="w-4 h-4" />}
                  type="primary"
                  className="rounded-xl bg-indigo-600 font-semibold"
                  onClick={handleOpenRubricLookup}
                >
                  Tra cứu tiêu chí Rubric chuẩn
                </Button>
              </motion.div>

              <motion.div whileHover={{ y: -2 }} className="glass-card p-4 2xl:p-6 rounded-2xl">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-sm mb-3">
                  <Lock className="w-4 h-4 text-blue-500" />
                  Bảo mật & Mật khẩu cá nhân
                </div>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  Tài khoản đăng nhập được bảo mật bằng mã định danh JWT. Bạn có thể tự đổi mật khẩu mới để đảm bảo an toàn cho hồ sơ đánh giá.
                </p>
                <Button
                  icon={<KeyRound className="w-4 h-4" />}
                  type="default"
                  className="rounded-xl border-slate-300"
                  onClick={() => setChangePasswordModalOpen(true)}
                >
                  Đổi mật khẩu tài khoản
                </Button>
              </motion.div>
            </div>
              </>
            )}
          </motion.div>
        )}

        {/* ========================================================
            VIEW FOR MANAGER ROLE (TRƯỞNG BỘ PHẬN)
            ======================================================== */}
        {session.role === 'MANAGER' && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="glass-card p-5 rounded-2xl flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-500 mb-1">Phòng ban phụ trách</div>
                  <div className="text-sm font-bold text-slate-800 leading-snug">
                    {session.department?.name || 'Phòng ban trực thuộc'}
                  </div>
                </div>
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6" />
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-1">Cấp dưới trực tiếp (managerId)</div>
                  <div className="text-2xl font-black text-slate-800 flex items-baseline gap-1 tabular-nums">
                    {managerSubordinates.length}
                    <span className="text-xs font-medium text-slate-500">nhân sự</span>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-1">Kho tiêu chí chuẩn</div>
                  <div className="text-2xl font-black text-purple-600 flex items-baseline gap-1 tabular-nums">
                    {criteria.length}
                    <span className="text-xs font-medium text-slate-500">tiêu chí</span>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Target className="w-6 h-6" />
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1">Tra cứu Rubric & Thang điểm</div>
                  <Button
                    size="small"
                    type="primary"
                    icon={<Search className="w-3.5 h-3.5" />}
                    onClick={handleOpenRubricLookup}
                    className="rounded-lg bg-indigo-600 mt-1 text-xs"
                  >
                    Xem thư viện
                  </Button>
                </div>
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Award className="w-6 h-6" />
                </div>
              </div>
            </div>

            <div ref={navAnchorRef} className="flex flex-wrap items-center justify-between gap-3 scroll-mt-[84px]">
              <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-2xl w-fit">
                {managerTabs.map((tab) => {
                  const active = managerViewTab === tab.key;
                  const IconComp = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      onClick={() => setManagerViewTab(tab.key as typeof managerViewTab)}
                      className={`px-4 py-2 rounded-xl text-[13px] font-bold flex items-center gap-2 transition-all ${
                        active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <IconComp className="w-4 h-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <Button
                size="small"
                icon={<Edit3 className="w-3.5 h-3.5" />}
                onClick={() => {
                  setPhoneInput(session.phone || '');
                  setPhoneModalOpen(true);
                }}
                className="rounded-xl text-xs font-medium"
              >
                Cập nhật SĐT cá nhân
              </Button>
            </div>

            {managerViewTab === 'evaluations' && (
              <ManagerEvaluationWorkspace
                periods={periods}
                selectedPeriodId={selectedPeriodId}
                onSelectPeriod={(pid) => setSelectedPeriodId(pid)}
                onRemindEmployee={(pid, empId) => handleRemind(pid, undefined, empId)}
              />
            )}

            {managerViewTab === 'goals' && (
              <ManagerGoalReviewWorkspace
                periods={periods}
                selectedPeriodId={selectedPeriodId}
                onSelectPeriod={(pid) => setSelectedPeriodId(pid)}
                onRemindEmployee={(pid, empId) => handleRemind(pid, undefined, empId)}
              />
            )}

            {managerViewTab === 'self_eval' && (
              <div className="space-y-6">
                {myEvaluation?.form && (
                  <>
                    <EmployeeGoalPanel
                      hasManager={Boolean(session.manager)}
                      onGoalsChanged={() => refreshMyEvaluationOnly(false)}
                    />
                    <SelfEvaluationPanel
                      key={`${myEvaluation.form.id}-${myEvaluation.form.status}-${myEvaluation.form.confirmedAt || ''}-${myEvaluation.form.feedbacks?.length || 0}`}
                      form={myEvaluation.form}
                      gradingScales={myEvaluation.gradingScales || gradingScales}
                      isSelfReviewLocked={myEvaluation.isSelfReviewLocked}
                      isPastSelfDeadline={myEvaluation.isPastSelfDeadline}
                      onRefresh={async () => {
                        await refreshMyEvaluationOnly(true);
                        setHistoryRefreshTrigger((n) => n + 1);
                      }}
                      onFormUpdated={(updatedForm) => {
                        setMyEvaluation((prev) =>
                          prev
                            ? { ...prev, form: updatedForm }
                            : { form: updatedForm, gradingScales, message: '' }
                        );
                        setHistoryRefreshTrigger((n) => n + 1);
                      }}
                    />
                  </>
                )}
                <EvaluationHistoryPanel
                  refreshTrigger={historyRefreshTrigger}
                  onFormChanged={async () => {
                    await refreshMyEvaluationOnly(true);
                    setHistoryRefreshTrigger((n) => n + 1);
                  }}
                />
              </div>
            )}

            {managerViewTab === 'subordinates' && (
              <div className="glass-card p-4 2xl:p-6 rounded-2xl">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                      <Users className="w-5 h-5 text-blue-600" />
                      Danh sách nhân viên thuộc thẩm quyền phê duyệt ({managerSubordinates.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Những nhân sự này được phân quyền trực thuộc sự quản lý của bạn.
                    </p>
                  </div>
                </div>

                <Table
                  bordered
                  dataSource={managerSubordinates.map((sub) => ({ ...sub, key: sub.id }))}
                  columns={[
                    {
                      title: 'Mã NV',
                      dataIndex: 'code',
                      key: 'code',
                      width: 105,
                      align: 'center',
                      render: (code: string) => (
                        <span className="tabular-nums font-bold text-[13px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {code}
                        </span>
                      ),
                    },
                    {
                      title: 'Họ và tên',
                      dataIndex: 'fullName',
                      key: 'fullName',
                      render: (name: string, record: Employee) => (
                        <div>
                          <div className="font-semibold text-slate-800 text-[13.5px]">{name}</div>
                          <div className="text-[12.5px] text-slate-600">{record.email}</div>
                        </div>
                      ),
                    },
                    {
                      title: 'Chức danh',
                      dataIndex: ['position', 'name'],
                      key: 'position',
                      align: 'center',
                      render: (pos: string) => <Tag color="cyan" className="text-[13px] font-medium px-2.5 py-0.5">{pos}</Tag>,
                    },
                    {
                      title: 'Số điện thoại',
                      dataIndex: 'phone',
                      key: 'phone',
                      align: 'center',
                      render: (phone: string) => <span className="text-[13.5px] text-slate-700 font-medium tabular-nums">{phone || '—'}</span>,
                    },
                    {
                      title: 'Thao tác',
                      key: 'action',
                      align: 'center',
                      render: (_: unknown, record: Employee) => (
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            size="small"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            className="rounded-lg"
                            onClick={() => {
                              setViewEmployee(record);
                              setDetailDrawerOpen(true);
                            }}
                          >
                            Hồ sơ
                          </Button>
                          {selectedPeriodId && (
                            <Tooltip title="Đôn đốc hoàn thành tự đánh giá">
                              <Button
                                size="small"
                                type="text"
                                icon={<Bell className="w-3.5 h-3.5 text-amber-600" />}
                                onClick={() => handleRemind(selectedPeriodId, undefined, record.id)}
                                className="hover:bg-amber-50 rounded-lg"
                              />
                            </Tooltip>
                          )}
                        </div>
                      ),
                    },
                  ]}
                  pagination={{ pageSize: 8 }}
                />
              </div>
            )}
          </motion.div>
        )}

        {/* ========================================================
            VIEW FOR HR COUNCIL (HỘI ĐỒNG NHÂN SỰ TOÀN QUYỀN)
            ======================================================== */}
        {session.role === 'HR' && (
          <div className="space-y-6">
            {/* KPI Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                className="glass-card p-5 rounded-2xl relative overflow-hidden group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Tổng nhân sự
                    </div>
                    <div className="text-3xl font-black text-slate-900 mt-1 tabular-nums">
                      {stats.total}
                    </div>
                    <div className="text-xs text-emerald-600 font-medium flex items-center gap-1 mt-1">
                      <TrendingUp className="w-3.5 h-3.5" /> 100% tài khoản hoạt động
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold border border-blue-500/20 group-hover:scale-110 transition-transform">
                    <Users className="w-6 h-6" />
                  </div>
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                className="glass-card p-5 rounded-2xl relative overflow-hidden group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Kho tiêu chí Rubric
                    </div>
                    <div className="text-3xl font-black text-slate-900 mt-1 tabular-nums">
                      {criteriaStats.total}
                    </div>
                    <div className="text-xs text-indigo-600 font-medium mt-1">
                      3 nhóm cốt lõi chuẩn
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center font-bold border border-indigo-500/20 group-hover:scale-110 transition-transform">
                    <Target className="w-6 h-6" />
                  </div>
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                className="glass-card p-5 rounded-2xl relative overflow-hidden group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Mẫu phiếu đánh giá
                    </div>
                    <div className="text-3xl font-black text-slate-900 mt-1 tabular-nums">
                      {templates.length}
                    </div>
                    <div className="text-xs text-amber-600 font-medium mt-1">
                      100% trọng số chuẩn hóa
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold border border-amber-500/20 group-hover:scale-110 transition-transform">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                className="glass-card p-5 rounded-2xl relative overflow-hidden group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Tỷ lệ gán managerId
                    </div>
                    <div className="text-3xl font-black text-emerald-600 mt-1 tabular-nums">
                      {stats.routingRate}%
                    </div>
                    <div className="text-xs text-slate-500 font-medium mt-1">
                      Định tuyến duyệt KPI
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold border border-emerald-500/20 group-hover:scale-110 transition-transform">
                    <GitFork className="w-6 h-6" />
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Modern Animated Navigation Tabs */}
            <div ref={navAnchorRef} className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-2xl w-fit scroll-mt-[84px]">
              {hrTabs.map((tab) => {
                const active = activeTab === tab.key;
                const IconComponent = tab.icon;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as typeof activeTab)}
                    className={`relative px-4 py-2 rounded-xl text-[13px] font-bold flex items-center gap-2 transition-all duration-200 ${
                      active ? 'text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="activeSubTabIndicator"
                        className="absolute inset-0 bg-white rounded-xl"
                        transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <IconComponent className="w-4 h-4" />
                      {tab.label}
                      {tab.count !== null && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            active ? 'bg-blue-100 text-blue-700' : 'bg-slate-300 text-slate-600'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* TAB CONTENTS */}
            <AnimatePresence mode="wait">
              {/* TAB 1: EMPLOYEES */}
              {activeTab === 'employees' && (
                <motion.div
                  key="employees"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="glass-card p-4 2xl:p-6 rounded-2xl space-y-4"
                >
                  <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 bg-white/70 p-3 xl:p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="w-full sm:w-[220px] md:flex-1 xl:w-auto xl:flex-1 xl:min-w-[150px]">
                      <Input
                        size="middle"
                        placeholder="Tìm mã NV, tên, email"
                        prefix={<Search className="w-4 h-4 text-slate-500 mr-1" />}
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        allowClear
                        className="rounded-lg w-full"
                      />
                    </div>

                    <Select
                      size="middle"
                      value={selectedDept}
                      onChange={setSelectedDept}
                      className="shrink-0 w-full sm:w-[156px] 2xl:w-[178px]"
                      options={[
                        { value: 'all', label: 'Tất cả phòng ban' },
                        ...departments.map((d) => ({
                          value: String(d.id),
                          label: `${d.name} (${d.code})`,
                        })),
                      ]}
                    />

                    <Select
                      size="middle"
                      value={selectedPos}
                      onChange={setSelectedPos}
                      className="shrink-0 w-full sm:w-[158px] 2xl:w-[180px]"
                      options={[
                        { value: 'all', label: 'Tất cả chức danh' },
                        ...positions.map((p) => ({
                          value: String(p.id),
                          label: p.name,
                        })),
                      ]}
                    />

                    <Select
                      size="middle"
                      value={employeeStatusFilter}
                      onChange={setEmployeeStatusFilter}
                      className="shrink-0 w-full sm:w-[142px] 2xl:w-[156px]"
                      options={[
                        { value: 'all', label: 'Mọi trạng thái' },
                        { value: 'active', label: 'Đang hoạt động' },
                        { value: 'inactive', label: 'Ngừng hoạt động' },
                      ]}
                    />

                    <Button
                      size="middle"
                      icon={<RotateCcw className="w-4 h-4" />}
                      onClick={fetchData}
                      loading={loading}
                      className="rounded-lg shrink-0"
                    >
                      Làm mới
                    </Button>

                    <Button
                      size="middle"
                      icon={<UploadCloud className="w-4 h-4 text-indigo-600" />}
                      onClick={() => {
                        setImportResult(null);
                        setFileList([]);
                        setImportModalOpen(true);
                      }}
                      className="rounded-lg font-medium shrink-0"
                    >
                      Import Excel
                    </Button>

                    <Button
                      size="middle"
                      type="primary"
                      icon={<UserPlus className="w-4 h-4" />}
                      onClick={() => handleOpenEmployeeModal()}
                      className="rounded-lg font-semibold bg-blue-600 shadow-sm shadow-blue-500/20 shrink-0"
                    >
                      Thêm nhân viên
                    </Button>
                  </div>

                  <Table
                    bordered
                    columns={employeeColumns}
                    dataSource={filteredEmployees.map((emp) => ({ ...emp, key: emp.id }))}
                    loading={loading}
                    scroll={{ x: 1120 }}
                    pagination={{
                      pageSize: 10,
                      showTotal: (total) => `Tổng số ${total} nhân sự`,
                      showSizeChanger: true,
                    }}
                    size="middle"
                  />
                </motion.div>
              )}

              {/* TAB 2: DEPARTMENTS */}
              {activeTab === 'departments' && (
                <motion.div
                  key="departments"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="glass-card p-4 2xl:p-6 rounded-2xl space-y-4"
                >
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">Danh mục 14 phòng ban doanh nghiệp</h3>
                      <p className="text-xs text-slate-500">
                        Cơ cấu tổ chức định nghĩa các đơn vị và trưởng đơn vị phụ trách trực tiếp.
                      </p>
                    </div>
                    <Button
                      type="primary"
                      icon={<Building2 className="w-4 h-4" />}
                      onClick={() => handleOpenDeptModal()}
                      className="rounded-xl bg-blue-600 h-10 font-semibold"
                    >
                      Thêm phòng ban mới
                    </Button>
                  </div>

                  <Table
                    bordered
                    dataSource={departments.map((d) => ({ ...d, key: d.id }))}
                    columns={[
                      {
                        title: 'Mã PB',
                        dataIndex: 'code',
                        key: 'code',
                        width: 120,
                        align: 'center',
                        render: (code: string) => (
                          <span className="tabular-nums font-bold text-[13px] text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                            {code}
                          </span>
                        ),
                      },
                      {
                        title: 'Tên phòng ban',
                        dataIndex: 'name',
                        key: 'name',
                        align: 'center',
                        render: (name: string) => <span className="font-semibold text-slate-800 text-[13.5px]">{name}</span>,
                      },
                      {
                        title: 'Trưởng bộ phận phụ trách',
                        dataIndex: 'head',
                        key: 'head',
                        align: 'center',
                        render: (head: Department['head']) => {
                          if (!head) {
                            return <Tag color="default">Chưa bổ nhiệm</Tag>;
                          }
                          return (
                            <div className="inline-flex items-center justify-center gap-2">
                              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                              <span className="font-medium text-slate-800 text-[13.5px] whitespace-nowrap">{head.fullName}</span>
                            </div>
                          );
                        },
                      },
                      {
                        title: 'Nhân sự trực thuộc',
                        dataIndex: 'employeeCount',
                        key: 'employeeCount',
                        align: 'center',
                        render: (count: number) => (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {count} nhân sự
                          </span>
                        ),
                      },
                      {
                        title: 'Thao tác',
                        key: 'action',
                        width: 120,
                        align: 'center',
                        render: (_: unknown, record: Department) => (
                          <Space>
                            <Button
                              type="text"
                              size="small"
                              icon={<Edit3 className="w-4 h-4 text-blue-600" />}
                              onClick={() => handleOpenDeptModal(record)}
                            />
                            <Popconfirm
                              title="Xóa phòng ban này?"
                              description="Chỉ được xóa phòng ban khi không còn nhân sự trực thuộc."
                              onConfirm={() => handleDeleteDept(record.id)}
                              okText="Xóa"
                              cancelText="Hủy"
                              okButtonProps={{ danger: true }}
                            >
                              <Button
                                type="text"
                                size="small"
                                icon={<Trash2 className="w-4 h-4 text-rose-500" />}
                              />
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                    pagination={{ pageSize: 8 }}
                  />
                </motion.div>
              )}

              {/* TAB 3: POSITIONS */}
              {activeTab === 'positions' && (
                <motion.div
                  key="positions"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="glass-card p-6 rounded-2xl space-y-4"
                >
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">Danh mục chức danh / vị trí công việc</h3>
                      <p className="text-xs text-slate-500">
                        Hệ thống chức danh chuẩn làm cơ sở phân loại và xây dựng mẫu phiếu đánh giá tương ứng.
                      </p>
                    </div>
                    <Button
                      type="primary"
                      icon={<Briefcase className="w-4 h-4" />}
                      onClick={() => handleOpenPosModal()}
                      className="rounded-xl bg-blue-600 h-10 font-semibold"
                    >
                      Thêm chức danh mới
                    </Button>
                  </div>

                  <Table
                    bordered
                    dataSource={positions.map((p) => ({ ...p, key: p.id }))}
                    columns={[
                      {
                        title: 'Mã chức danh',
                        dataIndex: 'code',
                        key: 'code',
                        width: 150,
                        align: 'center',
                        render: (code: string) => (
                          <span className="tabular-nums font-bold text-[13px] text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                            {code}
                          </span>
                        ),
                      },
                      {
                        title: 'Tên chức danh / vị trí',
                        dataIndex: 'name',
                        key: 'name',
                        align: 'center',
                        render: (name: string) => <span className="font-semibold text-slate-800 text-[13.5px]">{name}</span>,
                      },
                      {
                        title: 'Số nhân sự đảm nhiệm',
                        dataIndex: 'employeeCount',
                        key: 'employeeCount',
                        align: 'center',
                        render: (count: number) => (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {count} nhân sự
                          </span>
                        ),
                      },
                      {
                        title: 'Thao tác',
                        key: 'action',
                        width: 120,
                        align: 'center',
                        render: (_: unknown, record: Position) => (
                          <Space>
                            <Button
                              type="text"
                              size="small"
                              icon={<Edit3 className="w-4 h-4 text-blue-600" />}
                              onClick={() => handleOpenPosModal(record)}
                            />
                            <Popconfirm
                              title="Xóa chức danh này?"
                              description="Không thể xóa chức danh đang được áp dụng cho nhân sự."
                              onConfirm={() => handleDeletePos(record.id)}
                              okText="Xóa"
                              cancelText="Hủy"
                              okButtonProps={{ danger: true }}
                            >
                              <Button
                                type="text"
                                size="small"
                                icon={<Trash2 className="w-4 h-4 text-rose-500" />}
                              />
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                    pagination={{ pageSize: 8 }}
                  />
                </motion.div>
              )}

              {/* TAB 4: CRITERIA RUBRIC (US-02.1) */}
              {activeTab === 'criteria' && (
                <motion.div
                  key="criteria"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* Category Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div
                      onClick={() => setSelectedCriterionCategory('KPI')}
                      className={`glass-card p-4 rounded-2xl cursor-pointer border transition-all ${
                        selectedCriterionCategory === 'KPI'
                          ? 'border-blue-500 bg-blue-50/50 shadow-sm'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                            Kết quả công việc (KPI)
                          </span>
                          <div className="text-2xl font-black text-slate-900 mt-1">
                            {criteriaStats.kpiCount} tiêu chí
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Đo lường sản lượng, chất lượng, tiến độ
                          </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                          <Target className="w-5 h-5" />
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={() => setSelectedCriterionCategory('NĂNG LỰC')}
                      className={`glass-card p-4 rounded-2xl cursor-pointer border transition-all ${
                        selectedCriterionCategory === 'NĂNG LỰC'
                          ? 'border-purple-500 bg-purple-50/50 shadow-sm'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">
                            Năng lực chuyên môn
                          </span>
                          <div className="text-2xl font-black text-slate-900 mt-1">
                            {criteriaStats.compCount} tiêu chí
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Kiến thức nghiệp vụ, giải quyết vấn đề
                          </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center font-bold">
                          <Award className="w-5 h-5" />
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={() => setSelectedCriterionCategory('THÁI ĐỘ')}
                      className={`glass-card p-4 rounded-2xl cursor-pointer border transition-all ${
                        selectedCriterionCategory === 'THÁI ĐỘ'
                          ? 'border-amber-500 bg-amber-50/50 shadow-sm'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">
                            Thái độ kỷ luật
                          </span>
                          <div className="text-2xl font-black text-slate-900 mt-1">
                            {criteriaStats.attCount} tiêu chí
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Văn hóa doanh nghiệp, tuân thủ kỷ cương
                          </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                          <Sparkles className="w-5 h-5" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Filter & Action Toolbar */}
                  <div className="glass-card p-6 rounded-2xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white/70 p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-72">
                          <Input
                            placeholder="Tìm theo tên tiêu chí hoặc mô tả..."
                            prefix={<Search className="w-4 h-4 text-slate-400 mr-1" />}
                            value={criterionSearchText}
                            onChange={(e) => setCriterionSearchText(e.target.value)}
                            allowClear
                            className="h-10 rounded-xl"
                          />
                        </div>

                        <Select
                          value={selectedCriterionCategory}
                          onChange={setSelectedCriterionCategory}
                          className="w-56 h-10"
                          options={[
                            { value: 'ALL', label: 'Tất cả 3 nhóm tiêu chí' },
                            { value: 'KPI', label: 'Kết quả công việc (KPI)' },
                            { value: 'NĂNG LỰC', label: 'Năng lực chuyên môn' },
                            { value: 'THÁI ĐỘ', label: 'Thái độ kỷ luật' },
                          ]}
                        />

                        <Button
                          icon={<RotateCcw className="w-4 h-4" />}
                          onClick={fetchData}
                          loading={loading}
                          className="h-10 rounded-xl"
                        >
                          Làm mới
                        </Button>
                      </div>

                      <Button
                        type="primary"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => handleOpenCriterionModal()}
                        className="h-10 rounded-xl font-semibold bg-blue-600 shadow-md shadow-blue-500/20 shrink-0"
                      >
                        Tạo tiêu chí mới
                      </Button>
                    </div>

                    <Table
                      bordered
                      columns={criteriaColumns}
                      dataSource={filteredCriteria.map((c) => ({ ...c, key: c.id }))}
                      loading={loading}
                      pagination={{
                        pageSize: 8,
                        showTotal: (total) => `Tổng số ${total} tiêu chí chuẩn`,
                      }}
                      size="middle"
                    />
                  </div>
                </motion.div>
              )}

              {/* TAB 5: APPRAISAL TEMPLATES (US-02.2) */}
              {activeTab === 'templates' && (
                <motion.div
                  key="templates"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white/70 p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                    <div>
                      <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                        Danh sách mẫu phiếu đánh giá theo vị trí chức danh
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ràng buộc bắt buộc: Tổng tỷ lệ trọng số của các tiêu chí trong mỗi mẫu phiếu phải bằng đúng 100%.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <Select
                        value={selectedTemplatePosition}
                        onChange={setSelectedTemplatePosition}
                        className="w-56 h-10"
                        options={[
                          { value: 'all', label: 'Tất cả vị trí chức danh' },
                          ...positions.map((p) => ({
                            value: String(p.id),
                            label: `${p.name} (${p.code})`,
                          })),
                        ]}
                      />

                      <Button
                        type="primary"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => handleOpenTemplateModal()}
                        className="h-10 rounded-xl font-semibold bg-indigo-600 shadow-md shadow-indigo-500/20"
                      >
                        Thiết lập mẫu phiếu mới
                      </Button>
                    </div>
                  </div>

                  {/* Templates Grid Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredTemplates.map((tmpl) => (
                      <motion.div
                        key={tmpl.id}
                        whileHover={{ y: -2 }}
                        className="glass-card p-5 rounded-2xl border border-slate-200/90 relative overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {tmpl.position.name} ({tmpl.position.code})
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Tổng trọng số: {tmpl.totalWeight}%
                            </span>
                          </div>

                          <h4 className="text-base font-bold text-slate-800 leading-snug">{tmpl.name}</h4>
                          <p className="text-[12.5px] text-slate-600 mt-1 line-clamp-2">
                            {tmpl.description || 'Mẫu phiếu chuẩn phân bổ trọng số đồng bộ cho vị trí.'}
                          </p>

                          {/* Items Breakdown */}
                          <div className="mt-4 pt-3 border-t border-slate-100">
                            <div className="text-xs font-semibold text-slate-600 mb-2 flex items-center justify-between">
                              <span>Danh mục tiêu chí ({tmpl.items.length}):</span>
                              <span className="text-[11.5px] text-slate-500">Trọng số</span>
                            </div>
                            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                              {tmpl.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100/60 transition-colors"
                                >
                                  <div className="flex items-center gap-2 flex-1 mr-2">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        item.criterion.category === 'KPI'
                                          ? 'bg-blue-500'
                                          : item.criterion.category === 'NĂNG LỰC'
                                          ? 'bg-purple-500'
                                          : 'bg-amber-500'
                                      }`}
                                    />
                                    <span className="font-medium text-slate-700 truncate">
                                      {item.criterion.name}
                                    </span>
                                  </div>
                                  <span className="tabular-nums font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                                    {item.weight}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <Button
                            icon={<Eye className="w-4 h-4 text-indigo-600" />}
                            className="rounded-xl font-medium text-xs border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/50"
                            onClick={() => handlePreviewTemplate(tmpl)}
                          >
                            Xem trước mẫu phiếu (Preview)
                          </Button>

                          <Space size="small">
                            <Tooltip title="Nhân bản mẫu phiếu sang chức danh mới">
                              <Button
                                icon={<Copy className="w-3.5 h-3.5 text-indigo-600" />}
                                size="small"
                                className="rounded-lg"
                                onClick={() => handleOpenCloneModal(tmpl)}
                              >
                                Nhân bản
                              </Button>
                            </Tooltip>
                            <Button
                              icon={<Edit3 className="w-3.5 h-3.5 text-blue-600" />}
                              size="small"
                              className="rounded-lg"
                              onClick={() => handleOpenTemplateModal(tmpl)}
                            >
                              Sửa
                            </Button>
                            <Popconfirm
                              title="Xóa mẫu phiếu đánh giá này?"
                              description="Bạn có chắc chắn muốn xóa mẫu phiếu này?"
                              onConfirm={() => handleDeleteTemplate(tmpl.id)}
                              okText="Xóa"
                              cancelText="Hủy"
                              okButtonProps={{ danger: true }}
                            >
                              <Button
                                icon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                                size="small"
                                className="rounded-lg"
                              />
                            </Popconfirm>
                          </Space>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* TAB 6: GRADING SCALES (US-02.3) */}
              {activeTab === 'grading_scales' && (
                <motion.div
                  key="grading_scales"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="flex justify-between items-center bg-white/70 p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                    <div>
                      <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <Award className="w-5 h-5 text-amber-500" />
                        Bảng quy đổi điểm số tổng kết ra thứ hạng xếp loại (GradingScales)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Quy chuẩn 4 bậc xếp loại: hạng A (90-100), hạng B (75-89), hạng C (50-74), hạng D (&lt;50).
                      </p>
                    </div>
                  </div>

                  {/* Visual 4 Rank Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {gradingScales.map((scale) => {
                      const isA = scale.grade === 'A';
                      const isB = scale.grade === 'B';
                      const isC = scale.grade === 'C';

                      return (
                        <motion.div
                          key={scale.id}
                          whileHover={{ y: -3 }}
                          className={`glass-card p-5 rounded-2xl border relative overflow-hidden flex flex-col justify-between ${
                            isA
                              ? 'border-emerald-300 bg-gradient-to-br from-white to-emerald-50/50'
                              : isB
                              ? 'border-blue-300 bg-gradient-to-br from-white to-blue-50/50'
                              : isC
                              ? 'border-amber-300 bg-gradient-to-br from-white to-amber-50/50'
                              : 'border-rose-300 bg-gradient-to-br from-white to-rose-50/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-3">
                              <span
                                className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg text-white shadow-sm ${
                                  isA
                                    ? 'bg-gradient-to-tr from-emerald-600 to-teal-500'
                                    : isB
                                    ? 'bg-gradient-to-tr from-blue-600 to-indigo-500'
                                    : isC
                                    ? 'bg-gradient-to-tr from-amber-500 to-orange-400'
                                    : 'bg-gradient-to-tr from-rose-500 to-red-400'
                                }`}
                              >
                                {scale.grade}
                              </span>

                              <span
                                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                  isA
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isB
                                    ? 'bg-blue-100 text-blue-800'
                                    : isC
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {isA ? 'Xuất sắc' : isB ? 'Tốt' : isC ? 'Hoàn thành' : 'Chưa hoàn thành'}
                              </span>
                            </div>

                            <div className="text-2xl font-black text-slate-900 tracking-tight">
                              {scale.minScore} → {scale.maxScore} <span className="text-xs font-normal text-slate-500">điểm</span>
                            </div>

                            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                              {scale.description || 'Tiêu chuẩn xếp loại đánh giá theo quy chế nội bộ.'}
                            </p>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100/80 flex justify-end">
                            <Button
                              size="small"
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                              className="rounded-lg text-xs"
                              onClick={() => handleOpenScaleModal(scale)}
                            >
                              Chỉnh sửa thang điểm
                            </Button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Summary Table */}
                  <div className="glass-card p-6 rounded-2xl">
                    <Table
                      bordered
                      dataSource={gradingScales.map((s) => ({ ...s, key: s.id }))}
                      pagination={false}
                      columns={[
                        {
                          title: 'Thứ hạng',
                          dataIndex: 'grade',
                          key: 'grade',
                          width: 110,
                          align: 'center',
                          render: (grade: string) => (
                            <span className="font-bold text-[15px] tabular-nums text-slate-900">
                              Hạng {grade}
                            </span>
                          ),
                        },
                        {
                          title: 'Danh hiệu xếp loại',
                          key: 'title',
                          align: 'center',
                          render: (_: unknown, record: GradingScale) => {
                            if (record.grade === 'A') return <Tag color="green" className="text-[13px] font-semibold px-2.5 py-0.5">Xuất sắc</Tag>;
                            if (record.grade === 'B') return <Tag color="blue" className="text-[13px] font-semibold px-2.5 py-0.5">Tốt</Tag>;
                            if (record.grade === 'C') return <Tag color="orange" className="text-[13px] font-semibold px-2.5 py-0.5">Hoàn thành</Tag>;
                            return <Tag color="red" className="text-[13px] font-semibold px-2.5 py-0.5">Chưa hoàn thành</Tag>;
                          },
                        },
                        {
                          title: 'Khoảng điểm tối thiểu (Min)',
                          dataIndex: 'minScore',
                          key: 'minScore',
                          align: 'center',
                          render: (min: number) => <span className="font-bold text-slate-800 text-[13.5px]">{min} điểm</span>,
                        },
                        {
                          title: 'Khoảng điểm tối đa (Max)',
                          dataIndex: 'maxScore',
                          key: 'maxScore',
                          align: 'center',
                          render: (max: number) => <span className="font-bold text-slate-800 text-[13.5px]">{max} điểm</span>,
                        },
                        {
                          title: 'Mô tả tiêu chuẩn xếp loại',
                          dataIndex: 'description',
                          key: 'description',
                          render: (desc: string) => (
                            <span className="text-[13px] text-slate-600 block text-justify [text-align-last:left] leading-relaxed">
                              {desc}
                            </span>
                          ),
                        },
                        {
                          title: 'Thao tác',
                          key: 'action',
                          width: 100,
                          align: 'center',
                          render: (_: unknown, record: GradingScale) => (
                            <Button
                              type="text"
                              size="small"
                              icon={<Edit3 className="w-4 h-4 text-blue-600" />}
                              onClick={() => handleOpenScaleModal(record)}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                </motion.div>
              )}

              {/* TAB: PERIODS (US-03.1 & US-03.2) */}
              {activeTab === 'periods' && (
                <motion.div
                  key="periods"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="glass-card p-6 rounded-2xl space-y-4"
                >
                  {/* Header & Filter Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white/70 p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="flex flex-wrap items-center gap-3 flex-1">
                      <div className="relative">
                        <Input
                          placeholder="Tìm theo tên kỳ đánh giá..."
                          prefix={<Search className="w-4 h-4 text-slate-400 mr-1" />}
                          value={periodSearchText}
                          onChange={(e) => setPeriodSearchText(e.target.value)}
                          allowClear
                          className="w-64 h-10 rounded-xl text-xs"
                        />
                      </div>
                      <Select
                        value={periodStatusFilter}
                        onChange={setPeriodStatusFilter}
                        className="w-48 h-10 rounded-xl text-xs"
                        options={[
                          { value: 'ALL', label: 'Tất cả trạng thái' },
                          { value: 'OPEN', label: 'Đang mở (OPEN)' },
                          { value: 'REVIEWING', label: 'Đang chấm điểm (REVIEWING)' },
                          { value: 'DRAFT', label: 'Bản nháp (DRAFT)' },
                          { value: 'CLOSED', label: 'Đã khóa sổ (CLOSED)' },
                        ]}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        icon={<BookOpenCheck className="w-4 h-4 text-indigo-600" />}
                        onClick={() => setHrCatalogModalOpen(true)}
                        className="h-10 rounded-xl font-semibold border-indigo-300 text-indigo-700 bg-indigo-50/80 hover:bg-indigo-100"
                      >
                        Bảng KPI có sẵn
                      </Button>
                      <Button
                        type="primary"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => handleOpenPeriodModal()}
                        className="h-10 rounded-xl font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 shadow-md shadow-blue-500/20"
                      >
                        Khởi tạo kỳ đánh giá mới
                      </Button>
                    </div>
                  </div>

                  {/* Period Table */}
                  <Table
                    bordered
                    dataSource={filteredPeriods.map((p) => ({ ...p, key: p.id }))}
                    loading={loading}
                    pagination={{ pageSize: 8 }}
                    columns={[
                      {
                        title: 'Tên kỳ đánh giá & Trạng thái',
                        key: 'name',
                        render: (_: unknown, record: AppraisalPeriod) => {
                          const statusColorMap: Record<string, string> = {
                            DRAFT: 'default',
                            OPEN: 'success',
                            REVIEWING: 'processing',
                            CLOSED: 'error',
                          };
                          const statusTextMap: Record<string, string> = {
                            DRAFT: 'Bản nháp',
                            OPEN: 'Đang mở',
                            REVIEWING: 'Đang chấm điểm',
                            CLOSED: 'Đã đóng / Khóa sổ',
                          };
                          return (
                            <div className="space-y-1">
                              <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-indigo-600" />
                                {record.name}
                              </div>
                              <div className="flex items-center gap-2">
                                <Tag color={statusColorMap[record.status] || 'default'} className="font-semibold text-xs">
                                  {statusTextMap[record.status] || record.status}
                                </Tag>
                                <span className="text-[11.5px] text-slate-500 tabular-nums">Mã kỳ: #{record.id}</span>
                              </div>
                            </div>
                          );
                        },
                      },
                      {
                        title: 'Timeline 4 mốc thời hạn',
                        key: 'timeline',
                        render: (_: unknown, record: AppraisalPeriod) => (
                          <div className="space-y-1.5 text-[13px]">
                            <div className="flex items-center gap-2">
                              <span className="text-slate-600 w-28">1. Ngày mở kỳ:</span>
                              <span className="tabular-nums font-semibold text-slate-800">
                                {formatDateVN(record.startDate)}
                              </span>
                            </div>
                            {record.goalDeadline && (
                              <div className="flex items-center gap-2">
                                <span className="text-slate-600 w-28">Hạn KPI đầu kỳ:</span>
                                <span
                                  className={`tabular-nums font-semibold px-1.5 py-0.5 rounded ${
                                    record.isPastGoalDeadline
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-indigo-50 text-indigo-700'
                                  }`}
                                >
                                  {formatDateVN(record.goalDeadline)}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <span className="text-slate-600 w-28">2. Hạn NV tự nộp:</span>
                              <span
                                className={`tabular-nums font-bold px-1.5 py-0.5 rounded ${
                                  record.isPastSelfDeadline
                                    ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {formatDateVN(record.selfReviewDeadline)}
                                {record.isPastSelfDeadline ? ' (Đã khóa nộp)' : ' (Còn hạn)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-600 w-28">3. Hạn QL duyệt:</span>
                              <span
                                className={`tabular-nums font-bold px-1.5 py-0.5 rounded ${
                                  record.isPastMgrDeadline
                                    ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                    : 'bg-blue-50 text-blue-700'
                                }`}
                              >
                                {formatDateVN(record.managerReviewDeadline)}
                                {record.isPastMgrDeadline ? ' (Đã khóa chấm)' : ' (Còn hạn)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-600 w-28">4. Ngày kết thúc:</span>
                              <span className="tabular-nums font-semibold text-slate-800">
                                {formatDateVN(record.endDate)}
                              </span>
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: 'Giai đoạn hiện tại (Auto-Phase)',
                        key: 'autoPhase',
                        align: 'center',
                        render: (_: unknown, record: AppraisalPeriod) => {
                          const phase = record.autoPhase || 'Đang mở';
                          const isClosed = record.status === 'CLOSED';
                          return (
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-semibold ${
                                  isClosed
                                    ? 'bg-slate-100 text-slate-600 border border-slate-300'
                                    : record.isPastMgrDeadline
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : record.isPastSelfDeadline
                                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}
                              >
                                {isClosed ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 animate-spin" />
                                )}
                                {phase}
                              </span>
                              <div className="text-xs text-slate-500">
                                {record.isPastSelfDeadline
                                  ? '🔒 Đã tự động khóa quyền nộp của nhân viên'
                                  : '🔓 Nhân viên đang được phép tự đánh giá'}
                              </div>
                            </div>
                          );
                        },
                      },
                      {
                        title: 'Phiếu đã phát hành',
                        key: 'forms',
                        align: 'center',
                        render: (_: unknown, record: AppraisalPeriod) => {
                          const count = record._count?.evaluationForms || 0;
                          return (
                            <div>
                              <div className="tabular-nums font-black text-lg text-indigo-700">{count}</div>
                              <div className="text-xs text-slate-600">
                                {count > 0 ? 'Đã phát hành' : 'Chưa phát hành'}
                              </div>
                            </div>
                          );
                        },
                      },
                      {
                        title: 'Thao tác nghiệp vụ',
                        key: 'action',
                        align: 'center',
                        render: (_: unknown, record: AppraisalPeriod) => {
                          if (record.status === 'CLOSED') {
                            return (
                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                <Tag
                                  color="success"
                                  icon={<Lock className="w-3 h-3 inline mr-1" />}
                                  className="!m-0 !font-semibold !inline-flex !items-center"
                                >
                                  Đã khóa chỉ đọc
                                </Tag>
                                <Tooltip title="Xem Dashboard giám sát tiến độ nộp bài (chỉ đọc)">
                                  <Button
                                    size="small"
                                    icon={<BarChart3 className="w-3.5 h-3.5 text-blue-600" />}
                                    className="rounded-lg text-xs"
                                    onClick={() => {
                                      setSelectedPeriodId(record.id);
                                      fetchProgressData(record.id);
                                      setActiveTab('progress_dashboard');
                                    }}
                                  >
                                    Tiến độ
                                  </Button>
                                </Tooltip>
                                <Tooltip title="Tải bản sao lưu toàn bộ dữ liệu kỳ (.json + SHA-256)">
                                  <Button
                                    size="small"
                                    type="primary"
                                    loading={downloadingBackupId === record.id}
                                    icon={<DatabaseBackup className="w-3.5 h-3.5" />}
                                    className="rounded-lg text-xs font-semibold"
                                    onClick={() => void handleDownloadPeriodBackup(record.id)}
                                  >
                                    Sao lưu (.json)
                                  </Button>
                                </Tooltip>
                              </div>
                            );
                          }

                          return (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <Popconfirm
                                title="Phát hành phiếu đánh giá tự động?"
                                description="Hệ thống sẽ quét toàn bộ nhân sự đang hoạt động và khởi tạo phiếu đánh giá trống theo đúng mẫu chức danh."
                                okText="Phát hành ngay"
                                cancelText="Hủy"
                                onConfirm={() => handlePublishForms(record.id)}
                              >
                                <Tooltip title="Phát hành phiếu đánh giá tự động cho toàn công ty">
                                  <Button
                                    size="small"
                                    type="primary"
                                    loading={publishingForms}
                                    icon={<Play className="w-3.5 h-3.5" />}
                                    className="rounded-lg bg-emerald-600 text-xs font-semibold"
                                  >
                                    Phát hành phiếu
                                  </Button>
                                </Tooltip>
                              </Popconfirm>

                              <Tooltip title="Xem Dashboard giám sát tiến độ nộp bài của kỳ này">
                                <Button
                                  size="small"
                                  icon={<BarChart3 className="w-3.5 h-3.5 text-blue-600" />}
                                  className="rounded-lg text-xs"
                                  onClick={() => {
                                    setSelectedPeriodId(record.id);
                                    fetchProgressData(record.id);
                                    setActiveTab('progress_dashboard');
                                  }}
                                >
                                  Tiến độ
                                </Button>
                              </Tooltip>

                              <Tooltip title="Chỉnh sửa hoặc gia hạn timeline mốc thời gian">
                                <Button
                                  size="small"
                                  icon={<Edit3 className="w-3.5 h-3.5 text-indigo-600" />}
                                  className="rounded-lg"
                                  onClick={() => handleOpenPeriodModal(record)}
                                />
                              </Tooltip>

                              <Popconfirm
                                title="Đóng & Khóa chỉ đọc kỳ đánh giá?"
                                description="Sau khi đóng kỳ, toàn bộ dữ liệu (mục tiêu KPI, điểm số, minh chứng, bình luận) sẽ khóa chỉ đọc (Read-only) vĩnh viễn để bảo toàn lịch sử."
                                okText="Xác nhận khóa"
                                cancelText="Hủy"
                                onConfirm={() => handleTogglePeriodStatus(record)}
                              >
                                <Tooltip title="Đóng kỳ & Khóa chỉ đọc (Read-only)">
                                  <Button
                                    size="small"
                                    icon={<Lock className="w-3.5 h-3.5 text-amber-600" />}
                                    className="rounded-lg"
                                  />
                                </Tooltip>
                              </Popconfirm>

                              <Popconfirm
                                title="Xóa kỳ đánh giá này?"
                                description="Chỉ có thể xóa kỳ đánh giá khi chưa có nhân viên nào bắt đầu nộp bài."
                                okText="Xóa kỳ"
                                cancelText="Hủy"
                                okButtonProps={{ danger: true }}
                                onConfirm={() => handleDeletePeriod(record.id)}
                              >
                                <Tooltip title="Xóa kỳ đánh giá">
                                  <Button
                                    size="small"
                                    type="text"
                                    danger
                                    icon={<Trash2 className="w-3.5 h-3.5" />}
                                    className="rounded-lg"
                                  />
                                </Tooltip>
                              </Popconfirm>
                            </div>
                          );
                        },
                      },
                    ]}
                  />
                </motion.div>
              )}

              {/* TAB: PROGRESS DASHBOARD (US-03.4) */}
              {activeTab === 'progress_dashboard' && (
                <motion.div
                  key="progress_dashboard"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  {/* Dashboard Top Selector & Action Bar */}
                  <div className="glass-card p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/20">
                        <BarChart3 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-800">
                          Bảng giám sát tiến độ nộp phiếu thời gian thực
                        </div>
                        <div className="text-xs text-slate-500">
                          Theo dõi tỷ lệ nộp bài 14 phòng ban theo 3 trạng thái chuẩn để kịp thời đôn đốc các đơn vị chậm tiến độ.
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600">Chọn kỳ:</span>
                        <Select
                          value={selectedPeriodId}
                          onChange={(val) => {
                            setSelectedPeriodId(val);
                            fetchProgressData(val);
                          }}
                          popupMatchSelectWidth={false}
                          className="w-72 h-10 rounded-xl text-xs font-medium"
                          options={periods.map((p) => ({
                            value: p.id,
                            label: `${p.name} (${p.status})`,
                          }))}
                        />
                      </div>

                      {selectedPeriodId && (
                        <>
                          <Button
                            icon={<RefreshCw className={`w-4 h-4 ${loadingProgress ? 'animate-spin' : ''}`} />}
                            onClick={() => fetchProgressData(selectedPeriodId)}
                            className="h-10 rounded-xl font-medium"
                          >
                            Làm mới
                          </Button>
                          {progressData?.period?.status !== 'CLOSED' && (
                            <Popconfirm
                              title="Gửi đôn đốc toàn bộ nhân sự chưa nộp?"
                              description="Hệ thống sẽ phát thông báo nhắc nhở tới tất cả nhân sự đang ở trạng thái chưa làm hoặc đang soạn nháp."
                              okText="Gửi ngay"
                              cancelText="Hủy"
                              onConfirm={() => handleRemind(selectedPeriodId)}
                            >
                              <Button
                                type="primary"
                                loading={remindingDeptId === 'all'}
                                icon={<Bell className="w-4 h-4" />}
                                className="h-10 rounded-xl font-semibold bg-gradient-to-r from-amber-500 to-orange-500 shadow-md shadow-amber-500/20"
                              >
                                Đôn đốc toàn bộ chưa nộp
                              </Button>
                            </Popconfirm>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Deadline Countdown & Auto-Lock Badges */}
                  {progressData && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div
                        className={`p-4 rounded-2xl border flex items-center justify-between ${
                          progressData.period.isSelfReviewLocked
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-blue-50/70 border-blue-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                              progressData.period.isSelfReviewLocked
                                ? 'bg-rose-500 text-white'
                                : 'bg-blue-500 text-white'
                            }`}
                          >
                            <Timer className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Hạn chót nhân viên tự đánh giá
                            </div>
                            <div className="text-sm font-bold text-slate-800">
                              {formatDateVN(progressData.period.selfReviewDeadline)}
                            </div>
                          </div>
                        </div>
                        <div>
                          {progressData.period.isSelfReviewLocked ? (
                            <Tag color="red" className="font-bold text-xs px-2.5 py-1 rounded-full">
                              🔒 Đã khóa tự nộp bài
                            </Tag>
                          ) : (
                            <Tag color="blue" className="font-bold text-xs px-2.5 py-1 rounded-full">
                              ⏳ Còn {progressData.period.daysUntilSelfDeadline} ngày
                            </Tag>
                          )}
                        </div>
                      </div>

                      <div
                        className={`p-4 rounded-2xl border flex items-center justify-between ${
                          progressData.period.isManagerReviewLocked
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-emerald-50/70 border-emerald-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                              progressData.period.isManagerReviewLocked
                                ? 'bg-rose-500 text-white'
                                : 'bg-emerald-500 text-white'
                            }`}
                          >
                            <Crown className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Hạn chót trưởng bộ phận duyệt
                            </div>
                            <div className="text-sm font-bold text-slate-800">
                              {formatDateVN(progressData.period.managerReviewDeadline)}
                            </div>
                          </div>
                        </div>
                        <div>
                          {progressData.period.isManagerReviewLocked ? (
                            <Tag color="red" className="font-bold text-xs px-2.5 py-1 rounded-full">
                              🔒 Đã khóa chấm điểm QL
                            </Tag>
                          ) : (
                            <Tag color="green" className="font-bold text-xs px-2.5 py-1 rounded-full">
                              ⏳ Còn {progressData.period.daysUntilMgrDeadline} ngày
                            </Tag>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4 Metric Cards */}
                  {progressData && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="glass-card p-5 rounded-2xl relative overflow-hidden">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                              Tổng số phiếu phát hành
                            </div>
                            <div className="text-3xl font-black text-slate-900 mt-1 tabular-nums">
                              {progressData.summary.totalForms}
                            </div>
                            <div className="text-xs text-slate-600 mt-1">
                              Trên tổng số {progressData.summary.totalEmployees} nhân sự
                            </div>
                          </div>
                          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <FileSpreadsheet className="w-6 h-6" />
                          </div>
                        </div>
                      </div>

                      <div className="glass-card p-5 rounded-2xl relative overflow-hidden border-amber-200/60 bg-amber-50/20">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-amber-600 uppercase tracking-wider">
                              1. Chưa làm bài
                            </div>
                            <div className="text-3xl font-black text-amber-600 mt-1">
                              {progressData.summary.notStartedTotal}
                            </div>
                            <div className="text-xs text-amber-700 mt-1">
                              Chưa nộp tự đánh giá
                            </div>
                          </div>
                          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                            <Clock className="w-6 h-6" />
                          </div>
                        </div>
                      </div>

                      <div className="glass-card p-5 rounded-2xl relative overflow-hidden border-blue-200/60 bg-blue-50/20">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-blue-600 uppercase tracking-wider">
                              2. Đã tự chấm (chờ duyệt)
                            </div>
                            <div className="text-3xl font-black text-blue-600 mt-1">
                              {progressData.summary.selfSubmittedTotal}
                            </div>
                            <div className="text-xs text-blue-700 mt-1">
                              Đã nộp lên trưởng phòng
                            </div>
                          </div>
                          <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                            <Send className="w-6 h-6" />
                          </div>
                        </div>
                      </div>

                      <div className="glass-card p-5 rounded-2xl relative overflow-hidden border-emerald-200/60 bg-emerald-50/20">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                              3. Quản lý đã chấm
                            </div>
                            <div className="text-3xl font-black text-emerald-600 mt-1">
                              {progressData.summary.managerReviewedTotal}
                            </div>
                            <div className="text-xs text-emerald-700 mt-1">
                              Hoàn thành cả 2 cấp
                            </div>
                          </div>
                          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                            <CheckCircle2 className="w-6 h-6" />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Company Overall Progress Bar */}
                  {progressData && (
                    <div className="glass-card p-5 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>Tiến độ nộp bài toàn công ty:</span>
                        <span className="tabular-nums text-indigo-600 text-sm">
                          {progressData.summary.companySubmissionRate}% đã nộp • {progressData.summary.companyReviewRate}% đã duyệt xong
                        </span>
                      </div>
                      <Progress
                        percent={progressData.summary.companySubmissionRate}
                        success={{ percent: progressData.summary.companyReviewRate }}
                        status="active"
                        strokeColor="#3b82f6"
                      />
                    </div>
                  )}

                  {/* Department Monitoring Table (14 Departments) */}
                  <div className="glass-card p-6 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-800 text-base flex items-center gap-2">
                          <Building2 className="w-5 h-5 text-indigo-600" />
                          Tiến độ nộp bài theo 14 phòng ban trực thuộc
                        </div>
                        <div className="text-xs text-slate-500">
                          Theo dõi tỷ lệ hoàn thành của từng đơn vị và mở danh sách để đôn đốc cá nhân.
                        </div>
                      </div>
                      {progressData && (
                        <span className="text-xs tabular-nums font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                          Tổng 14 phòng ban
                        </span>
                      )}
                    </div>

                    <Table
                      bordered
                      dataSource={progressData?.departments.map((d) => ({ ...d, key: d.id })) || []}
                      loading={loadingProgress}
                      pagination={false}
                      columns={[
                        {
                          title: 'Phòng ban & Trưởng phòng',
                          key: 'dept',
                          render: (_: unknown, record: DeptProgressItem) => (
                            <div>
                              <div className="font-bold text-slate-800 text-[13.5px]">
                                {record.name}
                              </div>
                              <div className="flex items-center gap-2 mt-1 text-[12.5px] text-slate-600">
                                <span className="tabular-nums font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 text-[11.5px]">
                                  {record.code}
                                </span>
                                <span>Trưởng phòng: <strong>{record.headName}</strong></span>
                              </div>
                            </div>
                          ),
                        },
                        {
                          title: 'Tổng nhân sự',
                          dataIndex: 'totalStaff',
                          key: 'totalStaff',
                          align: 'center',
                          render: (total: number) => (
                            <span className="tabular-nums font-bold text-slate-800 text-[13.5px]">{total}</span>
                          ),
                        },
                        {
                          title: '3 Trạng thái nộp phiếu',
                          key: 'statusBreakdown',
                          align: 'center',
                          render: (_: unknown, record: DeptProgressItem) => (
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[13px] font-semibold ${
                                  record.notStarted > 0
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-slate-50 text-slate-500'
                                }`}
                              >
                                Chưa làm: {record.notStarted}
                              </span>
                              <span className="text-slate-300">→</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[13px] font-semibold ${
                                  record.selfSubmitted > 0
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-slate-50 text-slate-500'
                                }`}
                              >
                                Đã tự chấm: {record.selfSubmitted}
                              </span>
                              <span className="text-slate-300">→</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[13px] font-semibold ${
                                  record.managerReviewed > 0
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-50 text-slate-500'
                                }`}
                              >
                                QL đã chấm: {record.managerReviewed}
                              </span>
                            </div>
                          ),
                        },
                        {
                          title: 'Tỷ lệ nộp bài',
                          key: 'rate',
                          width: 220,
                          render: (_: unknown, record: DeptProgressItem) => {
                            const percent = record.submissionRate;
                            const color =
                              percent >= 80 ? '#10b981' : percent >= 50 ? '#f59e0b' : '#ef4444';
                            return (
                              <div className="space-y-1">
                                <div className="flex justify-between items-center text-[13px]">
                                  <span className="tabular-nums font-bold" style={{ color }}>
                                    {percent}%
                                  </span>
                                  <Tag color={record.statusColor} className="text-xs font-semibold">
                                    {record.statusTag}
                                  </Tag>
                                </div>
                                <Progress percent={percent} strokeColor={color} size="small" showInfo={false} />
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Thao tác',
                          key: 'action',
                          align: 'center',
                          render: (_: unknown, record: DeptProgressItem) => (
                            <div className="flex items-center justify-center gap-1.5">
                              <Button
                                size="small"
                                icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                                onClick={() => handleOpenDeptStaffDrawer(record)}
                                className="rounded-lg text-xs font-medium"
                              >
                                Xem danh sách
                              </Button>

                              {progressData?.period?.status !== 'CLOSED' && (
                                <Popconfirm
                                  title={`Đôn đốc nộp bài phòng ${record.name}?`}
                                  description="Hệ thống sẽ gửi thông báo nhắc nhở tới trưởng phòng và các nhân viên chưa nộp bài."
                                  okText="Đôn đốc"
                                  cancelText="Hủy"
                                  onConfirm={() => selectedPeriodId && handleRemind(selectedPeriodId, record.id)}
                                >
                                  <Tooltip title="Gửi nhắc nhở đôn đốc phòng ban này">
                                    <Button
                                      size="small"
                                      type="text"
                                      loading={remindingDeptId === record.id}
                                      icon={<Bell className="w-3.5 h-3.5 text-amber-600" />}
                                      className="rounded-lg hover:bg-amber-50"
                                    />
                                  </Tooltip>
                                </Popconfirm>
                              )}
                            </div>
                          ),
                        },
                      ]}
                    />
                  </div>
                </motion.div>
              )}

              {/* TAB 7: ORG CHART */}
              {activeTab === 'org_chart' && (
                <motion.div
                  key="org_chart"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  <div className="glass-card p-4 rounded-2xl flex items-center gap-3 border-emerald-200/80 bg-emerald-50/40">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold">
                      <GitFork className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-800 text-sm">
                        Cơ cấu định tuyến cấp duyệt đánh giá
                      </div>
                      <div className="text-xs text-slate-600">
                        Khóa managerId xác định chính xác trưởng phòng duyệt bảng đăng ký KPI đầu kỳ và chấm điểm đối chiếu cuối kỳ cho từng nhân sự.
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {orgChart.map((dept) => (
                      <motion.div
                        key={dept.id}
                        whileHover={{ y: -2 }}
                        className="glass-card p-5 rounded-2xl transition-all"
                      >
                        <div className="flex justify-between items-center gap-2 pb-3 border-b border-slate-100 mb-4">
                          <div className="font-bold text-slate-900 text-base flex items-center gap-2 min-w-0">
                            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span className="leading-snug">{dept.name}</span>
                            <span className="text-xs tabular-nums font-medium text-slate-500 whitespace-nowrap shrink-0">({dept.code})</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap shrink-0 tabular-nums">
                            {dept.totalEmployees} nhân sự
                          </span>
                        </div>

                        {dept.heads.length > 0 ? (
                          dept.heads.map((head) => (
                            <div key={head.id} className="mb-4">
                              <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl mb-2 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <Crown className="w-5 h-5 text-amber-600 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold text-amber-950 text-sm truncate">
                                      {head.fullName}
                                    </div>
                                    <div className="text-xs text-amber-700 font-normal break-words">
                                      {head.position} • {head.email}
                                    </div>
                                  </div>
                                </div>
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900 whitespace-nowrap shrink-0">
                                  Trưởng bộ phận
                                </span>
                              </div>

                              <div className="pl-6 border-l-2 border-dashed border-amber-300 ml-4 space-y-1.5">
                                {head.subordinates.length > 0 ? (
                                  head.subordinates.map((sub) => (
                                    <div
                                      key={sub.id}
                                      className="text-xs bg-white border border-slate-200 p-2 rounded-lg flex justify-between items-center shadow-xs"
                                    >
                                      <div className="font-medium text-slate-700">
                                        <span className="tabular-nums font-bold mr-1.5 text-blue-600">
                                          {sub.code}
                                        </span>
                                        {sub.fullName}
                                      </div>
                                      <Tag className="text-[11px] m-0">{sub.position}</Tag>
                                    </div>
                                  ))
                                ) : (
                                  <div className="text-xs text-slate-500 italic py-1">
                                    Chưa có nhân sự cấp dưới trực tiếp.
                                  </div>
                                )}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-slate-500 text-sm py-4 text-center italic">
                            Chưa có trưởng bộ phận trong phòng ban này.
                          </div>
                        )}

                        {dept.staffWithoutHead.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-slate-100">
                            <div className="text-xs font-semibold text-rose-500 mb-2 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Nhân sự chưa gán trưởng phòng duyệt ({dept.staffWithoutHead.length}):
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {dept.staffWithoutHead.map((s) => (
                                <span
                                  key={s.id}
                                  className="px-2 py-0.5 rounded text-[11.5px] tabular-nums font-medium bg-rose-50 text-rose-700 border border-rose-200"
                                >
                                  {s.code} - {s.fullName}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}
              {/* TAB 9: HỘI ĐỒNG NHÂN SỰ CHỐT KẾT QUẢ & ĐÃI NGỘ */}
              {activeTab === 'council_review' && (
                <motion.div
                  key="council_review"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <CouncilReviewSection
                    periods={periods}
                    departments={departments}
                    selectedPeriodId={selectedPeriodId}
                    onSelectPeriod={(pid) => {
                      setSelectedPeriodId(pid);
                      fetchProgressData(pid);
                    }}
                    onDataChanged={() => fetchData('HR', { background: true })}
                  />
                </motion.div>
              )}

              {/* TAB 10: NHẬT KÝ KIỂM TOÁN & SAO LƯU DỮ LIỆU (READ-ONLY) */}
              {activeTab === 'audit_backup' && (
                <motion.div
                  key="audit_backup"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <AuditLogAndBackupWorkspace periods={periods} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* ================= DRAWER CHI TIẾT NHÂN VIÊN (US-01) ================= */}
      <Drawer
        title="Hồ sơ chi tiết nhân viên"
        placement="right"
        size={480}
        onClose={() => setDetailDrawerOpen(false)}
        open={detailDrawerOpen}
      >
        {viewEmployee && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
              <Avatar
                size={54}
                className={`font-bold text-lg text-white shadow-md ${
                  viewEmployee.role === 'HR'
                    ? 'bg-gradient-to-tr from-rose-500 to-red-400'
                    : viewEmployee.role === 'MANAGER'
                    ? 'bg-gradient-to-tr from-blue-600 to-indigo-500'
                    : 'bg-gradient-to-tr from-emerald-500 to-teal-400'
                }`}
              >
                {viewEmployee.fullName.charAt(0)}
              </Avatar>
              <div>
                <div className="font-bold text-lg text-slate-800">{viewEmployee.fullName}</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="tabular-nums font-bold text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {viewEmployee.code}
                  </span>
                  <Tag color={viewEmployee.role === 'HR' ? 'red' : viewEmployee.role === 'MANAGER' ? 'blue' : 'green'}>
                    {viewEmployee.role}
                  </Tag>
                </div>
              </div>
            </div>

            <Descriptions bordered column={1} size="small" className="rounded-xl overflow-hidden">
              <Descriptions.Item label="Email">{viewEmployee.email}</Descriptions.Item>
              <Descriptions.Item label="Số điện thoại">{viewEmployee.phone || 'Chưa cập nhật'}</Descriptions.Item>
              <Descriptions.Item label="Phòng ban">
                {viewEmployee.department?.name} ({viewEmployee.department?.code})
              </Descriptions.Item>
              <Descriptions.Item label="Chức danh công việc">
                {viewEmployee.position?.name} ({viewEmployee.position?.code})
              </Descriptions.Item>
              <Descriptions.Item label="Tài khoản hệ thống (User)">
                <span className="tabular-nums font-medium">{viewEmployee.username || `emp_${viewEmployee.code.toLowerCase()}`}</span>
              </Descriptions.Item>
              <Descriptions.Item label="Người quản lý trực tiếp (managerId)">
                {viewEmployee.manager ? (
                  <span className="font-medium text-slate-800">
                    {viewEmployee.manager.fullName} ({viewEmployee.manager.code})
                  </span>
                ) : (
                  <Tag color="warning">Chưa gán cấp trên</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Số nhân sự dưới quyền">
                {viewEmployee.subordinateCount ? `${viewEmployee.subordinateCount} nhân viên` : '0 nhân viên'}
              </Descriptions.Item>
            </Descriptions>

            {session.role === 'HR' && (
              <div className="pt-4 border-t border-slate-200 flex gap-2">
                <Button
                  block
                  icon={<Edit3 className="w-4 h-4" />}
                  className="rounded-xl h-10 font-semibold"
                  onClick={() => {
                    setDetailDrawerOpen(false);
                    handleOpenEmployeeModal(viewEmployee);
                  }}
                >
                  Sửa thông tin
                </Button>
                <Popconfirm
                  title="Cấp lại mật khẩu?"
                  description="Mật khẩu mới sẽ là password123"
                  onConfirm={() => handleResetPassword(viewEmployee.id)}
                >
                  <Button block icon={<KeyRound className="w-4 h-4" />} className="rounded-xl h-10">
                    Cấp lại mật khẩu
                  </Button>
                </Popconfirm>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* ================= MODAL ĐỔI MẬT KHẨU CÁ NHÂN ================= */}
      <Modal
        title="Đổi mật khẩu tài khoản"
        open={changePasswordModalOpen}
        onOk={handleChangePassword}
        onCancel={() => setChangePasswordModalOpen(false)}
        confirmLoading={changingPassword}
        okText="Lưu mật khẩu mới"
        cancelText="Hủy"
      >
        <Form form={changePasswordForm} layout="vertical" className="mt-4">
          <Form.Item
            name="currentPassword"
            label="Mật khẩu hiện tại (*)"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại!' }]}
          >
            <Input.Password placeholder="Nhập mật khẩu cũ (VD: password123)" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="Mật khẩu mới (*)"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới!' },
              { min: 6, message: 'Mật khẩu phải từ 6 ký tự trở lên!' },
            ]}
          >
            <Input.Password placeholder="Nhập mật khẩu mới" />
          </Form.Item>
        </Form>
      </Modal>

      {/* ================= MODAL THÊM / SỬA NHÂN VIÊN ================= */}
      <Modal
        title={editingEmployee ? 'Chỉnh sửa hồ sơ nhân viên' : 'Thêm mới nhân viên'}
        open={employeeModalOpen}
        onOk={handleSaveEmployee}
        onCancel={() => setEmployeeModalOpen(false)}
        okText={editingEmployee ? 'Cập nhật' : 'Thêm mới'}
        cancelText="Hủy bỏ"
        width={650}
      >
        <Form form={employeeForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="code"
              label="Mã nhân viên (*)"
              rules={[{ required: true, message: 'Vui lòng nhập mã nhân viên!' }]}
            >
              <Input placeholder="VD: NV0099, HR0002..." />
            </Form.Item>
            <Form.Item
              name="fullName"
              label="Họ và tên (*)"
              rules={[{ required: true, message: 'Vui lòng nhập họ và tên!' }]}
            >
              <Input placeholder="VD: Nguyễn Văn A..." />
            </Form.Item>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="email"
              label="Email doanh nghiệp (*)"
              rules={[
                { required: true, message: 'Vui lòng nhập email!' },
                { type: 'email', message: 'Email không đúng định dạng!' },
              ]}
            >
              <Input placeholder="vana.nguyen@pms.corp" />
            </Form.Item>
            <Form.Item name="phone" label="Số điện thoại">
              <Input placeholder="0912345678" />
            </Form.Item>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="departmentId"
              label="Phòng ban (*)"
              rules={[{ required: true, message: 'Vui lòng chọn phòng ban!' }]}
            >
              <Select
                placeholder="Chọn phòng ban trực thuộc"
                options={departments.map((d) => ({
                  value: d.id,
                  label: `${d.name} (${d.code})`,
                }))}
              />
            </Form.Item>
            <Form.Item
              name="positionId"
              label="Chức danh / vị trí (*)"
              rules={[{ required: true, message: 'Vui lòng chọn chức danh!' }]}
            >
              <Select
                placeholder="Chọn chức danh công việc"
                options={positions.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              />
            </Form.Item>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="managerId"
              label="Người quản lý trực tiếp (managerId)"
              tooltip="Trưởng phòng sẽ rà soát duyệt KPI và chấm điểm cho nhân viên này"
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Chọn trưởng bộ phận phụ trách"
                options={employees
                  .filter((e) => !editingEmployee || e.id !== editingEmployee.id)
                  .map((e) => ({
                    value: e.id,
                    label: `${e.fullName} (${e.code} - ${e.position?.name})`,
                  }))}
              />
            </Form.Item>
            <Form.Item
              name="role"
              label="Vai trò hệ thống (RBAC)"
              rules={[{ required: true, message: 'Vui lòng chọn vai trò!' }]}
            >
              <Select
                options={[
                  { value: 'EMPLOYEE', label: 'Nhân viên (EMPLOYEE)' },
                  { value: 'MANAGER', label: 'Trưởng bộ phận (MANAGER)' },
                  { value: 'HR', label: 'Hội đồng nhân sự & Đánh giá (HR)' },
                ]}
              />
            </Form.Item>
          </div>

          {editingEmployee && (
            <Form.Item
              name="isActive"
              label="Trạng thái làm việc (khóa mềm tài khoản)"
              valuePropName="checked"
            >
              <Switch
                checkedChildren="Đang hoạt động"
                unCheckedChildren="Ngừng hoạt động"
              />
            </Form.Item>
          )}
        </Form>
      </Modal>

      {/* ================= MODAL PHÒNG BAN ================= */}
      <Modal
        title={editingDept ? 'Chỉnh sửa phòng ban' : 'Thêm mới phòng ban'}
        open={deptModalOpen}
        onOk={handleSaveDept}
        onCancel={() => setDeptModalOpen(false)}
        okText={editingDept ? 'Cập nhật' : 'Thêm mới'}
        cancelText="Hủy"
      >
        <Form form={deptForm} layout="vertical" className="mt-4">
          <Form.Item
            name="code"
            label="Mã phòng ban (*)"
            rules={[{ required: true, message: 'Vui lòng nhập mã phòng ban!' }]}
          >
            <Input placeholder="VD: IT, HR, FIN, MKT..." />
          </Form.Item>
          <Form.Item
            name="name"
            label="Tên phòng ban (*)"
            rules={[{ required: true, message: 'Vui lòng nhập tên phòng ban!' }]}
          >
            <Input placeholder="VD: Phòng công nghệ & Kỹ thuật phần mềm..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ================= MODAL CHỨC DANH ================= */}
      <Modal
        title={editingPos ? 'Chỉnh sửa chức danh' : 'Thêm mới chức danh'}
        open={posModalOpen}
        onOk={handleSavePos}
        onCancel={() => setPosModalOpen(false)}
        okText={editingPos ? 'Cập nhật' : 'Thêm mới'}
        cancelText="Hủy"
      >
        <Form form={posForm} layout="vertical" className="mt-4">
          <Form.Item
            name="code"
            label="Mã chức danh (*)"
            rules={[{ required: true, message: 'Vui lòng nhập mã chức danh!' }]}
          >
            <Input placeholder="VD: HEAD, SENIOR, SPECIALIST..." />
          </Form.Item>
          <Form.Item
            name="name"
            label="Tên chức danh / vị trí (*)"
            rules={[{ required: true, message: 'Vui lòng nhập tên chức danh!' }]}
          >
            <Input placeholder="VD: Chuyên viên cao cấp (Senior)..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ================= MODAL IMPORT EXCEL ================= */}
      <Modal
        title="Nhập dữ liệu hàng loạt từ file Excel"
        open={importModalOpen}
        onOk={handleImportExcel}
        onCancel={() => setImportModalOpen(false)}
        confirmLoading={importing}
        okText="Bắt đầu Import"
        cancelText="Đóng"
        width={600}
      >
        <div className="space-y-4 my-2">
          <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-slate-700 space-y-1.5">
            <div className="font-bold text-blue-900 flex items-center gap-1.5 text-sm">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" /> Quy chuẩn file Excel hợp lệ
            </div>
            <ul className="list-disc pl-4 space-y-1 mt-1 text-slate-600">
              <li>Các cột bắt buộc: Mã NV (*), họ và tên (*), email (*), mã phòng ban (*), mã chức vụ (*).</li>
              <li>Cột tùy chọn: Số điện thoại, Mã quản lý trực tiếp.</li>
              <li>Hệ thống tự động tạo tài khoản đăng nhập (mật khẩu mặc định: password123).</li>
            </ul>
          </div>

          <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
            <span className="text-xs text-slate-600 font-medium">Chưa có file mẫu chuẩn?</span>
            <Button size="small" icon={<FileSpreadsheet className="w-3.5 h-3.5" />} onClick={handleDownloadTemplate} className="rounded-lg">
              Tải file mẫu Excel (.xlsx)
            </Button>
          </div>

          <Upload
            maxCount={1}
            beforeUpload={(file) => {
              setFileList([file]);
              return false;
            }}
            fileList={fileList}
            onRemove={() => setFileList([])}
            accept=".xlsx, .xls"
          >
            <Button icon={<UploadCloud className="w-4 h-4 mr-1" />} className="rounded-xl h-10 font-medium">
              Chọn file Excel từ máy tính
            </Button>
          </Upload>

          {importResult && (
            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="font-bold text-emerald-600 flex items-center gap-1.5 text-sm">
                <CheckCircle2 className="w-4 h-4" /> Đã nạp thành công {importResult.successCount} nhân sự!
              </div>
              {importResult.errors.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-rose-500 mb-1">
                    Các dòng có cảnh báo/lỗi ({importResult.errors.length}):
                  </div>
                  <div className="max-h-36 overflow-y-auto text-xs text-rose-600 bg-rose-50 p-2.5 rounded-lg space-y-1 tabular-nums">
                    {importResult.errors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* ========================================================
          MODAL: THÊM / CHỈNH SỬA TIÊU CHÍ RUBRIC (US-02.1)
          ======================================================== */}
      <Modal
        title={editingCriterion ? 'Chỉnh sửa tiêu chí đánh giá chuẩn' : 'Tạo mới tiêu chí đánh giá chuẩn'}
        open={criterionModalOpen}
        onOk={handleSaveCriterion}
        onCancel={() => setCriterionModalOpen(false)}
        confirmLoading={savingCriterion}
        okText={editingCriterion ? 'Cập nhật tiêu chí' : 'Tạo tiêu chí'}
        cancelText="Hủy bỏ"
        width={720}
      >
        <Form form={criterionForm} layout="vertical" className="mt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Form.Item
                name="name"
                label="Tên tiêu chí đánh giá (*)"
                rules={[{ required: true, message: 'Vui lòng nhập tên tiêu chí!' }]}
              >
                <Input placeholder="VD: Tỷ lệ hoàn thành công việc theo kế hoạch (KPI)..." />
              </Form.Item>
            </div>
            <div>
              <Form.Item
                name="category"
                label="Nhóm cốt lõi (*)"
                rules={[{ required: true, message: 'Vui lòng chọn nhóm!' }]}
              >
                <Select
                  options={[
                    { value: 'KPI', label: 'Kết quả công việc (KPI)' },
                    { value: 'NĂNG LỰC', label: 'Năng lực chuyên môn' },
                    { value: 'THÁI ĐỘ', label: 'Thái độ kỷ luật' },
                  ]}
                />
              </Form.Item>
            </div>
          </div>

          <Form.Item name="description" label="Mô tả định hướng tiêu chí">
            <Input.TextArea
              rows={2}
              placeholder="Mô tả mục đích, ý nghĩa và phạm vi đánh giá của tiêu chí này..."
            />
          </Form.Item>

          <Divider className="my-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              Thư viện mô tả mức độ hành vi (5 mức độ Rubric chuẩn)
            </span>
          </Divider>

          <p className="text-xs text-slate-500 -mt-2 mb-3">
            Mô tả hành vi quan sát cụ thể cho từng cấp điểm (1 đến 5 sao) để người chấm cho điểm chính xác, tránh cảm tính cá nhân:
          </p>

          <div className="space-y-2 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80">
            <Form.Item
              name="level1"
              label={<span className="text-xs font-semibold text-rose-600">⭐ Mức 1 (1 điểm) - Chưa đạt / Kém</span>}
              className="mb-2"
            >
              <Input placeholder="Mô tả hành vi khi chưa đạt yêu cầu..." />
            </Form.Item>

            <Form.Item
              name="level2"
              label={<span className="text-xs font-semibold text-amber-600">⭐⭐ Mức 2 (2 điểm) - Cần cải thiện</span>}
              className="mb-2"
            >
              <Input placeholder="Mô tả hành vi khi cần cải thiện..." />
            </Form.Item>

            <Form.Item
              name="level3"
              label={<span className="text-xs font-semibold text-blue-600">⭐⭐⭐ Mức 3 (3 điểm) - Đạt chuẩn / Đạt yêu cầu</span>}
              className="mb-2"
            >
              <Input placeholder="Mô tả hành vi khi hoàn thành chuẩn yêu cầu..." />
            </Form.Item>

            <Form.Item
              name="level4"
              label={<span className="text-xs font-semibold text-indigo-600">⭐⭐⭐⭐ Mức 4 (4 điểm) - Tốt / Vượt mong đợi</span>}
              className="mb-2"
            >
              <Input placeholder="Mô tả hành vi khi hoàn thành tốt vượt mong đợi..." />
            </Form.Item>

            <Form.Item
              name="level5"
              label={<span className="text-xs font-semibold text-emerald-600">⭐⭐⭐⭐⭐ Mức 5 (5 điểm) - Xuất sắc / Hình mẫu</span>}
              className="mb-0"
            >
              <Input placeholder="Mô tả hành vi khi xuất sắc, dẫn dắt đội ngũ..." />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* ========================================================
          DRAWER: THƯ VIỆN MÔ TẢ HÀNH VI TIÊU CHÍ (RUBRIC GUIDE)
          ======================================================== */}
      <Drawer
        title="Thư viện mô tả mức độ hành vi Rubric (5 thang điểm)"
        placement="right"
        size={560}
        onClose={() => setBehaviorDrawerOpen(false)}
        open={behaviorDrawerOpen}
      >
        {viewingCriterion && (
          <div className="space-y-5">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    viewingCriterion.category === 'KPI'
                      ? 'bg-blue-100 text-blue-800'
                      : viewingCriterion.category === 'NĂNG LỰC'
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {viewingCriterion.category === 'KPI'
                    ? 'Kết quả (KPI)'
                    : viewingCriterion.category === 'NĂNG LỰC'
                    ? 'Năng lực chuyên môn'
                    : 'Thái độ kỷ luật'}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">Mã tiêu chí #{viewingCriterion.id}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{viewingCriterion.name}</h3>
              <p className="text-xs text-slate-600 mt-1">
                {viewingCriterion.description || 'Tiêu chuẩn đánh giá chuẩn hóa trong hệ thống PMS.'}
              </p>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Thang đo hành vi 5 mức độ quan sát:
              </div>

              {(() => {
                const bg = parseBehaviorGuide(viewingCriterion.behaviorGuide);
                const levels = [
                  {
                    lvl: 5,
                    stars: '⭐⭐⭐⭐⭐',
                    title: 'Mức 5 - Xuất sắc / Hình mẫu',
                    color: 'emerald',
                    desc: bg.level5 || 'Xuất sắc vượt bậc, dẫn dắt đội ngũ và là hình mẫu tiêu biểu.',
                  },
                  {
                    lvl: 4,
                    stars: '⭐⭐⭐⭐',
                    title: 'Mức 4 - Tốt / Vượt mong đợi',
                    color: 'indigo',
                    desc: bg.level4 || 'Hoàn thành vượt chỉ tiêu, chủ động đề xuất sáng kiến tối ưu.',
                  },
                  {
                    lvl: 3,
                    stars: '⭐⭐⭐',
                    title: 'Mức 3 - Đạt chuẩn / Đạt yêu cầu',
                    color: 'blue',
                    desc: bg.level3 || 'Hoàn thành đầy đủ chỉ tiêu công việc theo chuẩn quy định.',
                  },
                  {
                    lvl: 2,
                    stars: '⭐⭐',
                    title: 'Mức 2 - Cần cải thiện',
                    color: 'amber',
                    desc: bg.level2 || 'Đạt một phần chỉ tiêu, cần hỗ trợ thường xuyên từ quản lý.',
                  },
                  {
                    lvl: 1,
                    stars: '⭐',
                    title: 'Mức 1 - Chưa đạt / Kém',
                    color: 'rose',
                    desc: bg.level1 || 'Chưa hoàn thành chỉ tiêu, vi phạm quy trình hoặc cần giám sát liên tục.',
                  },
                ];

                return levels.map((l) => (
                  <div
                    key={l.lvl}
                    className={`p-3.5 rounded-xl border transition-all ${
                      l.color === 'emerald'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : l.color === 'indigo'
                        ? 'border-indigo-200 bg-indigo-50/50'
                        : l.color === 'blue'
                        ? 'border-blue-200 bg-blue-50/50'
                        : l.color === 'amber'
                        ? 'border-amber-200 bg-amber-50/50'
                        : 'border-rose-200 bg-rose-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">{l.title}</span>
                        <span className="text-xs">{l.stars}</span>
                      </div>
                      <span className="text-[11px] tabular-nums font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {l.lvl} điểm
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 leading-relaxed">{l.desc}</div>
                  </div>
                ));
              })()}
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <Button onClick={() => setBehaviorDrawerOpen(false)} className="rounded-xl">
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* ========================================================
          MODAL: THIẾT LẬP MẪU PHIẾU ĐÁNH GIÁ (US-02.2)
          ======================================================== */}
      <Modal
        title={editingTemplate ? 'Chỉnh sửa mẫu phiếu đánh giá' : 'Thiết lập mẫu phiếu đánh giá mới'}
        open={templateModalOpen}
        onOk={handleSaveTemplate}
        onCancel={() => setTemplateModalOpen(false)}
        confirmLoading={savingTemplate}
        okText="Lưu mẫu phiếu"
        cancelText="Hủy bỏ"
        width={800}
        okButtonProps={{
          disabled: !isTotalWeightValid,
        }}
      >
        <Form form={templateForm} layout="vertical" className="mt-4 space-y-3">
          {Boolean(editingTemplate && (editingTemplate._count?.evaluationForms ?? 0) > 0) && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Mẫu phiếu này đã được phát hành cho{' '}
                <strong>{editingTemplate?._count?.evaluationForms}</strong> phiếu đánh giá nên chỉ được đổi tên và mô tả; hãy dùng nút <strong>Nhân bản</strong> nếu muốn tạo bộ tiêu chí/trọng số mới.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item
              name="name"
              label="Tên mẫu phiếu đánh giá (*)"
              rules={[{ required: true, message: 'Vui lòng nhập tên mẫu phiếu!' }]}
            >
              <Input placeholder="VD: Mẫu đánh giá hiệu suất - Chuyên viên cao cấp (Senior)..." />
            </Form.Item>

            <Form.Item
              name="positionId"
              label="Vị trí chức danh áp dụng (*)"
              rules={[{ required: true, message: 'Vui lòng chọn chức vụ áp dụng!' }]}
            >
              <Select
                disabled={Boolean(editingTemplate && (editingTemplate._count?.evaluationForms ?? 0) > 0)}
                placeholder="Chọn chức danh công việc"
                options={positions.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.code})`,
                }))}
              />
            </Form.Item>
          </div>

          <Form.Item name="description" label="Mô tả phạm vi áp dụng">
            <Input placeholder="Mô tả chu kỳ áp dụng hoặc ghi chú hướng dẫn..." />
          </Form.Item>

          {/* REALTIME WEIGHT PROGRESS BAR & AUTO BALANCE */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tổng tỷ lệ trọng số hiện tại:
                </span>
                <span
                  className={`tabular-nums text-base font-black px-2.5 py-0.5 rounded-lg border ${
                    isTotalWeightValid
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : currentTotalWeight < 100
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-rose-100 text-rose-800 border-rose-300'
                  }`}
                >
                  {currentTotalWeight.toFixed(1)}% / 100%
                </span>
              </div>

              <Button
                size="small"
                disabled={Boolean(editingTemplate && (editingTemplate._count?.evaluationForms ?? 0) > 0)}
                icon={<Sliders className="w-3.5 h-3.5" />}
                onClick={handleAutoBalanceWeights}
                className="rounded-lg text-xs font-semibold bg-white shadow-2xs border-slate-300 text-slate-700 hover:text-indigo-600"
              >
                Cân đối đều trọng số
              </Button>
            </div>

            <Progress
              percent={Math.min(currentTotalWeight, 100)}
              status={
                isTotalWeightValid ? 'success' : currentTotalWeight > 100 ? 'exception' : 'active'
              }
              strokeColor={
                isTotalWeightValid
                  ? '#10b981'
                  : currentTotalWeight > 100
                  ? '#ef4444'
                  : '#f59e0b'
              }
              showInfo={false}
            />

            {/* Validation Alert message */}
            {isTotalWeightValid ? (
              <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Hợp lệ: Tổng tỷ lệ trọng số bằng đúng 100%. Sẵn sàng lưu mẫu phiếu!
              </div>
            ) : currentTotalWeight < 100 ? (
              <div className="text-xs text-amber-700 font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Chưa đủ 100%: Còn thiếu {(100 - currentTotalWeight).toFixed(1)}% trọng số. Nút lưu tạm thời bị khóa!
              </div>
            ) : (
              <div className="text-xs text-rose-700 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                Vượt quá 100%: Dư thừa {(currentTotalWeight - 100).toFixed(1)}% trọng số. Vui lòng hạ bớt tỷ lệ để mở khóa nút lưu!
              </div>
            )}
          </div>

          {/* DYNAMIC ITEMS ALLOCATION */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700">
                Danh sách tiêu chí đã chọn ({templateItemsDraft.length}):
              </span>

              <Select
                showSearch
                optionFilterProp="label"
                disabled={Boolean(editingTemplate && (editingTemplate._count?.evaluationForms ?? 0) > 0)}
                placeholder="+ Thêm tiêu chí vào mẫu phiếu"
                className="w-72"
                value={null}
                onChange={(critId) => handleAddCriterionToDraft(Number(critId))}
                options={criteria
                  .filter((c) => !templateItemsDraft.some((it) => it.criterionId === c.id))
                  .map((c) => ({
                    value: c.id,
                    label: `[${c.category}] ${c.name}`,
                  }))}
              />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {templateItemsDraft.map((item) => {
                const crit = criteria.find((c) => c.id === item.criterionId);
                const tmplLocked = Boolean(editingTemplate && (editingTemplate._count?.evaluationForms ?? 0) > 0);
                return (
                  <div
                    key={item.criterionId}
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 shadow-2xs gap-3"
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          crit?.category === 'KPI'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : crit?.category === 'NĂNG LỰC'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {crit?.category || 'TIÊU CHÍ'}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {crit?.name || `Tiêu chí #${item.criterionId}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-500 font-medium">Trọng số:</span>
                      <InputNumber
                        disabled={tmplLocked}
                        min={1}
                        max={100}
                        value={item.weight}
                        onChange={(val) => handleUpdateWeightInDraft(item.criterionId, Number(val))}
                        formatter={(val) => `${val}%`}
                        parser={(val) => Number(val?.replace('%', '') || 0)}
                        className="w-24"
                      />

                      <Button
                        type="text"
                        size="small"
                        disabled={tmplLocked}
                        icon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                        onClick={() => handleRemoveCriterionFromDraft(item.criterionId)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Form>
      </Modal>

      {/* ========================================================
          MODAL: XEM TRƯỚC (PREVIEW) MẪU PHIẾU ĐÁNH GIÁ (US-02.2)
          ======================================================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-indigo-900">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            Xem trước (Preview) giao diện mẫu phiếu đánh giá
          </div>
        }
        open={previewModalOpen}
        onCancel={() => setPreviewModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setPreviewModalOpen(false)} className="rounded-xl">
            Đóng xem trước
          </Button>,
        ]}
        width={880}
      >
        {previewTemplate && (
          <div className="space-y-6 my-2 print:p-0">
            {/* Header Mẫu phiếu Chuẩn */}
            <div className="p-5 bg-gradient-to-r from-slate-50 to-indigo-50/40 rounded-2xl border border-slate-200 text-center relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2 border-b border-slate-200/80 pb-2">
                <span className="font-bold text-slate-800">CÔNG TY CỔ PHẦN CÔNG NGHỆ DOANH NGHIỆP</span>
                <span>BIỂU MẪU ĐÁNH GIÁ HIỆU SUẤT NHÂN SỰ (PMS)</span>
              </div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight mt-1">{previewTemplate.name}</h2>
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs mt-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold text-slate-700 border border-slate-200">
                  Vị trí áp dụng: {previewTemplate.position.name} ({previewTemplate.position.code})
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold text-indigo-700 border border-slate-200">
                  Kỳ đánh giá: {activePeriodShortName}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                  Tổng tỷ lệ trọng số: 100%
                </span>
              </div>
            </div>

            {/* Criteria Table Preview */}
            <div className="overflow-x-auto rounded-xl border border-slate-300">
              <table className="w-full text-xs text-left border-collapse [&_th]:border-r [&_th]:border-slate-300 [&_th:last-child]:border-r-0 [&_td]:border-r [&_td]:border-slate-200 [&_td:last-child]:border-r-0">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                    <th className="p-2.5 w-12 text-center">STT</th>
                    <th className="p-2.5 text-center">Tiêu chí đánh giá chuẩn (Rubric)</th>
                    <th className="p-2.5 w-24 text-center">Trọng số</th>
                    <th className="p-2.5 w-32 text-center">Thang điểm (1 - 5)</th>
                    <th className="p-2.5 w-32 text-center">Tự đánh giá</th>
                    <th className="p-2.5 w-32 text-center">Quản lý chấm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewTemplate.items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5 text-center tabular-nums font-bold text-slate-600">{idx + 1}</td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                              item.criterion.category === 'KPI'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : item.criterion.category === 'NĂNG LỰC'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {item.criterion.category}
                          </span>
                          <span className="font-bold text-slate-800">{item.criterion.name}</span>
                        </div>
                        {item.criterion.description && (
                          <div className="text-[11.5px] text-slate-600 text-justify [text-align-last:left] leading-relaxed mt-0.5">
                            {item.criterion.description}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-center tabular-nums font-bold text-indigo-700 bg-indigo-50/30">
                        {item.weight}%
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="inline-flex gap-0.5 text-amber-400">
                          {'★'.repeat(5)}
                        </div>
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="h-7 rounded border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-500 text-[11px]">
                          [Điểm NV]
                        </div>
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="h-7 rounded border border-dashed border-blue-300 bg-blue-50/40 flex items-center justify-center text-blue-600 text-[11px]">
                          [Điểm MGR]
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold border-t border-slate-300 text-slate-900">
                    <td colSpan={2} className="p-2.5 text-right uppercase">
                      Tổng tỷ lệ trọng số:
                    </td>
                    <td className="p-2.5 text-center tabular-nums text-emerald-700 text-sm bg-emerald-50">
                      100.0%
                    </td>
                    <td colSpan={3} className="p-2.5 text-xs text-slate-600">
                      Quy đổi điểm tổng kết theo thang điểm A / B / C / D
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Signature Block Preview */}
            <div className="grid grid-cols-3 gap-4 pt-4 text-center text-xs text-slate-600">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-bold text-slate-800 mb-8">NHÂN VIÊN ĐƯỢC ĐÁNH GIÁ</div>
                <div className="text-[11px] text-slate-500 italic">(Ký và ghi rõ họ tên)</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-bold text-slate-800 mb-8">TRƯỞNG BỘ PHẬN DUYỆT</div>
                <div className="text-[11px] text-slate-500 italic">(Ký và ghi rõ họ tên)</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="font-bold text-slate-800 mb-8">HỘI ĐỒNG NHÂN SỰ (HR)</div>
                <div className="text-[11px] text-slate-500 italic">(Ký duyệt phát hành)</div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================
          MODAL: CHỈNH SỬA THANG ĐIỂM XẾP LOẠI (US-02.3)
          ======================================================== */}
      <Modal
        title={`Chỉnh sửa thang điểm xếp loại - Hạng ${editingScale?.grade}`}
        open={gradingModalOpen}
        onOk={handleSaveScale}
        onCancel={() => setGradingModalOpen(false)}
        confirmLoading={savingScale}
        okText="Lưu thang điểm"
        cancelText="Hủy"
      >
        <Form form={scaleForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="minScore"
              label="Điểm tối thiểu (Min Score)"
              rules={[{ required: true, message: 'Nhập điểm tối thiểu!' }]}
            >
              <InputNumber min={0} max={100} className="w-full" />
            </Form.Item>

            <Form.Item
              name="maxScore"
              label="Điểm tối đa (Max Score)"
              rules={[{ required: true, message: 'Nhập điểm tối đa!' }]}
            >
              <InputNumber min={0} max={100} className="w-full" />
            </Form.Item>
          </div>

          <Form.Item name="description" label="Mô tả tiêu chuẩn xếp loại">
            <Input.TextArea rows={3} placeholder="VD: Cá nhân xuất sắc hoàn thành vượt bậc mục tiêu đề ra..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ========================================================
          MODAL: TRA CỨU TIÊU CHÍ RUBRIC (DÀNH CHO EMPLOYEE & MANAGER)
          ======================================================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-indigo-900">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Tra cứu kho tiêu chí Rubric & Quy tắc xếp loại chuẩn
          </div>
        }
        open={rubricLookupOpen}
        onCancel={() => setRubricLookupOpen(false)}
        footer={[
          <Button key="close" onClick={() => setRubricLookupOpen(false)} className="rounded-xl">
            Đóng
          </Button>,
        ]}
        width={850}
      >
        <div className="space-y-4 my-2">
          <p className="text-xs text-slate-500">
            Xem danh mục các tiêu chí chuẩn theo 3 nhóm cốt lõi và bảng thang điểm xếp loại của công ty:
          </p>

          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {criteria.map((c) => {
              const bg = parseBehaviorGuide(c.behaviorGuide);
              return (
                <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          c.category === 'KPI'
                            ? 'bg-blue-100 text-blue-800'
                            : c.category === 'NĂNG LỰC'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.category}
                      </span>
                      <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                    </div>
                  </div>
                  {c.description && <div className="text-xs text-slate-500">{c.description}</div>}

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
                    <div className="p-2 rounded bg-rose-50 border border-rose-100">
                      <span className="font-bold text-rose-700 block">⭐ Mức 1</span>
                      <span className="text-slate-600 line-clamp-3">{bg.level1 || 'Chưa đạt'}</span>
                    </div>
                    <div className="p-2 rounded bg-amber-50 border border-amber-100">
                      <span className="font-bold text-amber-700 block">⭐⭐ Mức 2</span>
                      <span className="text-slate-600 line-clamp-3">{bg.level2 || 'Cần cải thiện'}</span>
                    </div>
                    <div className="p-2 rounded bg-blue-50 border border-blue-100">
                      <span className="font-bold text-blue-700 block">⭐⭐⭐ Mức 3</span>
                      <span className="text-slate-600 line-clamp-3">{bg.level3 || 'Đạt yêu cầu'}</span>
                    </div>
                    <div className="p-2 rounded bg-indigo-50 border border-indigo-100">
                      <span className="font-bold text-indigo-700 block">⭐⭐⭐⭐ Mức 4</span>
                      <span className="text-slate-600 line-clamp-3">{bg.level4 || 'Tốt'}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-50 border border-emerald-100">
                      <span className="font-bold text-emerald-700 block">⭐⭐⭐⭐⭐ Mức 5</span>
                      <span className="text-slate-600 line-clamp-3">{bg.level5 || 'Xuất sắc'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* ========================================================
          MODAL: KHỞI TẠO / CHỈNH SỬA KỲ ĐÁNH GIÁ (US-03.1)
          ======================================================== */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-slate-800">
            <Calendar className="w-5 h-5 text-indigo-600" />
            {editingPeriod ? 'Chỉnh sửa & Gia hạn kỳ đánh giá' : 'Khởi tạo kỳ đánh giá mới'}
          </div>
        }
        open={periodModalOpen}
        onOk={handleSavePeriod}
        onCancel={() => setPeriodModalOpen(false)}
        confirmLoading={savingPeriod}
        okText={editingPeriod ? 'Lưu thay đổi' : 'Khởi tạo kỳ'}
        cancelText="Hủy"
        width={680}
      >
        <div className="space-y-4 my-2">
          {/* Quick Presets Buttons (Only when creating new period) */}
          {!editingPeriod && (
            <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 space-y-2">
              <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                Mẫu thiết lập nhanh chu kỳ đánh giá chuẩn (Presets):
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="small"
                  className="rounded-lg text-xs font-medium"
                  onClick={() => handleApplyPeriodPreset('this_month')}
                >
                  📅 Tháng này
                </Button>
                <Button
                  size="small"
                  className="rounded-lg text-xs font-medium"
                  onClick={() => handleApplyPeriodPreset('next_month')}
                >
                  📅 Tháng tới
                </Button>
                <Button
                  size="small"
                  className="rounded-lg text-xs font-medium"
                  onClick={() => handleApplyPeriodPreset('this_quarter')}
                >
                  📊 Quý này
                </Button>
                <Button
                  size="small"
                  className="rounded-lg text-xs font-medium"
                  onClick={() => handleApplyPeriodPreset('half_year')}
                >
                  🌓 6 tháng (bán niên)
                </Button>
                <Button
                  size="small"
                  className="rounded-lg text-xs font-medium"
                  onClick={() => handleApplyPeriodPreset('full_year')}
                >
                  🌟 Tổng kết năm
                </Button>
              </div>
            </div>
          )}

          <Form form={periodForm} layout="vertical">
            <Form.Item
              name="name"
              label={<span className="text-xs font-bold text-slate-700">Tên kỳ đánh giá</span>}
              rules={[{ required: true, message: 'Vui lòng nhập tên kỳ đánh giá!' }]}
            >
              <Input
                placeholder="VD: Kỳ đánh giá hiệu suất Tháng 11/2026, Quý 4/2026..."
                className="h-10 rounded-xl text-sm"
              />
            </Form.Item>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
              <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Cấu hình 4 mốc thời hạn (Timeline):</span>
                <span className="text-[11px] text-indigo-600 font-normal">
                  Ràng buộc: Ngày mở &lt; Hạn tự chấm &lt; Hạn QL duyệt &le; Ngày kết thúc
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Form.Item
                  name="startDate"
                  label={<span className="text-xs font-semibold text-slate-600">1. Ngày mở kỳ (Start Date)</span>}
                  rules={[{ required: true, message: 'Chọn ngày mở kỳ!' }]}
                >
                  <Input type="date" className="h-10 rounded-xl text-xs tabular-nums" />
                </Form.Item>

                <Form.Item
                  name="selfReviewDeadline"
                  label={
                    <span className="text-xs font-semibold text-blue-700">
                      2. Hạn chót nhân viên tự đánh giá
                    </span>
                  }
                  rules={[{ required: true, message: 'Chọn hạn chót tự đánh giá!' }]}
                >
                  <Input type="date" className="h-10 rounded-xl text-xs tabular-nums border-blue-200" />
                </Form.Item>

                <Form.Item
                  name="managerReviewDeadline"
                  label={
                    <span className="text-xs font-semibold text-indigo-700">
                      3. Hạn chót trưởng bộ phận duyệt
                    </span>
                  }
                  rules={[{ required: true, message: 'Chọn hạn chót QL duyệt!' }]}
                >
                  <Input type="date" className="h-10 rounded-xl text-xs tabular-nums border-indigo-200" />
                </Form.Item>

                <Form.Item
                  name="endDate"
                  label={<span className="text-xs font-semibold text-slate-600">4. Ngày kết thúc kỳ (End Date)</span>}
                  rules={[{ required: true, message: 'Chọn ngày kết thúc!' }]}
                >
                  <Input type="date" className="h-10 rounded-xl text-xs tabular-nums" />
                </Form.Item>
              </div>

              <Form.Item
                name="goalDeadline"
                label={
                  <span className="text-xs font-semibold text-indigo-700">
                    Hạn đăng ký mục tiêu KPI đầu kỳ (tùy chọn)
                  </span>
                }
                className="mb-0"
              >
                <Input type="date" className="h-10 rounded-xl text-xs tabular-nums border-indigo-200" />
              </Form.Item>
            </div>

            <Form.Item
              name="status"
              label={<span className="text-xs font-bold text-slate-700">Trạng thái khởi tạo</span>}
              rules={[{ required: true, message: 'Chọn trạng thái!' }]}
            >
              <Select
                className="h-10 rounded-xl text-xs"
                options={[
                  { value: 'OPEN', label: 'Đang mở (OPEN) - Cho phép nhân sự bắt đầu làm bài' },
                  { value: 'DRAFT', label: 'Bản nháp (DRAFT) - Đang chuẩn bị, chưa mở phát động' },
                  ...(editingPeriod
                    ? [
                        {
                          value: 'REVIEWING',
                          label: 'Đang chấm điểm (REVIEWING) - Giai đoạn quản lý đánh giá',
                        },
                      ]
                    : []),
                ]}
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>

      {/* ========================================================
          DRAWER: DANH SÁCH NHÂN SỰ PHÒNG BAN (US-03.4)
          ======================================================== */}
      <Drawer
        title={
          selectedDeptStaffList ? (
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-600" />
              <div>
                <div className="font-bold text-slate-900 text-sm">
                  {selectedDeptStaffList.name} ({selectedDeptStaffList.code})
                </div>
                <div className="text-xs font-normal text-slate-500">
                  Trưởng phòng: <strong>{selectedDeptStaffList.headName}</strong> • {selectedDeptStaffList.totalStaff} nhân sự
                </div>
              </div>
            </div>
          ) : (
            'Danh sách tiến độ nhân sự phòng ban'
          )
        }
        placement="right"
        size={720}
        onClose={() => setDeptStaffDrawerOpen(false)}
        open={deptStaffDrawerOpen}
        extra={
          selectedDeptStaffList &&
          selectedPeriodId &&
          progressData?.period?.status !== 'CLOSED' && (
            <Popconfirm
              title={`Đôn đốc toàn bộ nhân sự chưa nộp phòng ${selectedDeptStaffList.name}?`}
              description="Hệ thống sẽ gửi thông báo nhắc nhở tới trưởng phòng và các nhân viên chưa nộp bài."
              okText="Đôn đốc"
              cancelText="Hủy"
              onConfirm={() => handleRemind(selectedPeriodId, selectedDeptStaffList.id)}
            >
              <Button
                type="primary"
                size="small"
                loading={remindingDeptId === selectedDeptStaffList.id}
                icon={<Bell className="w-3.5 h-3.5" />}
                className="rounded-lg bg-amber-500 text-xs font-semibold"
              >
                Đôn đốc phòng này
              </Button>
            </Popconfirm>
          )
        }
      >
        {selectedDeptStaffList && (
          <div className="space-y-4">
            {/* Quick Summary Cards */}
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
              <div>
                <div className="text-[11px] text-slate-600 font-bold uppercase">Chưa làm</div>
                <div className="tabular-nums font-black text-xl text-amber-600">
                  {selectedDeptStaffList.notStarted}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600 font-bold uppercase">Đã tự chấm</div>
                <div className="tabular-nums font-black text-xl text-blue-600">
                  {selectedDeptStaffList.selfSubmitted}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600 font-bold uppercase">QL đã chấm</div>
                <div className="tabular-nums font-black text-xl text-emerald-600">
                  {selectedDeptStaffList.managerReviewed}
                </div>
              </div>
            </div>

            {/* Staff Table */}
            <Table
              bordered
              dataSource={selectedDeptStaffList.staffList.map((s) => ({ ...s, key: s.id }))}
              pagination={{ pageSize: 10 }}
              size="small"
              columns={[
                {
                  title: 'Mã & Họ tên nhân sự',
                  key: 'staff',
                  render: (_: unknown, record: StaffProgressItem) => (
                    <div>
                      <div className="font-bold text-slate-800 text-[13.5px]">{record.fullName}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums mt-0.5">
                        <span className="font-bold text-blue-600 bg-blue-50 px-1.5 rounded border border-blue-200">
                          {record.code}
                        </span>
                        <span>{record.position}</span>
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Trạng thái nộp bài',
                  key: 'status',
                  align: 'center',
                  render: (_: unknown, record: StaffProgressItem) => {
                    const statusConfig: Record<string, { label: string; color: string }> = {
                      NOT_STARTED: { label: 'Chưa làm', color: 'default' },
                      DRAFT: { label: 'Đang soạn nháp', color: 'warning' },
                      SELF_SUBMITTED: { label: 'Đã tự chấm', color: 'processing' },
                      MANAGER_REVIEWED: { label: 'QL đã chấm', color: 'success' },
                      COMPLETED: { label: 'Hoàn tất', color: 'purple' },
                    };
                    const cfg = statusConfig[record.status] || { label: record.status, color: 'default' };
                    return (
                      <Tag color={cfg.color} className="text-xs font-semibold">
                        {cfg.label}
                      </Tag>
                    );
                  },
                },
                {
                  title: 'Điểm tự chấm',
                  dataIndex: 'selfTotalScore',
                  key: 'selfScore',
                  align: 'center',
                  render: (score: number | null) => (
                    <span className="tabular-nums font-semibold text-slate-700">
                      {score !== null ? `${score.toFixed(1)}` : '—'}
                    </span>
                  ),
                },
                {
                  title: 'Điểm QL',
                  dataIndex: 'managerTotalScore',
                  key: 'mgrScore',
                  align: 'center',
                  render: (score: number | null) => (
                    <span className="tabular-nums font-bold text-indigo-700">
                      {score !== null ? `${score.toFixed(1)}` : '—'}
                    </span>
                  ),
                },
                {
                  title: 'Xếp loại',
                  dataIndex: 'finalGrade',
                  key: 'grade',
                  align: 'center',
                  render: (grade: string | null) =>
                    grade ? (
                      <Tag color={grade === 'A' ? 'gold' : grade === 'B' ? 'blue' : grade === 'C' ? 'green' : 'red'}>
                        Hạng {grade}
                      </Tag>
                    ) : (
                      '—'
                    ),
                },
                {
                  title: 'Đôn đốc',
                  key: 'remind',
                  align: 'center',
                  render: (_: unknown, record: StaffProgressItem) => {
                    const isPending = record.status === 'NOT_STARTED' || record.status === 'DRAFT';
                    if (!isPending || !selectedPeriodId || progressData?.period?.status === 'CLOSED') {
                      return null;
                    }
                    return (
                      <Tooltip title={`Gửi đôn đốc riêng cho ${record.fullName}`}>
                        <Button
                          size="small"
                          type="text"
                          icon={<Bell className="w-3.5 h-3.5 text-amber-600" />}
                          onClick={() => handleRemind(selectedPeriodId, undefined, record.id)}
                          className="hover:bg-amber-50"
                        />
                      </Tooltip>
                    );
                  },
                },
              ]}
            />
          </div>
        )}
      </Drawer>

      {/* ================= MODAL NHÂN BẢN MẪU PHIẾU ================= */}
      <Modal
        title="Nhân bản mẫu phiếu đánh giá"
        open={Boolean(cloneSourceTemplate)}
        onOk={handleCloneTemplate}
        onCancel={() => setCloneSourceTemplate(null)}
        confirmLoading={cloningTemplate}
        okText="Tạo bản sao"
        cancelText="Hủy"
      >
        <Form form={cloneForm} layout="vertical" className="mt-4">
          <Form.Item
            name="name"
            label="Tên mẫu phiếu mới (*)"
            rules={[{ required: true, message: 'Vui lòng nhập tên mẫu phiếu mới!' }]}
          >
            <Input placeholder="VD: Mẫu đánh giá Chuyên viên Vận hành" />
          </Form.Item>
          <Form.Item
            name="positionId"
            label="Chức danh áp dụng (*)"
            rules={[{ required: true, message: 'Vui lòng chọn chức danh!' }]}
          >
            <Select
              placeholder="Chọn chức danh áp dụng"
              options={positions.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.code})`,
              }))}
            />
          </Form.Item>
          <Form.Item name="description" label="Mô tả (tùy chọn)">
            <Input.TextArea rows={2} placeholder="Mô tả phạm vi áp dụng..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ================= MODAL TỰ CẬP NHẬT SĐT CÁ NHÂN ================= */}
      <Modal
        title="Cập nhật số điện thoại liên hệ cá nhân"
        open={phoneModalOpen}
        onOk={handleUpdateOwnPhone}
        onCancel={() => setPhoneModalOpen(false)}
        confirmLoading={savingPhone}
        okText="Lưu số điện thoại"
        cancelText="Hủy"
        width={420}
      >
        <div className="space-y-3 mt-3">
          <div className="text-xs text-slate-600">
            Cập nhật số điện thoại liên hệ cho hồ sơ <strong>{session?.fullName}</strong>:
          </div>
          <Input
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Nhập số điện thoại (VD: 0912345678)"
            className="tabular-nums"
          />
        </div>
      </Modal>

      {/* ================= MODAL XÁC NHẬN MẪU DỰ PHÒNG KHI PHÁT HÀNH PHIẾU ================= */}
      <Modal
        title="Xác nhận phát hành cho chức danh chưa có mẫu riêng"
        open={Boolean(publishFallbackModal)}
        onCancel={() => setPublishFallbackModal(null)}
        confirmLoading={publishingForms}
        okText="Xác nhận phát hành phiếu"
        cancelText="Hủy để tạo mẫu riêng"
        onOk={() => {
          if (!publishFallbackModal) return;
          if (publishFallbackMode === 'FALLBACK') {
            if (!selectedFallbackTemplateId) {
              message.warning('Vui lòng chọn mẫu phiếu dự phòng!');
              return;
            }
            void handlePublishForms(publishFallbackModal.periodId, {
              fallbackTemplateId: selectedFallbackTemplateId,
            });
          } else {
            void handlePublishForms(publishFallbackModal.periodId, {
              missingPolicy: 'SKIP',
            });
          }
        }}
        width={560}
        destroyOnHidden
      >
        {publishFallbackModal && (
          <div className="space-y-4 mt-3 text-xs text-slate-700">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1.5">
              <div className="font-bold">
                Các chức danh sau hiện chưa được thiết lập mẫu phiếu đánh giá riêng:
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                {publishFallbackModal.missingPositions.map((m) => (
                  <li key={m.positionId}>
                    <strong>{m.positionName}</strong> ({m.employeeCount} nhân sự đang hoạt động)
                  </li>
                ))}
              </ul>
            </div>

            <Radio.Group
              value={publishFallbackMode}
              onChange={(e) => setPublishFallbackMode(e.target.value)}
              className="flex flex-col gap-3 w-full"
            >
              <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                <Radio value="FALLBACK">
                  <span className="font-semibold text-slate-800 text-xs">
                    Áp dụng mẫu phiếu dự phòng do HR chỉ định cho các chức danh trên
                  </span>
                </Radio>
                {publishFallbackMode === 'FALLBACK' && (
                  <div className="pl-6">
                    <Select
                      className="w-full"
                      value={selectedFallbackTemplateId}
                      onChange={(val) => setSelectedFallbackTemplateId(val)}
                      placeholder="Chọn mẫu phiếu dự phòng..."
                      options={publishFallbackModal.availableTemplates.map((t) => ({
                        value: t.id,
                        label: t.name,
                      }))}
                    />
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <Radio value="SKIP">
                  <span className="font-semibold text-slate-800 text-xs">
                    Bỏ qua các chức danh chưa có mẫu riêng (chỉ phát hành cho vị trí đã có mẫu)
                  </span>
                </Radio>
              </div>
            </Radio.Group>
          </div>
        )}
      </Modal>

      {/* ================= MODAL BẢNG KPI CÓ SẴN (HR TOÀN CÔNG TY) ================= */}
      <Modal
        open={hrCatalogModalOpen}
        onCancel={() => setHrCatalogModalOpen(false)}
        footer={null}
        width={1160}
        destroyOnHidden
        title={null}
      >
        <div className="pt-2">
          <GoalCatalogSection
            role="HR"
            periods={periods}
            selectedPeriodId={selectedPeriodId}
            onSelectPeriod={(pid) => setSelectedPeriodId(pid)}
          />
        </div>
      </Modal>

      {/* ================= FOOTER ================= */}
      <footer className="text-center text-xs text-slate-500 pt-6 pb-24 border-t border-slate-200/80 bg-white/40">
        Hệ thống quản lý hiệu suất & Đánh giá xếp loại nhân sự (PMS Enterprise) • Bản quyền © 2026
      </footer>
    </div>
  );
}
