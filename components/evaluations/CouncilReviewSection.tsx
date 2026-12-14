'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Drawer,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  FileText,
  History,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  formatFileSize,
  FORM_STATUS_CONFIG,
  resolveGradeClient,
  REWARD_TYPE_CONFIG,
  type CouncilAnalyticsData,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';
import CouncilAnalyticsDashboard from './CouncilAnalyticsDashboard';
import CouncilHeadEvaluationDrawer from './CouncilHeadEvaluationDrawer';
import AppealResolutionWorkspace from './AppealResolutionWorkspace';
import DirectCommentButton from '@/components/comments/DirectCommentButton';

interface PeriodOption {
  id: number;
  name: string;
  status: string;
  gradeAQuota?: number;
}

interface DepartmentOption {
  id: number;
  name: string;
  code: string;
}

interface CouncilReviewSectionProps {
  periods: PeriodOption[];
  departments: DepartmentOption[];
  selectedPeriodId: number | null;
  onSelectPeriod: (periodId: number) => void;
  onDataChanged: () => Promise<void>;
}

interface FlattenedRewardRow {
  proposalId: number;
  formId: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  positionName: string;
  effectiveScore: number | null;
  effectiveGrade: string | null;
  formStatus: string;
  type: RewardType | string;
  reason: string;
  status: string;
}

const EMPTY_ANALYTICS: CouncilAnalyticsData = {
  gradeAQuota: 20,
  totalForms: 0,
  scoredForms: 0,
  companyAvgScore: null,
  companyGradeARate: 0,
  isCompanyOverQuotaA: false,
  gradeDistribution: [],
  scoreBuckets: [],
  departmentStats: [],
  overQuotaDepartments: [],
  headsSummary: { totalHeads: 0, headsScored: 0, headsCompleted: 0 },
};

function isHeadRecord(form: EvaluationFormRecord) {
  if (form.employee.user?.role?.name === 'HR') return false;
  return (
    form.employee.position?.code === 'HEAD' ||
    form.employee.user?.role?.name === 'MANAGER'
  );
}

export default function CouncilReviewSection({
  periods,
  departments,
  selectedPeriodId,
  onSelectPeriod,
  onDataChanged,
}: CouncilReviewSectionProps) {
  const { message } = App.useApp();

  const [subTab, setSubTab] = useState<'dashboard' | 'calibration' | 'heads' | 'rewards' | 'appeals'>('dashboard');
  const [pendingAppealCount, setPendingAppealCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activePeriodInfo, setActivePeriodInfo] = useState<PeriodOption | null>(null);
  const [allForms, setAllForms] = useState<EvaluationFormRecord[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [analytics, setAnalytics] = useState<CouncilAnalyticsData>(EMPTY_ANALYTICS);
  const [summary, setSummary] = useState({
    total: 0,
    notStarted: 0,
    selfSubmitted: 0,
    managerReviewed: 0,
    completed: 0,
    withProposals: 0,
    pendingRewards: 0,
    headsTotal: 0,
    headsCompleted: 0,
  });

  // Filters for Calibration Tab
  const [searchText, setSearchText] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');

  // Inline Bell-curve Quick Calibration
  const [inlineCalibrate, setInlineCalibrate] = useState(false);
  const [inlineEdits, setInlineEdits] = useState<
    Record<number, { finalScore: number; finalGrade: string }>
  >({});
  const [savingInlineId, setSavingInlineId] = useState<number | null>(null);

  // Filters for Heads Tab
  const [headSearch, setHeadSearch] = useState('');
  const [headStatusFilter, setHeadStatusFilter] = useState('ALL');
  const [activeHeadForm, setActiveHeadForm] = useState<EvaluationFormRecord | null>(null);

  // Filters & Selection for Rewards Tab
  const [rewardTypeFilter, setRewardTypeFilter] = useState('ALL');
  const [rewardStatusFilter, setRewardStatusFilter] = useState('ALL');
  const [selectedRewardIds, setSelectedRewardIds] = useState<React.Key[]>([]);
  const [savingRewards, setSavingRewards] = useState(false);

  // Standard Review Drawer (Employee forms)
  const [activeForm, setActiveForm] = useState<EvaluationFormRecord | null>(null);
  const [finalScore, setFinalScore] = useState<number>(0);
  const [finalGrade, setFinalGrade] = useState<string>('C');
  const [councilNote, setCouncilNote] = useState('');
  const [rewardDecisions, setRewardDecisions] = useState<Record<number, 'APPROVED' | 'REJECTED'>>({});
  const [submitting, setSubmitting] = useState(false);

  // Period Quota & Finalize Period Modal + Excel Export
  const [savingQuota, setSavingQuota] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [pendingRewardAction, setPendingRewardAction] = useState<'APPROVE_ALL' | 'KEEP' | 'REJECT_ALL'>('APPROVE_ALL');
  const [confirmOverQuota, setConfirmOverQuota] = useState(false);
  const [confirmIncomplete, setConfirmIncomplete] = useState(false);
  const [periodPendingAppeals, setPeriodPendingAppeals] = useState(0);
  const [finalizingPeriod, setFinalizingPeriod] = useState(false);

  const fetchCouncilForms = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedPeriodId) params.set('periodId', String(selectedPeriodId));
      const res = await fetch(`/api/evaluations?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setActivePeriodInfo(data.period || null);
        setAllForms(data.forms || []);
        setGradingScales(data.gradingScales || []);
        if (data.summary) setSummary(data.summary);
        if (data.analytics) setAnalytics(data.analytics);
      } else {
        message.error(data.error || 'Lỗi tải dữ liệu hội đồng nhân sự');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi tải dữ liệu hội đồng');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId, message]);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (selectedPeriodId) params.set('periodId', String(selectedPeriodId));

    fetch(`/api/evaluations?${params.toString()}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setActivePeriodInfo(data.period || null);
          setAllForms(data.forms || []);
          setGradingScales(data.gradingScales || []);
          if (data.summary) setSummary(data.summary);
          if (data.analytics) setAnalytics(data.analytics);
        } else {
          message.error(data.error || 'Lỗi tải danh sách phiếu hội đồng');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối máy chủ khi tải dữ liệu hội đồng');
      });
    return () => {
      ignore = true;
    };
  }, [selectedPeriodId, message]);

  useEffect(() => {
    let ignore = false;
    fetch('/api/evaluations/feedbacks?periodId=ALL')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data?.counts) {
          setPendingAppealCount(data.counts.pending || 0);
        }
      })
      .catch(() => {
        // Silent background badge count fetch
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    const pid = activePeriodInfo?.id ?? selectedPeriodId;
    if (!pid) return;
    fetch(`/api/evaluations/feedbacks?periodId=${pid}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data?.counts) {
          setPeriodPendingAppeals(data.counts.pending || 0);
        }
      })
      .catch(() => {
        // Silent background period appeal count fetch
      });
    return () => {
      ignore = true;
    };
  }, [activePeriodInfo?.id, selectedPeriodId, allForms]);

  const effectivePeriod = activePeriodInfo || periods.find((p) => p.id === selectedPeriodId) || null;
  const isPeriodClosed = effectivePeriod?.status === 'CLOSED';

  const getEffectiveScoreGrade = useCallback(
    (f: EvaluationFormRecord) => {
      const score = f.finalScore ?? f.managerTotalScore ?? null;
      const grade =
        f.finalGrade ||
        (score !== null ? resolveGradeClient(score, gradingScales)?.grade || null : null);
      return { score, grade };
    },
    [gradingScales]
  );

  // Rank forms by effective score across the period
  const rankMap = useMemo(() => {
    const scored = allForms
      .map((f) => ({ id: f.id, score: f.finalScore ?? f.managerTotalScore ?? null }))
      .filter((x): x is { id: number; score: number } => x.score !== null)
      .sort((a, b) => b.score - a.score);

    const map = new Map<number, number>();
    scored.forEach((item, idx) => {
      map.set(item.id, idx + 1);
    });
    return map;
  }, [allForms]);

  const filteredCalibrationForms = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return allForms
      .filter((f) => {
        if (deptFilter !== 'all' && String(f.employee.department?.id) !== deptFilter) {
          return false;
        }
        if (statusFilter !== 'ALL' && f.status !== statusFilter) {
          return false;
        }
        if (gradeFilter !== 'ALL') {
          const { grade } = getEffectiveScoreGrade(f);
          if (gradeFilter === 'UNGRADED') {
            if (grade !== null) return false;
          } else if (grade !== gradeFilter) {
            return false;
          }
        }
        if (kw) {
          const hit =
            f.employee.fullName.toLowerCase().includes(kw) ||
            f.employee.code.toLowerCase().includes(kw) ||
            f.employee.email.toLowerCase().includes(kw);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sa = a.finalScore ?? a.managerTotalScore ?? -1;
        const sb = b.finalScore ?? b.managerTotalScore ?? -1;
        return sb - sa || a.employee.code.localeCompare(b.employee.code);
      });
  }, [allForms, deptFilter, statusFilter, gradeFilter, searchText, getEffectiveScoreGrade]);

  const headForms = useMemo(() => {
    const kw = headSearch.trim().toLowerCase();
    return allForms
      .filter((f) => isHeadRecord(f))
      .filter((f) => {
        if (headStatusFilter !== 'ALL' && f.status !== headStatusFilter) return false;
        if (kw) {
          return (
            f.employee.fullName.toLowerCase().includes(kw) ||
            f.employee.code.toLowerCase().includes(kw) ||
            (f.employee.department?.name || '').toLowerCase().includes(kw)
          );
        }
        return true;
      })
      .sort((a, b) => a.employee.code.localeCompare(b.employee.code));
  }, [allForms, headSearch, headStatusFilter]);

  const rewardRows = useMemo<FlattenedRewardRow[]>(() => {
    const rows: FlattenedRewardRow[] = [];
    for (const f of allForms) {
      const { score, grade } = getEffectiveScoreGrade(f);
      for (const rp of f.rewardProposals || []) {
        if (rewardTypeFilter !== 'ALL' && rp.type !== rewardTypeFilter) continue;
        if (rewardStatusFilter !== 'ALL' && rp.status !== rewardStatusFilter) continue;
        rows.push({
          proposalId: rp.id,
          formId: f.id,
          employeeCode: f.employee.code,
          employeeName: f.employee.fullName,
          departmentName: f.employee.department?.name || '—',
          positionName: f.employee.position?.name || '—',
          effectiveScore: score,
          effectiveGrade: grade,
          formStatus: f.status,
          type: rp.type,
          reason: rp.reason || '',
          status: rp.status,
        });
      }
    }
    return rows;
  }, [allForms, rewardTypeFilter, rewardStatusFilter, getEffectiveScoreGrade]);

  const openCouncilDrawer = (form: EvaluationFormRecord) => {
    setActiveForm(form);
    const defaultScore =
      form.finalScore ?? form.managerTotalScore ?? form.selfTotalScore ?? 0;
    setFinalScore(defaultScore);
    const autoGrade =
      form.finalGrade || resolveGradeClient(defaultScore, gradingScales)?.grade || 'C';
    setFinalGrade(autoGrade);
    setCouncilNote(form.councilNote || '');

    const decMap: Record<number, 'APPROVED' | 'REJECTED'> = {};
    for (const p of form.rewardProposals || []) {
      decMap[p.id] = p.status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    }
    setRewardDecisions(decMap);
  };

  const handleFinalScoreChange = (val: number | null) => {
    const score = typeof val === 'number' && Number.isFinite(val) ? val : 0;
    setFinalScore(score);
    const resolved = resolveGradeClient(score, gradingScales);
    if (resolved) setFinalGrade(resolved.grade);
  };

  const handleCouncilApprove = async () => {
    if (!activeForm) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/evaluations/${activeForm.id}/council-approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COMPLETE',
          finalScore,
          finalGrade,
          councilNote: councilNote.trim(),
          rewardDecisions: (activeForm.rewardProposals || []).map((p) => ({
            id: p.id,
            status: rewardDecisions[p.id] || 'APPROVED',
          })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setActiveForm(null);
        await fetchCouncilForms();
        void onDataChanged();
      } else {
        message.error(data.error || 'Lỗi chốt kết quả đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối khi chốt kết quả');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveInlineCalibration = async (record: EvaluationFormRecord) => {
    const draft = inlineEdits[record.id];
    const currentEff = getEffectiveScoreGrade(record);
    const scoreToSave = draft ? draft.finalScore : currentEff.score ?? 0;
    const gradeToSave = draft ? draft.finalGrade : currentEff.grade ?? 'C';

    setSavingInlineId(record.id);
    try {
      const res = await fetch(`/api/evaluations/${record.id}/council-approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CALIBRATE',
          finalScore: scoreToSave,
          finalGrade: gradeToSave,
          councilNote: record.councilNote || `Hội đồng cân chỉnh Bell-curve (${scoreToSave}/100 - hạng ${gradeToSave})`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setInlineEdits((prev) => {
          const next = { ...prev };
          delete next[record.id];
          return next;
        });
        await fetchCouncilForms();
      } else {
        message.error(data.error || 'Không thể lưu cân chỉnh');
      }
    } catch {
      message.error('Lỗi kết nối khi lưu cân chỉnh');
    } finally {
      setSavingInlineId(null);
    }
  };

  const handleSaveQuota = async (quota: number) => {
    const targetPid = effectivePeriod?.id;
    if (!targetPid) return;
    setSavingQuota(true);
    try {
      const res = await fetch('/api/evaluations/quota', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: targetPid, gradeAQuota: quota }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await fetchCouncilForms();
      } else {
        message.error(data.error || 'Không thể cập nhật hạn mức loại A');
      }
    } catch {
      message.error('Lỗi kết nối khi lưu hạn mức loại A');
    } finally {
      setSavingQuota(false);
    }
  };

  const handleBatchRewardDecisions = async (
    decisions: Array<{ id: number; status: 'APPROVED' | 'REJECTED' }>
  ) => {
    const targetPid = effectivePeriod?.id;
    if (!targetPid || decisions.length === 0) return;
    setSavingRewards(true);
    try {
      const res = await fetch('/api/evaluations/rewards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: targetPid, decisions }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setSelectedRewardIds([]);
        await fetchCouncilForms();
      } else {
        message.error(data.error || 'Không thể cập nhật quyết định đãi ngộ');
      }
    } catch {
      message.error('Lỗi kết nối khi xử lý đãi ngộ');
    } finally {
      setSavingRewards(false);
    }
  };

  const handleExportExcel = async () => {
    const targetPid = effectivePeriod?.id;
    if (!targetPid) {
      message.warning('Chưa chọn kỳ đánh giá để xuất báo cáo!');
      return;
    }
    setExportingExcel(true);
    try {
      const res = await fetch(`/api/evaluations/export?periodId=${targetPid}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        message.error(err.error || 'Không thể xuất báo cáo Excel');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BaoCao_DanhGia_XepLoai_PMS_Ky_${targetPid}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      message.success('Đã tải báo cáo tổng hợp Excel (.xlsx) thành công!');
    } catch {
      message.error('Lỗi kết nối khi xuất báo cáo Excel');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleFinalizePeriod = async () => {
    const targetPid = effectivePeriod?.id;
    if (!targetPid) return;
    if (periodPendingAppeals > 0) {
      message.warning(`Còn ${periodPendingAppeals} yêu cầu phúc khảo đang chờ xử lý, chưa thể đóng kỳ!`);
      return;
    }
    if (incompleteForFinalizeCount > 0 && !confirmIncomplete) {
      message.warning(`Vui lòng xác nhận ngoại lệ chốt sớm với ${incompleteForFinalizeCount} phiếu chưa hoàn tất!`);
      return;
    }
    if (analytics.overQuotaDepartments.length > 0 && !confirmOverQuota) {
      message.warning('Vui lòng cân chỉnh hết phòng vượt hạn mức loại A hoặc tick xác nhận ngoại lệ!');
      return;
    }

    setFinalizingPeriod(true);
    try {
      const res = await fetch('/api/evaluations/finalize-period', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: targetPid,
          pendingRewardAction,
          allowOverQuota: confirmOverQuota,
          allowIncomplete: confirmIncomplete,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setFinalizeModalOpen(false);
        await fetchCouncilForms();
        await onDataChanged();
      } else {
        message.error(data.error || 'Không thể phê duyệt chốt sổ kỳ đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối khi chốt sổ kỳ đánh giá');
    } finally {
      setFinalizingPeriod(false);
    }
  };

  const canApproveActiveForm = useMemo(() => {
    if (!activeForm || activeForm.period.status === 'CLOSED' || activeForm.period.status === 'DRAFT') {
      return false;
    }
    return (
      activeForm.status === 'MANAGER_REVIEWED' ||
      activeForm.status === 'COMPLETED' ||
      ((activeForm.employee.managerId === null || isHeadRecord(activeForm)) &&
        activeForm.status === 'SELF_SUBMITTED')
    );
  }, [activeForm]);

  const finalizeReadyCount = useMemo(
    () =>
      allForms.filter(
        (f) =>
          f.status === 'MANAGER_REVIEWED' ||
          ((f.employee.managerId === null || isHeadRecord(f)) && f.status === 'SELF_SUBMITTED')
      ).length,
    [allForms]
  );

  const incompleteForFinalizeCount = allForms.filter(
    (f) =>
      f.status !== 'COMPLETED' &&
      f.status !== 'MANAGER_REVIEWED' &&
      !((f.employee.managerId === null || isHeadRecord(f)) && f.status === 'SELF_SUBMITTED')
  ).length;

  const columns: ColumnsType<EvaluationFormRecord> = [
    {
      title: 'Hạng',
      key: 'rank',
      width: 68,
      align: 'center',
      render: (_: unknown, record) => {
        const rank = rankMap.get(record.id);
        return rank ? (
          <span className="tabular-nums font-bold text-xs text-slate-700">#{rank}</span>
        ) : (
          <span className="text-slate-500">—</span>
        );
      },
    },
    {
      title: 'Mã NV',
      dataIndex: ['employee', 'code'],
      key: 'code',
      width: 92,
      align: 'center',
      render: (code: string) => (
        <span className="tabular-nums font-bold text-[13px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
          {code}
        </span>
      ),
    },
    {
      title: 'Nhân sự & Phòng ban',
      key: 'employee',
      width: 245,
      render: (_, record) => (
        <div className="text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-900 text-[13.5px]">
              {record.employee.fullName}
            </span>
            {isHeadRecord(record) && (
              <Tag color="gold" className="m-0 text-[10px] font-bold">
                Trưởng BP
              </Tag>
            )}
          </div>
          <div className="text-xs text-slate-600">
            {record.employee.department?.name} • {record.employee.position?.name}
          </div>
          {record.employee.manager && (
            <div className="text-[11.5px] text-slate-500">
              QL: {record.employee.manager.fullName}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 160,
      align: 'center',
      render: (status: string) => {
        const cfg = FORM_STATUS_CONFIG[status] || { label: status, tagColor: 'default' };
        return (
          <Tag color={cfg.tagColor} className="m-0 font-semibold rounded-full px-2.5">
            {cfg.label}
          </Tag>
        );
      },
    },
    {
      title: 'Tự chấm',
      dataIndex: 'selfTotalScore',
      key: 'selfTotalScore',
      width: 85,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-medium text-slate-700">{s !== null ? `${s}` : '—'}</span>
      ),
    },
    {
      title: 'QL chấm',
      dataIndex: 'managerTotalScore',
      key: 'managerTotalScore',
      width: 88,
      align: 'center',
      render: (s: number | null, record) => {
        const diff =
          s !== null && record.selfTotalScore !== null
            ? Math.round((s - record.selfTotalScore) * 10) / 10
            : null;
        return (
          <div className="space-y-0.5">
            <div className="tabular-nums font-bold text-indigo-700">{s !== null ? `${s}` : '—'}</div>
            {diff !== null && Math.abs(diff) >= 15 && (
              <div className="text-[10px] tabular-nums font-semibold text-amber-700">
                Lệch {diff > 0 ? `+${diff}` : diff}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Chung cuộc',
      dataIndex: 'finalScore',
      key: 'finalScore',
      width: 112,
      align: 'center',
      render: (s: number | null, record) => {
        const canCalibrateRow =
          inlineCalibrate &&
          !isPeriodClosed &&
          (record.status === 'MANAGER_REVIEWED' ||
            record.status === 'COMPLETED' ||
            ((record.employee.managerId === null || isHeadRecord(record)) &&
              record.status === 'SELF_SUBMITTED'));

        if (canCalibrateRow) {
          const eff = getEffectiveScoreGrade(record);
          const draft = inlineEdits[record.id];
          const val = draft ? draft.finalScore : eff.score ?? 0;
          return (
            <InputNumber
              size="small"
              min={0}
              max={100}
              step={0.5}
              value={val}
              onChange={(nextVal) => {
                const scoreNum = typeof nextVal === 'number' && Number.isFinite(nextVal) ? nextVal : 0;
                const matched = resolveGradeClient(scoreNum, gradingScales);
                setInlineEdits((prev) => ({
                  ...prev,
                  [record.id]: {
                    finalScore: scoreNum,
                    finalGrade: matched?.grade || draft?.finalGrade || eff.grade || 'C',
                  },
                }));
              }}
              className="w-20 tabular-nums font-bold"
            />
          );
        }

        const displayScore = s ?? record.managerTotalScore;
        return (
          <span className="tabular-nums font-black text-slate-900">
            {displayScore !== null ? `${displayScore}/100` : '—'}
          </span>
        );
      },
    },
    {
      title: 'Xếp loại',
      dataIndex: 'finalGrade',
      key: 'finalGrade',
      width: 108,
      align: 'center',
      render: (_: string | null, record) => {
        const canCalibrateRow =
          inlineCalibrate &&
          !isPeriodClosed &&
          (record.status === 'MANAGER_REVIEWED' ||
            record.status === 'COMPLETED' ||
            ((record.employee.managerId === null || isHeadRecord(record)) &&
              record.status === 'SELF_SUBMITTED'));

        const eff = getEffectiveScoreGrade(record);
        if (canCalibrateRow) {
          const draft = inlineEdits[record.id];
          const val = draft ? draft.finalGrade : eff.grade || 'C';
          return (
            <Select
              size="small"
              value={val}
              onChange={(nextGrade) =>
                setInlineEdits((prev) => ({
                  ...prev,
                  [record.id]: {
                    finalScore: draft?.finalScore ?? eff.score ?? 0,
                    finalGrade: nextGrade,
                  },
                }))
              }
              className="w-24"
              options={gradingScales.map((g) => ({ value: g.grade, label: `Hạng ${g.grade}` }))}
            />
          );
        }

        const grade = eff.grade;
        return grade ? (
          <Tag
            color={grade === 'A' ? 'green' : grade === 'B' ? 'blue' : grade === 'C' ? 'gold' : 'red'}
            className="m-0 font-black"
          >
            Hạng {grade}
          </Tag>
        ) : (
          <span className="text-slate-500">—</span>
        );
      },
    },
    {
      title: 'Đề xuất đãi ngộ',
      key: 'rewards',
      width: 165,
      align: 'center',
      render: (_, record) => {
        const list = record.rewardProposals || [];
        if (list.length === 0) return <span className="text-xs text-slate-500">Không có</span>;
        return (
          <div className="flex flex-wrap justify-center gap-1">
            {list.map((p) => {
              const cfg = REWARD_TYPE_CONFIG[p.type as RewardType];
              const color =
                p.status === 'APPROVED' ? 'green' : p.status === 'REJECTED' ? 'red' : cfg?.color || 'default';
              return (
                <Tag key={p.id} color={color} className="m-0 text-[11px] font-semibold">
                  {cfg?.label || p.type}
                </Tag>
              );
            })}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: inlineCalibrate ? 175 : 142,
      fixed: 'right',
      align: 'center',
      render: (_, record) => {
        const hasDraft = Boolean(inlineEdits[record.id]);
        return (
          <Space size={4}>
            {inlineCalibrate && hasDraft && !isPeriodClosed && (
              <Button
                size="small"
                type="primary"
                icon={<Save className="w-3 h-3" />}
                loading={savingInlineId === record.id}
                onClick={() => handleSaveInlineCalibration(record)}
                className="rounded-lg bg-emerald-600 text-xs font-semibold"
              >
                Lưu
              </Button>
            )}
            <Button
              size="small"
              type={record.status === 'MANAGER_REVIEWED' ? 'primary' : 'default'}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
              onClick={() =>
                isHeadRecord(record) ? setActiveHeadForm(record) : openCouncilDrawer(record)
              }
              className={`rounded-lg text-xs font-semibold ${
                record.status === 'MANAGER_REVIEWED' ? 'bg-indigo-600' : ''
              }`}
            >
              {record.status === 'MANAGER_REVIEWED' ? 'Duyệt & Chốt' : 'Xem / Hiệu chỉnh'}
            </Button>
          </Space>
        );
      },
    },
  ];

  const headColumns: ColumnsType<EvaluationFormRecord> = [
    {
      title: 'Mã NV',
      dataIndex: ['employee', 'code'],
      key: 'code',
      width: 94,
      align: 'center',
      render: (code: string) => (
        <span className="tabular-nums font-bold text-[13px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
          {code}
        </span>
      ),
    },
    {
      title: 'Trưởng bộ phận & Phòng ban phụ trách',
      key: 'head',
      width: 280,
      render: (_: unknown, record) => (
        <div className="text-left">
          <div className="font-bold text-slate-900 text-[13.5px]">{record.employee.fullName}</div>
          <div className="text-xs text-slate-600">
            {record.employee.department?.name} • {record.employee.position?.name}
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 165,
      align: 'center',
      render: (status: string) => {
        const cfg = FORM_STATUS_CONFIG[status] || { label: status, tagColor: 'default' };
        return (
          <Tag color={cfg.tagColor} className="m-0 font-semibold rounded-full px-2.5">
            {cfg.label}
          </Tag>
        );
      },
    },
    {
      title: 'Tự chấm',
      dataIndex: 'selfTotalScore',
      key: 'selfTotalScore',
      width: 90,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-medium text-slate-700">{s !== null ? `${s}` : '—'}</span>
      ),
    },
    {
      title: 'Hội đồng chấm',
      dataIndex: 'managerTotalScore',
      key: 'managerTotalScore',
      width: 112,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-bold text-indigo-700">{s !== null ? `${s}` : '—'}</span>
      ),
    },
    {
      title: 'Chung cuộc',
      key: 'finalScore',
      width: 105,
      align: 'center',
      render: (_: unknown, record) => {
        const eff = getEffectiveScoreGrade(record);
        return (
          <span className="tabular-nums font-black text-slate-900">
            {eff.score !== null ? `${eff.score}/100` : '—'}
          </span>
        );
      },
    },
    {
      title: 'Xếp loại',
      key: 'grade',
      width: 96,
      align: 'center',
      render: (_: unknown, record) => {
        const eff = getEffectiveScoreGrade(record);
        return eff.grade ? (
          <Tag
            color={
              eff.grade === 'A'
                ? 'green'
                : eff.grade === 'B'
                ? 'blue'
                : eff.grade === 'C'
                ? 'gold'
                : 'red'
            }
            className="m-0 font-black"
          >
            Hạng {eff.grade}
          </Tag>
        ) : (
          <span className="text-slate-500">—</span>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 165,
      fixed: 'right',
      align: 'center',
      render: (_: unknown, record) => (
        <Button
          size="small"
          type={record.status !== 'COMPLETED' ? 'primary' : 'default'}
          icon={<Crown className="w-3.5 h-3.5" />}
          onClick={() => setActiveHeadForm(record)}
          className={`rounded-lg text-xs font-semibold ${
            record.status !== 'COMPLETED' ? 'bg-indigo-600' : ''
          }`}
        >
          {record.status === 'COMPLETED' ? 'Xem / Hiệu chỉnh' : 'Chấm điểm & Xếp loại'}
        </Button>
      ),
    },
  ];

  const rewardColumns: ColumnsType<FlattenedRewardRow> = [
    {
      title: 'Mã NV',
      dataIndex: 'employeeCode',
      key: 'employeeCode',
      width: 92,
      align: 'center',
      render: (code: string) => (
        <span className="tabular-nums font-bold text-blue-700 text-xs">{code}</span>
      ),
    },
    {
      title: 'Nhân sự & Phòng ban',
      key: 'emp',
      width: 210,
      render: (_: unknown, r) => (
        <div className="text-left">
          <div className="font-bold text-xs text-slate-900">{r.employeeName}</div>
          <div className="text-[11px] text-slate-600">
            {r.departmentName} • {r.positionName}
          </div>
        </div>
      ),
    },
    {
      title: 'Điểm / hạng',
      key: 'score',
      width: 100,
      align: 'center',
      render: (_: unknown, r) => (
        <div className="space-y-0.5">
          <div className="tabular-nums font-bold text-xs text-slate-900">
            {r.effectiveScore !== null ? `${r.effectiveScore}/100` : '—'}
          </div>
          {r.effectiveGrade && (
            <Tag
              color={
                r.effectiveGrade === 'A'
                  ? 'green'
                  : r.effectiveGrade === 'B'
                  ? 'blue'
                  : r.effectiveGrade === 'C'
                  ? 'gold'
                  : 'red'
              }
              className="m-0 text-[10px] font-bold"
            >
              Hạng {r.effectiveGrade}
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Loại đãi ngộ',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      align: 'center',
      render: (type: string) => {
        const cfg = REWARD_TYPE_CONFIG[type as RewardType];
        return (
          <Tag color={cfg?.color || 'default'} className="m-0 font-bold">
            {cfg?.label || type}
          </Tag>
        );
      },
    },
    {
      title: 'Lý do đề xuất của quản lý',
      dataIndex: 'reason',
      key: 'reason',
      render: (val: string) => (
        <div className="text-xs text-slate-700 text-left leading-relaxed">
          {val || 'Không ghi lý do'}
        </div>
      ),
    },
    {
      title: 'Quyết định',
      dataIndex: 'status',
      key: 'status',
      width: 122,
      align: 'center',
      render: (st: string) => (
        <Tag
          color={st === 'APPROVED' ? 'green' : st === 'REJECTED' ? 'red' : 'gold'}
          className="m-0 font-semibold"
        >
          {st === 'APPROVED' ? 'Đã chấp thuận' : st === 'REJECTED' ? 'Từ chối' : 'Chờ hội đồng'}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 145,
      fixed: 'right',
      align: 'center',
      render: (_: unknown, r) =>
        isPeriodClosed ? (
          <span className="text-xs text-slate-500 inline-flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" />
            Đã chốt sổ
          </span>
        ) : (
          <Space size={4}>
            <Button
              size="small"
              type={r.status === 'APPROVED' ? 'primary' : 'default'}
              disabled={savingRewards || r.status === 'APPROVED'}
              onClick={() => handleBatchRewardDecisions([{ id: r.proposalId, status: 'APPROVED' }])}
              className="rounded-lg bg-emerald-600 text-white disabled:opacity-50 text-xs font-semibold"
            >
              Duyệt
            </Button>
            <Button
              size="small"
              danger
              disabled={savingRewards || r.status === 'REJECTED'}
              onClick={() => handleBatchRewardDecisions([{ id: r.proposalId, status: 'REJECTED' }])}
              className="rounded-lg text-xs font-semibold"
            >
              Từ chối
            </Button>
          </Space>
        ),
    },
  ];

  const drawerDetailColumns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí',
      key: 'criterion',
      width: 240,
      render: (_, d) => (
        <div className="text-left space-y-1">
          <div className="font-semibold text-slate-900 text-xs">{d.criterion.name}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">{d.criterion.category}</span>
            <DirectCommentButton
              targetType="EVALUATION_DETAIL"
              targetId={d.id}
              targetTitle={d.criterion.name}
              initialCount={d._count?.discussionComments ?? 0}
              readOnly={Boolean(isPeriodClosed || activeForm?.period?.status === 'CLOSED')}
              label="Giải trình"
            />
          </div>
        </div>
      ),
    },
    {
      title: 'Trọng số',
      dataIndex: 'weight',
      key: 'weight',
      width: 85,
      align: 'center',
      render: (w: number) => <span className="tabular-nums font-bold">{w}%</span>,
    },
    {
      title: 'NV tự chấm',
      dataIndex: 'selfScore',
      key: 'selfScore',
      width: 110,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-semibold text-blue-700">
          {s !== null ? `${s}/5 sao` : '—'}
        </span>
      ),
    },
    {
      title: 'Minh chứng',
      key: 'evidences',
      width: 220,
      render: (_, d) => {
        const list = d.evidences || [];
        if (list.length === 0) return <span className="text-xs text-slate-500">—</span>;
        return (
          <div className="space-y-1 text-left">
            {list.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-1">
                <a
                  href={ev.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-blue-700 hover:underline min-w-0 flex-1"
                >
                  {ev.fileType === 'FILE' ? (
                    <FileText className="w-3 h-3 shrink-0" />
                  ) : (
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{ev.fileName}</span>
                  {ev.fileSize ? (
                    <span className="text-[10px] text-slate-500 shrink-0">
                      ({formatFileSize(ev.fileSize)})
                    </span>
                  ) : null}
                </a>
                <DirectCommentButton
                  targetType="EVIDENCE"
                  targetId={ev.id}
                  targetTitle={ev.fileName}
                  initialCount={ev._count?.discussionComments ?? 0}
                  readOnly={Boolean(isPeriodClosed || activeForm?.period?.status === 'CLOSED')}
                  compact
                />
              </div>
            ))}
          </div>
        );
      },
    },
    {
      title: 'QL chấm',
      dataIndex: 'managerScore',
      key: 'managerScore',
      width: 110,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-bold text-indigo-700">
          {s !== null ? `${s}/5 sao` : '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="glass-card p-4 2xl:p-6 rounded-2xl space-y-5">
      {/* Global Period Header & Executive Actions (Export Excel + Finalize Whole Period) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
            <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
            Hội đồng nhân sự & Đánh giá toàn công ty
            {isPeriodClosed && (
              <Tag color="default" className="m-0 font-bold rounded-full">
                Đã chốt sổ (CLOSED)
              </Tag>
            )}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 m-0">
            Thống kê phổ điểm Bell-curve, kiểm soát hạn mức loại A, chấm điểm cấp trưởng bộ phận, duyệt ngân sách đãi ngộ và chốt sổ chính thức toàn kỳ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="middle"
            value={selectedPeriodId ?? undefined}
            onChange={onSelectPeriod}
            popupMatchSelectWidth={false}
            style={{ width: 290 }}
            placeholder="Chọn kỳ đánh giá"
            options={periods.map((p) => ({ value: p.id, label: `${p.name} (${p.status})` }))}
          />
          <Button
            size="middle"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={fetchCouncilForms}
            loading={loading}
            className="rounded-xl"
          >
            Làm mới
          </Button>
          <Button
            size="middle"
            icon={<Download className="w-3.5 h-3.5 text-emerald-700" />}
            loading={exportingExcel}
            onClick={handleExportExcel}
            className="rounded-xl border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-semibold"
          >
            Xuất Excel tổng hợp (.xlsx)
          </Button>
          {!isPeriodClosed && effectivePeriod && (
            <Button
              size="middle"
              type="primary"
              icon={<Lock className="w-3.5 h-3.5" />}
              onClick={() => {
                setConfirmOverQuota(false);
                setConfirmIncomplete(false);
                setPendingRewardAction('APPROVE_ALL');
                setFinalizeModalOpen(true);
              }}
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 font-semibold shadow-sm"
            >
              Phê duyệt chốt kết quả & Đóng kỳ
            </Button>
          )}
        </div>
      </div>

      {/* Sub-tabs Switcher for Module 6 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setSubTab('dashboard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'dashboard'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Dashboard & Bell-curve
          </button>

          <button
            type="button"
            onClick={() => setSubTab('calibration')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'calibration'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Cân chỉnh & Chốt NV
            {summary.managerReviewed > 0 && (
              <Tag color="cyan" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
                {summary.managerReviewed}
              </Tag>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('heads')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'heads'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Chấm trưởng bộ phận
            <Tag color="gold" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
              {summary.headsCompleted}/{summary.headsTotal}
            </Tag>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('rewards')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'rewards'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Duyệt đãi ngộ & Ngân sách
            {summary.pendingRewards > 0 && (
              <Tag color="orange" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
                {summary.pendingRewards}
              </Tag>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('appeals')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'appeals'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareWarning className="w-3.5 h-3.5" />
            Phúc khảo & Khiếu nại
            {pendingAppealCount > 0 && (
              <Tag color="red" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
                {pendingAppealCount}
              </Tag>
            )}
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: ANALYTICS & BELL-CURVE QUOTA */}
      {subTab === 'dashboard' && (
        <CouncilAnalyticsDashboard
          analytics={analytics}
          periodStatus={effectivePeriod?.status}
          savingQuota={savingQuota}
          onSaveQuota={handleSaveQuota}
          onJumpToCalibrateDept={(deptId, targetGrade) => {
            setDeptFilter(String(deptId));
            setGradeFilter(targetGrade || 'ALL');
            setStatusFilter('ALL');
            setInlineCalibrate(true);
            setSubTab('calibration');
          }}
        />
      )}

      {/* SUB-TAB 2: CALIBRATION & COUNCIL APPROVAL TABLE */}
      {subTab === 'calibration' && (
        <div className="space-y-4">
          {analytics.overQuotaDepartments.length > 0 && (
            <Alert
              type="warning"
              showIcon
              className="rounded-xl"
              title={
                <span className="text-xs font-bold text-amber-900">
                  Có {analytics.overQuotaDepartments.length} phòng ban vượt hạn mức loại A ({analytics.gradeAQuota}%):{' '}
                  {analytics.overQuotaDepartments
                    .map((d) => `${d.departmentName} (${d.gradeCounts.A}/${d.totalForms} = ${d.gradeARate}%)`)
                    .join(' • ')}
                </span>
              }
            />
          )}

          {/* Filter & Inline Calibration Toolbar */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 bg-white/70 p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
            <div className="w-full lg:w-auto lg:flex-1 lg:min-w-[160px]">
              <Input
                size="middle"
                placeholder="Tìm mã NV, họ tên..."
                prefix={<Search className="w-4 h-4 text-slate-500 mr-1" />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                allowClear
                className="rounded-lg w-full"
              />
            </div>

            <Select
              size="middle"
              value={deptFilter}
              onChange={setDeptFilter}
              style={{ width: 190 }}
              className="shrink-0"
              options={[
                { value: 'all', label: 'Tất cả phòng ban' },
                ...departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` })),
              ]}
            />

            <Select
              size="middle"
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 175 }}
              className="shrink-0"
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'MANAGER_REVIEWED', label: 'Chờ HR chốt kết quả' },
                { value: 'COMPLETED', label: 'Hội đồng đã chốt' },
                { value: 'SELF_SUBMITTED', label: 'NV đã tự chấm' },
                { value: 'NOT_STARTED', label: 'Chưa tự chấm' },
              ]}
            />

            <Select
              size="middle"
              value={gradeFilter}
              onChange={setGradeFilter}
              style={{ width: 145 }}
              className="shrink-0"
              options={[
                { value: 'ALL', label: 'Mọi xếp loại' },
                { value: 'A', label: 'Hạng A' },
                { value: 'B', label: 'Hạng B' },
                { value: 'C', label: 'Hạng C' },
                { value: 'D', label: 'Hạng D' },
                { value: 'UNGRADED', label: 'Chưa xếp loại' },
              ]}
            />

            {!isPeriodClosed && (
              <Tooltip title="Cho phép điều chỉnh nhanh điểm chung cuộc & Xếp loại trực tiếp trên từng dòng bảng">
                <div className="inline-flex items-center gap-2 px-3 h-8 rounded-lg bg-indigo-50 border border-indigo-200 shrink-0">
                  <Switch
                    size="small"
                    checked={inlineCalibrate}
                    onChange={setInlineCalibrate}
                  />
                  <span className="text-xs font-bold text-indigo-800 whitespace-nowrap">
                    Cân chỉnh nhanh
                  </span>
                </div>
              </Tooltip>
            )}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <div className="text-xs text-slate-600 font-semibold">Tổng số phiếu</div>
              <div className="text-xl font-black text-slate-900 tabular-nums mt-0.5">{summary.total}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
              <div className="text-xs text-blue-700 font-semibold">Chờ QL chấm</div>
              <div className="text-xl font-black text-blue-800 tabular-nums mt-0.5">{summary.selfSubmitted}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-cyan-50 border border-cyan-200 text-center">
              <div className="text-xs text-cyan-800 font-semibold">Chờ HR duyệt chốt</div>
              <div className="text-xl font-black text-cyan-900 tabular-nums mt-0.5">{summary.managerReviewed}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-xs text-emerald-700 font-semibold">Đã chốt COMPLETED</div>
              <div className="text-xl font-black text-emerald-800 tabular-nums mt-0.5">{summary.completed}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
              <div className="text-xs text-amber-800 font-semibold">Có đề xuất đãi ngộ</div>
              <div className="text-xl font-black text-amber-900 tabular-nums mt-0.5">{summary.withProposals}</div>
            </div>
          </div>

          <Table
            bordered
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={filteredCalibrationForms}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 1120 }}
            size="middle"
          />
        </div>
      )}

      {/* SUB-TAB 3: DEPARTMENT HEADS EVALUATION BY COUNCIL */}
      {subTab === 'heads' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/60 p-3.5 rounded-xl border border-amber-200/80">
            <div className="text-xs text-amber-950">
              <strong>Hội đồng nhân sự chấm trực tiếp cấp trưởng bộ phận:</strong> Mở phiếu từng trưởng bộ phận để chấm điểm chi tiết theo từng tiêu chí Rubric (1–5 sao), nhận xét, đề xuất đãi ngộ và xếp loại chính thức.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                size="middle"
                allowClear
                prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
                placeholder="Tìm trưởng BP, phòng ban..."
                value={headSearch}
                onChange={(e) => setHeadSearch(e.target.value)}
                className="w-56 rounded-lg"
              />
              <Select
                size="middle"
                value={headStatusFilter}
                onChange={setHeadStatusFilter}
                className="w-44"
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'COMPLETED', label: 'Đã chốt chính thức' },
                  { value: 'SELF_SUBMITTED', label: 'Đã tự chấm (chờ HĐ)' },
                  { value: 'DRAFT', label: 'Đang lưu nháp' },
                  { value: 'NOT_STARTED', label: 'Chưa tự chấm' },
                ]}
              />
            </div>
          </div>

          <Table
            bordered
            rowKey="id"
            loading={loading}
            columns={headColumns}
            dataSource={headForms}
            pagination={false}
            scroll={{ x: 980 }}
            size="middle"
            locale={{
              emptyText: 'Chưa phát hành phiếu đánh giá cho các trưởng bộ phận trong kỳ này.',
            }}
          />
        </div>
      )}

      {/* SUB-TAB 4: REWARD PROPOSALS & BUDGET APPROVAL */}
      {subTab === 'rewards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                size="middle"
                value={rewardTypeFilter}
                onChange={setRewardTypeFilter}
                className="w-44"
                options={[
                  { value: 'ALL', label: 'Tất cả loại đãi ngộ' },
                  { value: 'KHEN_THUONG', label: 'Khen thưởng' },
                  { value: 'TANG_LUONG', label: 'Tăng lương' },
                  { value: 'DAO_TAO_LAI', label: 'Đào tạo lại' },
                ]}
              />
              <Select
                size="middle"
                value={rewardStatusFilter}
                onChange={setRewardStatusFilter}
                className="w-48"
                options={[
                  { value: 'ALL', label: 'Mọi trạng thái' },
                  { value: 'PENDING', label: 'Chờ hội đồng' },
                  { value: 'APPROVED', label: 'Đã chấp thuận' },
                  { value: 'REJECTED', label: 'Từ chối' },
                ]}
              />
            </div>

            {!isPeriodClosed && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="middle"
                  type="primary"
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  disabled={selectedRewardIds.length === 0}
                  loading={savingRewards}
                  onClick={() =>
                    handleBatchRewardDecisions(
                      selectedRewardIds.map((id) => ({ id: Number(id), status: 'APPROVED' }))
                    )
                  }
                  className="rounded-lg bg-emerald-600 font-semibold"
                >
                  Chấp thuận ({selectedRewardIds.length})
                </Button>
                <Button
                  size="middle"
                  danger
                  icon={<XCircle className="w-3.5 h-3.5" />}
                  disabled={selectedRewardIds.length === 0}
                  loading={savingRewards}
                  onClick={() =>
                    handleBatchRewardDecisions(
                      selectedRewardIds.map((id) => ({ id: Number(id), status: 'REJECTED' }))
                    )
                  }
                  className="rounded-lg font-semibold"
                >
                  Từ chối ({selectedRewardIds.length})
                </Button>
              </div>
            )}
          </div>

          <Table
            bordered
            rowKey="proposalId"
            loading={loading}
            columns={rewardColumns}
            dataSource={rewardRows}
            rowSelection={
              !isPeriodClosed
                ? {
                    selectedRowKeys: selectedRewardIds,
                    onChange: (keys) => setSelectedRewardIds(keys),
                  }
                : undefined
            }
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 980 }}
            size="middle"
            locale={{
              emptyText: 'Chưa có đề xuất đãi ngộ nào từ các trưởng bộ phận trong kỳ này.',
            }}
          />
        </div>
      )}

      {/* SUB-TAB 5: PHÚC KHẢO & KHIẾU NẠI (US-08) */}
      {subTab === 'appeals' && (
        <AppealResolutionWorkspace
          mode="HR"
          periods={periods}
          departments={departments}
          onDataChanged={async () => {
            await fetchCouncilForms();
            void onDataChanged();
          }}
          onPendingCountChange={setPendingAppealCount}
        />
      )}

      {/* Drawer Review & Council Calibration (Standard Employees) */}
      <Drawer
        title={
          activeForm ? (
            <div>
              <div className="font-bold text-slate-900 text-sm">
                Hội đồng nhân sự rà soát: {activeForm.employee.fullName} ({activeForm.employee.code})
              </div>
              <div className="text-xs font-normal text-slate-600">
                {activeForm.employee.department?.name} • {activeForm.employee.position?.name} •{' '}
                {activeForm.period.name}
              </div>
            </div>
          ) : (
            'Hội đồng chốt kết quả'
          )
        }
        placement="right"
        size={960}
        open={Boolean(activeForm)}
        onClose={() => setActiveForm(null)}
      >
        {activeForm && (
          <div className="space-y-6">
            <ApprovedGoalsReference goals={activeForm.approvedGoals} />

            <Table
              bordered
              rowKey="id"
              columns={drawerDetailColumns}
              dataSource={activeForm.details}
              pagination={false}
              size="small"
              scroll={{ x: 760 }}
            />

            {activeForm.managerNote && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                <div className="font-bold text-slate-900 mb-1">Nhận xét của trưởng bộ phận:</div>
                <div className="whitespace-pre-line">{activeForm.managerNote}</div>
              </div>
            )}

            {activeForm.rewardProposals && activeForm.rewardProposals.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-600" />
                  Phê duyệt đề xuất chế độ đãi ngộ từ trưởng bộ phận
                </div>
                <div className="space-y-2">
                  {activeForm.rewardProposals.map((rp) => {
                    const cfg = REWARD_TYPE_CONFIG[rp.type as RewardType];
                    return (
                      <div
                        key={rp.id}
                        className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 flex-1">
                          <div className="font-bold text-xs text-slate-900">{cfg?.label || rp.type}</div>
                          <div className="text-xs text-slate-600">{rp.reason || 'Không ghi lý do'}</div>
                        </div>
                        <Radio.Group
                          disabled={!canApproveActiveForm}
                          value={rewardDecisions[rp.id] || 'APPROVED'}
                          onChange={(e) =>
                            setRewardDecisions((prev) => ({ ...prev, [rp.id]: e.target.value }))
                          }
                          optionType="button"
                          size="small"
                          options={[
                            { label: 'Chấp thuận', value: 'APPROVED' },
                            { label: 'Từ chối', value: 'REJECTED' },
                          ]}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-4">
              <div className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                Hiệu chỉnh & Chốt kết quả chung cuộc
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1">
                    Điểm chung cuộc (0 - 100)
                  </div>
                  <InputNumber
                    disabled={!canApproveActiveForm}
                    min={0}
                    max={100}
                    step={0.5}
                    value={finalScore}
                    onChange={handleFinalScoreChange}
                    className="w-full tabular-nums"
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1">
                    Xếp loại chính thức
                  </div>
                  <Select
                    disabled={!canApproveActiveForm}
                    value={finalGrade}
                    onChange={setFinalGrade}
                    className="w-full"
                    options={gradingScales.map((g) => ({
                      value: g.grade,
                      label: `Hạng ${g.grade} (${g.minScore} - ${g.maxScore})`,
                    }))}
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú của hội đồng nhân sự (tùy chọn)
                </div>
                <Input.TextArea
                  disabled={!canApproveActiveForm}
                  rows={3}
                  value={councilNote}
                  onChange={(e) => setCouncilNote(e.target.value)}
                  placeholder="Ghi chú lý do hiệu chỉnh (nếu có) hoặc kết luận hội đồng..."
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <Button onClick={() => setActiveForm(null)}>Đóng</Button>
                <Button
                  type="primary"
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  disabled={!canApproveActiveForm}
                  loading={submitting}
                  onClick={handleCouncilApprove}
                  className="bg-indigo-600 font-semibold rounded-xl"
                >
                  {activeForm.status === 'COMPLETED'
                    ? 'Cập nhật kết quả đã chốt'
                    : 'Phê duyệt & Chốt kết quả (COMPLETED)'}
                </Button>
              </div>
              {!canApproveActiveForm && (
                <div className="text-xs text-amber-800">
                  {activeForm.period.status === 'CLOSED'
                    ? 'Kỳ đánh giá đã khóa sổ chính thức (CLOSED), không thể chỉnh sửa.'
                    : 'Phiếu cần được trưởng bộ phận chấm đối chiếu xong (MANAGER_REVIEWED) trước khi hội đồng chốt kết quả.'}
                </div>
              )}
            </div>

            {activeForm.approvalLogs && activeForm.approvalLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  Nhật ký luân chuyển & Phê duyệt
                </div>
                <div className="space-y-1.5">
                  {activeForm.approvalLogs.map((log) => (
                    <div
                      key={log.id}
                      className="text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <span>
                          <strong>{log.actor?.employee?.fullName || log.actor?.username}</strong> —{' '}
                          {log.comment || log.action}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {new Date(log.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      {Array.isArray(log.changes) && log.changes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {log.changes.map((chg, idx) => (
                            <Tag
                              key={`${log.id}-c-${idx}`}
                              color="geekblue"
                              className="!m-0 !text-[11px] tabular-nums"
                            >
                              <span className="font-semibold">{chg.label}:</span> {chg.before} → {chg.after}
                            </Tag>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Direct Department Head Evaluation Drawer (Mục 6.1) */}
      <CouncilHeadEvaluationDrawer
        form={activeHeadForm}
        gradingScales={gradingScales}
        onClose={() => setActiveHeadForm(null)}
        onSaved={async () => {
          await fetchCouncilForms();
          await onDataChanged();
        }}
      />

      {/* Finalize Whole Period Confirmation Modal (Mục 6.4) */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Lock className="w-5 h-5 text-indigo-600" />
            Phê duyệt chốt kết quả toàn công ty & Đóng kỳ đánh giá
          </div>
        }
        open={finalizeModalOpen}
        onOk={handleFinalizePeriod}
        onCancel={() => setFinalizeModalOpen(false)}
        confirmLoading={finalizingPeriod}
        okText="Xác nhận chốt sổ & Đóng kỳ"
        cancelText="Quay lại rà soát"
        okButtonProps={{
          danger: analytics.overQuotaDepartments.length > 0 || incompleteForFinalizeCount > 0,
          disabled:
            periodPendingAppeals > 0 ||
            (incompleteForFinalizeCount > 0 && !confirmIncomplete) ||
            (analytics.overQuotaDepartments.length > 0 && !confirmOverQuota),
        }}
        width={680}
        destroyOnHidden
      >
        <div className="space-y-4 mt-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
            <div>
              Kỳ đánh giá sẽ đóng: <strong className="text-slate-900">{effectivePeriod?.name}</strong>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-center">
                <div className="text-[11px] text-slate-500">Đã chốt sẵn</div>
                <div className="font-black text-emerald-700 tabular-nums text-sm">
                  {summary.completed}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-center">
                <div className="text-[11px] text-slate-500">Sẽ chốt thêm</div>
                <div className="font-black text-indigo-700 tabular-nums text-sm">
                  {finalizeReadyCount}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-center">
                <div className="text-[11px] text-slate-500">Đãi ngộ chờ duyệt</div>
                <div className="font-black text-amber-700 tabular-nums text-sm">
                  {summary.pendingRewards}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-center">
                <div className="text-[11px] text-slate-500">Chưa hoàn tất</div>
                <div className="font-black text-slate-700 tabular-nums text-sm">
                  {incompleteForFinalizeCount}
                </div>
              </div>
            </div>
          </div>

          {periodPendingAppeals > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
              <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                Không thể đóng kỳ: còn {periodPendingAppeals} yêu cầu phúc khảo đang chờ xử lý (PENDING)!
              </div>
              <div className="text-xs text-rose-800">
                Vui lòng chuyển sang tab &quot;Phúc khảo &amp; Khiếu nại&quot; để kết luận toàn bộ khiếu nại trước khi chốt sổ.
              </div>
            </div>
          )}

          {incompleteForFinalizeCount > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Lưu ý: còn {incompleteForFinalizeCount} phiếu chưa hoàn tất quy trình đánh giá!
              </div>
              <div className="text-xs text-amber-900">
                Các phiếu chưa tự chấm / lưu nháp / chờ quản lý chấm sẽ giữ nguyên hiện trạng và bị khóa chỉ đọc khi kỳ đóng.
              </div>
              <Checkbox
                checked={confirmIncomplete}
                onChange={(e) => setConfirmIncomplete(e.target.checked)}
              >
                <span className="text-xs font-semibold text-amber-950">
                  Tôi xác nhận ngoại lệ chốt sớm kỳ đánh giá dù còn {incompleteForFinalizeCount} phiếu chưa hoàn tất
                </span>
              </Checkbox>
            </div>
          )}

          {analytics.overQuotaDepartments.length > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
              <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                Cảnh báo: còn {analytics.overQuotaDepartments.length} phòng ban vượt hạn mức loại A ({analytics.gradeAQuota}%)!
              </div>
              <div className="text-xs text-rose-800">
                {analytics.overQuotaDepartments
                  .map((d) => `${d.departmentName} (${d.gradeARate}%)`)
                  .join(' • ')}
              </div>
              <Checkbox
                checked={confirmOverQuota}
                onChange={(e) => setConfirmOverQuota(e.target.checked)}
              >
                <span className="text-xs font-semibold text-rose-900">
                  Tôi xác nhận chấp thuận ngoại lệ vượt hạn mức loại A và vẫn đóng kỳ đánh giá
                </span>
              </Checkbox>
            </div>
          )}

          {summary.pendingRewards > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="text-xs font-bold text-amber-950">
                Xử lý {summary.pendingRewards} đề xuất đãi ngộ còn đang chờ hội đồng:
              </div>
              <Radio.Group
                value={pendingRewardAction}
                onChange={(e) => setPendingRewardAction(e.target.value)}
                className="flex flex-col gap-1.5"
              >
                <Radio value="APPROVE_ALL">
                  <span className="text-xs font-medium">
                    Chấp thuận toàn bộ đề xuất đãi ngộ đang chờ cùng lúc chốt sổ
                  </span>
                </Radio>
                <Radio value="KEEP">
                  <span className="text-xs font-medium">
                    Giữ nguyên trạng thái hiện tại
                  </span>
                </Radio>
                <Radio value="REJECT_ALL">
                  <span className="text-xs font-medium">
                    Từ chối toàn bộ đề xuất đãi ngộ còn tồn đọng
                  </span>
                </Radio>
              </Radio.Group>
            </div>
          )}

          <div className="text-xs text-slate-600 leading-relaxed">
            Sau khi đóng kỳ, trạng thái kỳ đánh giá sẽ chuyển thành <strong>CLOSED</strong>, kết quả chuyển sang chính thức và gửi thông báo công bố tới các nhân sự được chốt.
          </div>
        </div>
      </Modal>
    </div>
  );
}
