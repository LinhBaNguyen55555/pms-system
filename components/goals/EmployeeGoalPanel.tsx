'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  App,
  Button,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  Target,
  Trash2,
} from 'lucide-react';
import {
  GOAL_SOURCE_CONFIG,
  GOAL_STATUS_CONFIG,
  type EmployeeGoalItem,
  type GoalCatalogItem,
  type GoalLockState,
  type GoalPeriodOption,
  type GoalSummary,
} from './types';
import DirectCommentButton from '@/components/comments/DirectCommentButton';

interface EmployeeGoalPanelProps {
  hasManager: boolean;
  onGoalsChanged?: () => Promise<void> | void;
}

export default function EmployeeGoalPanel({
  hasManager,
  onGoalsChanged,
}: EmployeeGoalPanelProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [periods, setPeriods] = useState<GoalPeriodOption[]>([]);
  const [requestedPeriodId, setRequestedPeriodId] = useState<number | null>(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(null);
  const [activePeriod, setActivePeriod] = useState<GoalPeriodOption | null>(null);
  const [goals, setGoals] = useState<EmployeeGoalItem[]>([]);
  const [summary, setSummary] = useState<GoalSummary>({
    totalCount: 0,
    totalWeight: 0,
    draftCount: 0,
    submittedCount: 0,
    approvedCount: 0,
    revisionCount: 0,
    aggregateStatus: 'EMPTY',
  });
  const [lockState, setLockState] = useState<GoalLockState>({
    isClosed: false,
    isPastGoalDeadline: false,
    isGoalLocked: false,
    goalDeadline: null,
  });

  // Add/Edit Goal Modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<EmployeeGoalItem | null>(null);
  const [goalDraft, setGoalDraft] = useState({
    title: '',
    expectedOutput: '',
    description: '',
    weight: 25,
    dueDate: '',
  });
  const [savingGoal, setSavingGoal] = useState(false);
  const [rebalancing, setRebalancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Pick from Prepared KPI Catalog Modal (from post-meeting issues)
  const [catalogItems, setCatalogItems] = useState<GoalCatalogItem[]>([]);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogSearchText, setCatalogSearchText] = useState('');
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<React.Key[]>([]);
  const [pickingCatalog, setPickingCatalog] = useState(false);

  const loadGoals = useCallback(
    async (periodIdOverride?: number | null) => {
      setLoading(true);
      try {
        const pid = periodIdOverride ?? selectedPeriodId;
        const qs = pid ? `?periodId=${pid}` : '';
        const catQs = pid ? `?mode=pick&periodId=${pid}` : '?mode=pick';
        const [res, catRes] = await Promise.all([
          fetch(`/api/goals${qs}`),
          fetch(`/api/goals/catalog${catQs}`),
        ]);
        const [data, catData] = await Promise.all([res.json(), catRes.json()]);
        if (res.ok) {
          setPeriods(data.periods || []);
          setActivePeriod(data.period || null);
          if (!selectedPeriodId && data.period?.id) {
            setSelectedPeriodId(data.period.id);
          }
          setGoals(data.goals || []);
          if (data.summary) setSummary(data.summary);
          if (data.lockState) setLockState(data.lockState);
        } else {
          message.error(data.error || 'Lỗi tải danh sách mục tiêu KPI');
        }
        if (catRes.ok) {
          setCatalogItems(catData.items || []);
        }
      } catch {
        message.error('Lỗi kết nối khi tải danh sách mục tiêu KPI');
      } finally {
        setLoading(false);
      }
    },
    [selectedPeriodId, message]
  );

  useEffect(() => {
    let ignore = false;
    const qs = requestedPeriodId ? `?periodId=${requestedPeriodId}` : '';
    const catQs = requestedPeriodId ? `?mode=pick&periodId=${requestedPeriodId}` : '?mode=pick';
    Promise.all([
      fetch(`/api/goals${qs}`).then((res) => res.json().then((data) => ({ ok: res.ok, data }))),
      fetch(`/api/goals/catalog${catQs}`)
        .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
        .catch(() => ({ ok: false, data: { items: [] } })),
    ])
      .then(([goalsRes, catRes]) => {
        if (ignore) return;
        const { ok, data } = goalsRes;
        if (ok) {
          setPeriods(data.periods || []);
          setActivePeriod(data.period || null);
          if (requestedPeriodId === null && data.period?.id) {
            setSelectedPeriodId(data.period.id);
          }
          setGoals(data.goals || []);
          if (data.summary) setSummary(data.summary);
          if (data.lockState) setLockState(data.lockState);
        } else {
          message.error(data.error || 'Lỗi tải danh sách mục tiêu KPI');
        }
        if (catRes.ok) {
          setCatalogItems(catRes.data.items || []);
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối khi tải danh sách mục tiêu KPI');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [requestedPeriodId, message]);

  const openCreateModal = () => {
    setEditingGoal(null);
    const defaultDue = activePeriod?.endDate
      ? new Date(activePeriod.endDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const remainingWeight = Math.max(0, Math.round((100 - summary.totalWeight) * 100) / 100);
    setGoalDraft({
      title: '',
      expectedOutput: '',
      description: '',
      weight: remainingWeight > 0 ? remainingWeight : 25,
      dueDate: defaultDue,
    });
    setGoalModalOpen(true);
  };

  const openEditModal = (goal: EmployeeGoalItem) => {
    setEditingGoal(goal);
    setGoalDraft({
      title: goal.title,
      expectedOutput: goal.expectedOutput,
      description: goal.description || '',
      weight: goal.weight,
      dueDate: new Date(goal.dueDate).toISOString().slice(0, 10),
    });
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async () => {
    if (!activePeriod) return;
    if (!goalDraft.title.trim()) {
      message.error('Vui lòng nhập tên mục tiêu KPI!');
      return;
    }
    if (goalDraft.title.trim().length > 200) {
      message.error('Tên mục tiêu KPI tối đa 200 ký tự!');
      return;
    }
    if (!goalDraft.expectedOutput.trim()) {
      message.error('Vui lòng mô tả kết quả đầu ra dự kiến!');
      return;
    }
    if (!Number.isFinite(goalDraft.weight) || goalDraft.weight <= 0 || goalDraft.weight > 100) {
      message.error('Tỷ trọng KPI phải lớn hơn 0% và không vượt quá 100%!');
      return;
    }
    if (!goalDraft.dueDate) {
      message.error('Vui lòng chọn hạn hoàn thành!');
      return;
    }

    setSavingGoal(true);
    try {
      const url = editingGoal ? `/api/goals/${editingGoal.id}` : '/api/goals';
      const method = editingGoal ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: activePeriod.id,
          title: goalDraft.title.trim(),
          expectedOutput: goalDraft.expectedOutput.trim(),
          description: goalDraft.description.trim(),
          weight: Number(goalDraft.weight),
          dueDate: goalDraft.dueDate,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setGoalModalOpen(false);
        await loadGoals(activePeriod.id);
      } else {
        message.error(data.error || 'Không thể lưu mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi lưu mục tiêu KPI');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDeleteGoal = async (goalId: number) => {
    try {
      const res = await fetch(`/api/goals/${goalId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await loadGoals(activePeriod?.id);
      } else {
        message.error(data.error || 'Không thể xóa mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi xóa mục tiêu KPI');
    }
  };

  const handleRebalanceWeights = async () => {
    if (!activePeriod) return;
    setRebalancing(true);
    try {
      const res = await fetch('/api/goals/rebalance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: activePeriod.id }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await loadGoals(activePeriod.id);
      } else {
        message.error(data.error || 'Không thể cân đối tỷ trọng');
      }
    } catch {
      message.error('Lỗi kết nối khi cân đối tỷ trọng');
    } finally {
      setRebalancing(false);
    }
  };

  const handleSubmitGoals = async () => {
    if (!activePeriod) return;
    if (!hasManager) {
      message.warning('Bạn chưa được gán người quản lý trực tiếp để gửi phê duyệt KPI!');
      return;
    }
    if (Math.abs(summary.totalWeight - 100) > 0.01) {
      message.warning(
        `Tổng tỷ trọng toàn bộ mục tiêu phải bằng đúng 100% trước khi gửi duyệt (hiện tại: ${summary.totalWeight}%).`
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/goals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: activePeriod.id }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await loadGoals(activePeriod.id);
        void onGoalsChanged?.();
      } else {
        message.error(data.error || 'Không thể gửi danh sách mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi gửi mục tiêu KPI');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingEditableCount = summary.draftCount + summary.revisionCount;
  const revisionNotes = goals.filter(
    (g) => g.status === 'REVISION_REQUESTED' && g.reviewNote
  );
  const canAddGoal =
    Boolean(activePeriod) &&
    !lockState.isGoalLocked &&
    summary.aggregateStatus !== 'APPROVED' &&
    summary.aggregateStatus !== 'SUBMITTED';
  const weightIsBalanced = Math.abs(summary.totalWeight - 100) <= 0.01;
  const availableCatalogCount = catalogItems.filter((c) => !c.alreadyPicked).length;

  const filteredCatalogItems = catalogItems.filter((item) => {
    const kw = catalogSearchText.trim().toLowerCase();
    if (!kw) return true;
    return (
      item.issueContext.toLowerCase().includes(kw) ||
      item.title.toLowerCase().includes(kw) ||
      item.expectedOutput.toLowerCase().includes(kw) ||
      (item.description || '').toLowerCase().includes(kw)
    );
  });

  const selectedCatalogWeight =
    Math.round(
      catalogItems
        .filter((item) => selectedCatalogIds.includes(item.id))
        .reduce((sum, item) => sum + item.suggestedWeight, 0) * 100
    ) / 100;

  const handleOpenCatalogModal = () => {
    setCatalogSearchText('');
    setSelectedCatalogIds([]);
    setCatalogModalOpen(true);
  };

  const handlePickFromCatalog = async () => {
    if (!activePeriod || selectedCatalogIds.length === 0) {
      message.warning('Vui lòng chọn ít nhất 1 mục tiêu từ bảng KPI có sẵn!');
      return;
    }
    setPickingCatalog(true);
    try {
      const res = await fetch('/api/goals/catalog/pick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: activePeriod.id,
          catalogIds: selectedCatalogIds.map((id) => Number(id)),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setCatalogModalOpen(false);
        setSelectedCatalogIds([]);
        await loadGoals(activePeriod.id);
        void onGoalsChanged?.();
      } else {
        message.error(data.error || 'Không thể nhận mục tiêu từ bảng KPI có sẵn');
      }
    } catch {
      message.error('Lỗi kết nối khi nhận mục tiêu KPI');
    } finally {
      setPickingCatalog(false);
    }
  };

  const columns: ColumnsType<EmployeeGoalItem> = [
    {
      title: 'STT',
      key: 'idx',
      width: 56,
      align: 'center',
      render: (_: unknown, __: EmployeeGoalItem, idx: number) => (
        <span className="font-semibold text-slate-600 tabular-nums">{idx + 1}</span>
      ),
    },
    {
      title: 'Mục tiêu KPI & Mô tả',
      key: 'title',
      width: 300,
      render: (_: unknown, record: EmployeeGoalItem) => {
        const sourceCfg =
          record.source && record.source !== 'SELF' ? GOAL_SOURCE_CONFIG[record.source] : null;
        const issueText = record.issueContext || record.catalogItem?.issueContext;
        return (
          <div className="space-y-1 text-left">
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-bold text-slate-900 text-xs">{record.title}</span>
              {sourceCfg && (
                <Tag color={sourceCfg.color} className="m-0 text-[10px] font-semibold">
                  {sourceCfg.label}
                </Tag>
              )}
            </div>
            {issueText && (
              <div className="text-[11px] font-medium text-rose-700 bg-rose-50/70 border border-rose-200/70 rounded px-1.5 py-0.5 leading-snug">
                Vấn đề gốc: {issueText}
              </div>
            )}
            {record.description && (
              <div className="text-xs text-slate-600 text-justify [text-align-last:left]">
                {record.description}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Kết quả đầu ra dự kiến',
      dataIndex: 'expectedOutput',
      key: 'expectedOutput',
      render: (val: string) => (
        <div className="text-xs text-slate-700 text-justify [text-align-last:left]">{val}</div>
      ),
    },
    {
      title: 'Tỷ trọng',
      dataIndex: 'weight',
      key: 'weight',
      width: 96,
      align: 'center',
      render: (w: number) => (
        <span className="font-bold text-indigo-700 tabular-nums">{w}%</span>
      ),
    },
    {
      title: 'Hạn hoàn thành',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 120,
      align: 'center',
      render: (val: string) => (
        <span className="text-xs text-slate-700 tabular-nums">
          {new Date(val).toLocaleDateString('vi-VN')}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 158,
      align: 'center',
      render: (status: string, record: EmployeeGoalItem) => {
        const cfg = GOAL_STATUS_CONFIG[status] || { label: status, color: 'default' };
        return (
          <div className="space-y-1">
            <Tag color={cfg.color} className="m-0 font-semibold">
              {cfg.label}
            </Tag>
            {record.reviewedBy && (
              <div className="text-[11px] text-slate-500">
                Duyệt bởi {record.reviewedBy.fullName}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 150,
      align: 'center',
      render: (_: unknown, record: EmployeeGoalItem) => {
        const editable =
          !lockState.isGoalLocked &&
          (record.status === 'DRAFT' || record.status === 'REVISION_REQUESTED');

        const commentBtn = (
          <DirectCommentButton
            targetType="GOAL"
            targetId={record.id}
            targetTitle={record.title}
            initialCount={record.commentCount ?? record._count?.discussionComments ?? 0}
            readOnly={lockState.isClosed}
            compact
          />
        );

        if (!editable) {
          return (
            <div className="inline-flex items-center justify-center gap-1.5">
              {commentBtn}
              <Tooltip
                title={
                  record.status === 'APPROVED'
                    ? 'Mục tiêu đã được phê duyệt & Khóa làm căn cứ cuối kỳ'
                    : 'Mục tiêu đang bị khóa chỉnh sửa'
                }
              >
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-medium">
                  <Lock className="w-3.5 h-3.5" />
                  Đã khóa
                </span>
              </Tooltip>
            </div>
          );
        }

        return (
          <Space size={4}>
            {commentBtn}
            <Tooltip title="Chỉnh sửa tỷ trọng hoặc chi tiết kế hoạch">
              <Button
                size="small"
                type="text"
                icon={<Edit3 className="w-3.5 h-3.5 text-blue-600" />}
                onClick={() => openEditModal(record)}
              />
            </Tooltip>
            {record.source === 'MANAGER_ASSIGNED' ? (
              <Tooltip title="Mục tiêu do quản lý giao trực tiếp, không thể tự xóa">
                <span className="inline-flex items-center px-1 text-slate-500">
                  <Lock className="w-3.5 h-3.5" />
                </span>
              </Tooltip>
            ) : (
              <Popconfirm
                title="Xóa mục tiêu KPI này?"
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
                onConfirm={() => handleDeleteGoal(record.id)}
              >
                <Tooltip title="Xóa mục tiêu">
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="glass-card p-6 rounded-2xl space-y-5">
      {/* Header & Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600/10 text-indigo-600 flex items-center justify-center border border-indigo-200 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base m-0">
              Đăng ký mục tiêu KPI đầu kỳ
            </h3>
            <p className="text-xs text-slate-600 m-0">
              Lập danh sách mục tiêu công việc cá nhân, kết quả đầu ra dự kiến, tỷ trọng (%) và hạn hoàn thành để gửi trưởng bộ phận phê duyệt.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="middle"
            value={selectedPeriodId ?? undefined}
            onChange={(val) => {
              setSelectedPeriodId(val);
              setRequestedPeriodId(val);
            }}
            popupMatchSelectWidth={false}
            placeholder="Chọn kỳ đánh giá"
            className="w-60 sm:w-72"
            options={periods.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.status})`,
            }))}
          />
          <Button
            size="middle"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => loadGoals(activePeriod?.id)}
            loading={loading}
            className="rounded-xl"
          >
            Làm mới
          </Button>
          {canAddGoal && (
            <>
              <Button
                size="middle"
                icon={<BookOpenCheck className="w-3.5 h-3.5 text-indigo-600" />}
                onClick={handleOpenCatalogModal}
                className="rounded-xl border-indigo-300 text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 font-semibold"
              >
                Chọn từ bảng KPI có sẵn
                {availableCatalogCount > 0 ? ` (${availableCatalogCount})` : ''}
              </Button>
              <Button
                size="middle"
                type="primary"
                icon={<Plus className="w-4 h-4" />}
                onClick={openCreateModal}
                className="rounded-xl bg-indigo-600 font-semibold"
              >
                Thêm mục tiêu KPI
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Period Lock & Weight Meter Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div
          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            lockState.isGoalLocked
              ? 'bg-rose-50/80 border-rose-200 text-rose-900'
              : 'bg-blue-50/70 border-blue-200 text-blue-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 shrink-0" />
            <div>
              <div className="font-bold">
                Hạn đăng ký KPI đầu kỳ:{' '}
                <span className="tabular-nums">
                  {lockState.goalDeadline
                    ? new Date(lockState.goalDeadline).toLocaleDateString('vi-VN')
                    : activePeriod
                    ? `Theo hạn kỳ (${new Date(activePeriod.selfReviewDeadline).toLocaleDateString('vi-VN')})`
                    : '—'}
                </span>
              </div>
              <div className="text-[11.5px] opacity-90">
                {lockState.isClosed
                  ? 'Kỳ đánh giá đã khóa sổ (CLOSED).'
                  : lockState.isPastGoalDeadline
                  ? 'Đã quá hạn đăng ký mục tiêu KPI đầu kỳ.'
                  : 'Đang mở đăng ký & Chỉnh sửa mục tiêu KPI.'}
              </div>
            </div>
          </div>

          <Tag color={lockState.isGoalLocked ? 'red' : 'blue'} className="m-0 font-semibold">
            {lockState.isGoalLocked ? 'Đã khóa đăng ký' : 'Đang mở'}
          </Tag>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-600">
              Tổng tỷ trọng KPI kỳ này (bắt buộc đủ 100% khi gửi duyệt)
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className={`text-lg font-black tabular-nums ${
                  weightIsBalanced
                    ? 'text-emerald-700'
                    : summary.totalWeight > 100
                    ? 'text-rose-600'
                    : 'text-indigo-700'
                }`}
              >
                {summary.totalWeight}% / 100%
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                ({summary.totalCount} mục tiêu • {summary.approvedCount} đã duyệt)
              </span>
            </div>
          </div>

          {!lockState.isGoalLocked && pendingEditableCount > 0 && !weightIsBalanced && (
            <Button
              size="small"
              icon={<Scale className="w-3.5 h-3.5" />}
              loading={rebalancing}
              onClick={handleRebalanceWeights}
              className="rounded-lg text-xs font-semibold"
            >
              Cân đối đều 100%
            </Button>
          )}
        </div>
      </div>

      {/* Banners */}
      {!hasManager && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Tài khoản của bạn hiện chưa được gán <strong>người quản lý trực tiếp</strong> nên chưa thể gửi bộ KPI đi phê duyệt. Vui lòng liên hệ HR để cập nhật.
          </span>
        </div>
      )}

      {revisionNotes.length > 0 && (
        <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-950 space-y-1.5">
          <div className="font-bold flex items-center gap-2 text-orange-900">
            <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
            Trưởng bộ phận yêu cầu chỉnh sửa lại mục tiêu KPI:
          </div>
          <ul className="list-disc pl-5 m-0 space-y-1">
            {revisionNotes.map((g) => (
              <li key={g.id}>
                <strong>{g.title}:</strong> {g.reviewNote}
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.aggregateStatus === 'APPROVED' && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Toàn bộ mục tiêu KPI đầu kỳ của bạn đã được <strong>trưởng bộ phận phê duyệt & Khóa</strong> làm căn cứ đánh giá hiệu suất cuối kỳ.
          </span>
        </div>
      )}

      {/* Goals Table */}
      <Table
        bordered
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={goals}
        pagination={false}
        size="middle"
        scroll={{ x: 880 }}
        locale={{
          emptyText: 'Chưa có mục tiêu KPI nào được đăng ký trong kỳ này.',
        }}
      />

      {/* Footer Action Bar */}
      {!lockState.isGoalLocked && pendingEditableCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <div className="text-xs text-slate-600">
            Còn <strong className="tabular-nums">{pendingEditableCount}</strong> mục tiêu ở trạng thái bản nháp / cần chỉnh sửa.
          </div>

          <Popconfirm
            title="Gửi bộ mục tiêu KPI lên trưởng bộ phận phê duyệt?"
            description="Sau khi gửi, các mục tiêu sẽ chuyển sang trạng thái chờ phê duyệt và tạm khóa chỉnh sửa."
            okText="Xác nhận gửi"
            cancelText="Kiểm tra lại"
            onConfirm={handleSubmitGoals}
          >
            <Button
              type="primary"
              icon={<Send className="w-4 h-4" />}
              loading={submitting}
              className="h-10 rounded-xl bg-indigo-600 font-semibold shadow-sm"
            >
              Gửi trưởng bộ phận phê duyệt KPI
            </Button>
          </Popconfirm>
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Target className="w-4 h-4 text-indigo-600" />
            {editingGoal ? 'Chỉnh sửa mục tiêu KPI đầu kỳ' : 'Đăng ký mục tiêu KPI mới'}
          </div>
        }
        open={goalModalOpen}
        onOk={handleSaveGoal}
        onCancel={() => setGoalModalOpen(false)}
        confirmLoading={savingGoal}
        okText={editingGoal ? 'Lưu thay đổi' : 'Thêm mục tiêu'}
        cancelText="Hủy"
        width={600}
        destroyOnHidden
      >
        <div className="space-y-4 mt-3">
          <div>
            <div className="text-xs font-bold text-slate-700 mb-1">Tên mục tiêu KPI (*)</div>
            <Input
              value={goalDraft.title}
              onChange={(e) => setGoalDraft((prev) => ({ ...prev, title: e.target.value }))}
              maxLength={200}
              placeholder="VD: Tối ưu hiệu năng truy vấn API đạt SLA dưới 200ms"
              className="rounded-xl"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-700 mb-1">
              Kết quả đầu ra / Chỉ tiêu cần đạt (*)
            </div>
            <Input.TextArea
              rows={3}
              value={goalDraft.expectedOutput}
              onChange={(e) => setGoalDraft((prev) => ({ ...prev, expectedOutput: e.target.value }))}
              placeholder="VD: 100% endpoint trọng yếu có p95 < 200ms, giảm 30% lỗi timeout..."
              className="rounded-xl"
            />
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1">
              Mô tả chi tiết kế hoạch thực hiện (tùy chọn)
            </div>
            <Input.TextArea
              rows={2}
              value={goalDraft.description}
              onChange={(e) => setGoalDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Các đầu việc chính hoặc phạm vi phối hợp..."
              className="rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1">Tỷ trọng KPI (%) (*)</div>
              <InputNumber
                min={1}
                max={100}
                step={5}
                value={goalDraft.weight}
                onChange={(val) =>
                  setGoalDraft((prev) => ({ ...prev, weight: typeof val === 'number' ? val : 0 }))
                }
                className="w-full rounded-xl tabular-nums"
              />
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-1">Hạn hoàn thành mục tiêu (*)</div>
              <Input
                type="date"
                value={goalDraft.dueDate}
                onChange={(e) => setGoalDraft((prev) => ({ ...prev, dueDate: e.target.value }))}
                className="rounded-xl tabular-nums"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Pick from Prepared KPI Catalog Modal */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <BookOpenCheck className="w-5 h-5 text-indigo-600" />
            Bảng KPI có sẵn (xuất phát từ vấn đề tồn đọng sau họp)
          </div>
        }
        open={catalogModalOpen}
        onCancel={() => setCatalogModalOpen(false)}
        width={960}
        destroyOnHidden
        footer={[
          <div
            key="footer-bar"
            className="flex flex-wrap items-center justify-between gap-3 w-full"
          >
            <div className="text-xs text-slate-600">
              Đã chọn <strong className="text-indigo-700 tabular-nums">{selectedCatalogIds.length}</strong> mục tiêu
              {selectedCatalogIds.length > 0 && (
                <span>
                  {' '}
                  • Tỷ trọng gợi ý thêm:{' '}
                  <strong className="text-indigo-700 tabular-nums">+{selectedCatalogWeight}%</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={() => setCatalogModalOpen(false)} className="rounded-xl">
                Đóng
              </Button>
              <Button
                type="primary"
                disabled={selectedCatalogIds.length === 0}
                loading={pickingCatalog}
                onClick={handlePickFromCatalog}
                className="rounded-xl bg-indigo-600 font-semibold"
              >
                Nhận {selectedCatalogIds.length > 0 ? selectedCatalogIds.length : ''} mục tiêu vào KPI của tôi
              </Button>
            </div>
          </div>,
        ]}
      >
        <div className="space-y-3 mt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-700">
              Chọn các công việc mục tiêu phù hợp với vai trò của bạn để đưa vào danh sách KPI kỳ{' '}
              <strong>{activePeriod?.name || ''}</strong>, sau đó điều chỉnh đủ 100% tỷ trọng và gửi duyệt.
            </div>
            <Input
              size="middle"
              allowClear
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
              placeholder="Tìm theo vấn đề hoặc tên KPI..."
              value={catalogSearchText}
              onChange={(e) => setCatalogSearchText(e.target.value)}
              className="w-64 rounded-lg"
            />
          </div>

          <Table
            bordered
            rowKey="id"
            size="small"
            dataSource={filteredCatalogItems}
            pagination={{ pageSize: 6, showSizeChanger: false }}
            scroll={{ x: 860 }}
            rowSelection={{
              selectedRowKeys: selectedCatalogIds,
              onChange: (keys) => setSelectedCatalogIds(keys),
              getCheckboxProps: (record) => ({
                disabled: Boolean(record.alreadyPicked),
              }),
            }}
            locale={{
              emptyText:
                'Hiện chưa có mục tiêu nào trong bảng KPI có sẵn của công ty / phòng ban cho kỳ này.',
            }}
            columns={[
              {
                title: 'Vấn đề tồn đọng cần khắc phục',
                key: 'issueContext',
                width: 240,
                render: (_: unknown, record: GoalCatalogItem) => (
                  <div className="space-y-1 text-left">
                    {record.department ? (
                      <Tag color="blue" className="m-0 text-[10px] font-semibold">
                        {record.department.name}
                      </Tag>
                    ) : (
                      <Tag color="purple" className="m-0 text-[10px] font-semibold">
                        Toàn công ty
                      </Tag>
                    )}
                    <div className="text-xs font-semibold text-rose-800 bg-rose-50/70 border border-rose-200/70 rounded px-2 py-1 leading-snug">
                      {record.issueContext}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Mục tiêu công việc & Kết quả đầu ra',
                key: 'title',
                render: (_: unknown, record: GoalCatalogItem) => (
                  <div className="space-y-1 text-left">
                    <div className="font-bold text-slate-900 text-xs">{record.title}</div>
                    <div className="text-xs text-slate-700 text-justify [text-align-last:left]">
                      <strong>Đầu ra:</strong> {record.expectedOutput}
                    </div>
                    {record.description && (
                      <div className="text-[11px] text-slate-500 text-justify [text-align-last:left]">
                        {record.description}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Tỷ trọng gợi ý',
                dataIndex: 'suggestedWeight',
                key: 'suggestedWeight',
                width: 105,
                align: 'center',
                render: (w: number) => (
                  <span className="font-bold text-indigo-700 tabular-nums">{w}%</span>
                ),
              },
              {
                title: 'Hạn dự kiến',
                dataIndex: 'defaultDueDate',
                key: 'defaultDueDate',
                width: 105,
                align: 'center',
                render: (val: string) => (
                  <span className="text-xs text-slate-700 tabular-nums">
                    {new Date(val).toLocaleDateString('vi-VN')}
                  </span>
                ),
              },
              {
                title: 'Trạng thái',
                key: 'picked',
                width: 112,
                align: 'center',
                render: (_: unknown, record: GoalCatalogItem) =>
                  record.alreadyPicked ? (
                    <Tag color="green" className="m-0 font-semibold">
                      Đã chọn
                    </Tag>
                  ) : (
                    <Tag color="blue" className="m-0 font-semibold">
                      Có sẵn
                    </Tag>
                  ),
              },
            ]}
          />
        </div>
      </Modal>
    </div>
  );
}
