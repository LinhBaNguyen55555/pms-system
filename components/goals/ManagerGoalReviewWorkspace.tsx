'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  App,
  Button,
  Drawer,
  Input,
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
  Bell,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
  Target,
} from 'lucide-react';
import {
  AGGREGATE_GOAL_STATUS_CONFIG,
  GOAL_SOURCE_CONFIG,
  GOAL_STATUS_CONFIG,
  type EmployeeGoalItem,
  type GoalLockState,
  type TeamGoalGroup,
} from './types';
import DirectCommentButton from '@/components/comments/DirectCommentButton';
import GoalCatalogSection from './GoalCatalogSection';

interface PeriodOption {
  id: number;
  name: string;
  status: string;
}

interface ManagerGoalReviewWorkspaceProps {
  periods: PeriodOption[];
  selectedPeriodId: number | null;
  onSelectPeriod: (periodId: number) => void;
  onRemindEmployee: (periodId: number, empId: number) => Promise<void>;
}

type RevisionModalTarget =
  | { mode: 'SINGLE'; goal: EmployeeGoalItem }
  | { mode: 'TEAM'; group: TeamGoalGroup };

export default function ManagerGoalReviewWorkspace({
  periods,
  selectedPeriodId,
  onSelectPeriod,
  onRemindEmployee,
}: ManagerGoalReviewWorkspaceProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [teams, setTeams] = useState<TeamGoalGroup[]>([]);
  const [activePeriod, setActivePeriod] = useState<PeriodOption | null>(null);
  const [lockState, setLockState] = useState<GoalLockState>({
    isClosed: false,
    isPastGoalDeadline: false,
    isGoalLocked: false,
    goalDeadline: null,
  });
  const [summary, setSummary] = useState({
    totalSubordinates: 0,
    notRegistered: 0,
    pendingReview: 0,
    revisionRequested: 0,
    approvedAll: 0,
  });

  // Active Sub-tab: Team KPI Review vs Problem-based KPI Catalog
  const [subTab, setSubTab] = useState<'review' | 'catalog'>('review');

  // Active Drawer & Review Controls
  const [activeGroup, setActiveGroup] = useState<TeamGoalGroup | null>(null);
  const [approveNote, setApproveNote] = useState('');
  const [processingId, setProcessingId] = useState<number | 'TEAM' | null>(null);

  // Mandatory Note Modal for Request Revision
  const [revisionTarget, setRevisionTarget] = useState<RevisionModalTarget | null>(null);
  const [revisionReason, setRevisionReason] = useState('');

  const loadedPeriodRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const loadTeamGoals = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedPeriodId ? `?periodId=${selectedPeriodId}` : '';
      const res = await fetch(`/api/goals/team${qs}`);
      const data = await res.json();
      if (res.ok) {
        const nextTeams: TeamGoalGroup[] = data.teams || [];
        setTeams(nextTeams);
        setActivePeriod(data.period || null);
        if (data.lockState) setLockState(data.lockState);
        if (data.summary) setSummary(data.summary);
        loadedPeriodRef.current = data.period?.id ?? null;
        hasLoadedOnceRef.current = true;
        setActiveGroup((prev) =>
          prev ? nextTeams.find((t) => t.employee.id === prev.employee.id) || null : null
        );
      } else {
        message.error(data.error || 'Lỗi tải danh sách mục tiêu KPI đội ngũ');
      }
    } catch {
      message.error('Lỗi kết nối khi tải danh sách KPI đội ngũ');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId, message]);

  useEffect(() => {
    if (
      hasLoadedOnceRef.current &&
      selectedPeriodId !== null &&
      selectedPeriodId === loadedPeriodRef.current
    ) {
      return;
    }
    let ignore = false;
    const qs = selectedPeriodId ? `?periodId=${selectedPeriodId}` : '';
    fetch(`/api/goals/team${qs}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setTeams(data.teams || []);
          setActivePeriod(data.period || null);
          if (data.lockState) setLockState(data.lockState);
          if (data.summary) setSummary(data.summary);
          loadedPeriodRef.current = data.period?.id ?? null;
          hasLoadedOnceRef.current = true;
        } else {
          message.error(data.error || 'Lỗi tải danh sách mục tiêu KPI đội ngũ');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối khi tải danh sách KPI đội ngũ');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [selectedPeriodId, message]);

  const handleSingleApprove = async (goal: EmployeeGoalItem) => {
    setProcessingId(goal.id);
    try {
      const res = await fetch(`/api/goals/${goal.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE', reviewNote: approveNote.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await loadTeamGoals();
      } else {
        message.error(data.error || 'Không thể phê duyệt mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi phê duyệt mục tiêu KPI');
    } finally {
      setProcessingId(null);
    }
  };

  const handleTeamApproveAll = async (group: TeamGoalGroup) => {
    if (!activePeriod) return;
    setProcessingId('TEAM');
    try {
      const res = await fetch('/api/goals/team/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: group.employee.id,
          periodId: activePeriod.id,
          action: 'APPROVE',
          reviewNote: approveNote.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setApproveNote('');
        await loadTeamGoals();
      } else {
        message.error(data.error || 'Không thể phê duyệt bộ mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi phê duyệt bộ KPI');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmRevision = async () => {
    if (!revisionTarget) return;
    if (!revisionReason.trim()) {
      message.error('Vui lòng nhập ghi chú lý do bắt buộc khi yêu cầu chỉnh sửa lại!');
      return;
    }

    const isTeamMode = revisionTarget.mode === 'TEAM';
    setProcessingId(isTeamMode ? 'TEAM' : revisionTarget.goal.id);
    try {
      const url = isTeamMode
        ? '/api/goals/team/review'
        : `/api/goals/${revisionTarget.goal.id}/review`;
      const payload = isTeamMode
        ? {
            employeeId: revisionTarget.group.employee.id,
            periodId: activePeriod?.id || selectedPeriodId,
            action: 'REQUEST_REVISION',
            reviewNote: revisionReason.trim(),
          }
        : {
            action: 'REQUEST_REVISION',
            reviewNote: revisionReason.trim(),
          };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setRevisionTarget(null);
        setRevisionReason('');
        await loadTeamGoals();
      } else {
        message.error(data.error || 'Không thể gửi yêu cầu chỉnh sửa KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi gửi yêu cầu chỉnh sửa KPI');
    } finally {
      setProcessingId(null);
    }
  };

  const teamColumns: ColumnsType<TeamGoalGroup> = [
    {
      title: 'Mã NV',
      key: 'code',
      width: 100,
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => (
        <span className="tabular-nums font-bold text-blue-600">{row.employee.code}</span>
      ),
    },
    {
      title: 'Nhân sự trực thuộc',
      key: 'emp',
      render: (_: unknown, row: TeamGoalGroup) => (
        <div className="text-left">
          <div className="font-bold text-slate-900 text-[13.5px]">{row.employee.fullName}</div>
          <div className="text-xs text-slate-500">{row.employee.email}</div>
        </div>
      ),
    },
    {
      title: 'Chức danh',
      key: 'pos',
      width: 150,
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => (
        <Tag color="geekblue" className="m-0 font-medium">
          {row.employee.position?.name || 'Nhân viên'}
        </Tag>
      ),
    },
    {
      title: 'Số mục tiêu',
      key: 'count',
      width: 110,
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => (
        <span className="tabular-nums font-bold text-slate-800">{row.summary.totalCount}</span>
      ),
    },
    {
      title: 'Tổng tỷ trọng',
      key: 'weight',
      width: 120,
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => {
        const balanced = Math.abs(row.summary.totalWeight - 100) <= 0.01;
        return (
          <span
            className={`tabular-nums font-bold ${
              row.summary.totalCount === 0
                ? 'text-slate-500'
                : balanced
                ? 'text-emerald-700'
                : 'text-amber-600'
            }`}
          >
            {row.summary.totalCount === 0 ? '—' : `${row.summary.totalWeight}%`}
          </span>
        );
      },
    },
    {
      title: 'Trạng thái KPI',
      key: 'aggStatus',
      width: 170,
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => {
        const cfg = AGGREGATE_GOAL_STATUS_CONFIG[row.summary.aggregateStatus] || {
          label: row.summary.aggregateStatus,
          color: 'default',
        };
        return (
          <Tag color={cfg.color} className="m-0 font-semibold">
            {cfg.label}
          </Tag>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 200,
      fixed: 'right',
      align: 'center',
      render: (_: unknown, row: TeamGoalGroup) => (
        <Space size={6}>
          <Button
            size="small"
            type={row.summary.submittedCount > 0 ? 'primary' : 'default'}
            icon={
              row.summary.submittedCount > 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )
            }
            onClick={() => {
              setApproveNote('');
              setActiveGroup(row);
            }}
            className={`rounded-lg text-xs font-semibold ${
              row.summary.submittedCount > 0 ? 'bg-indigo-600' : ''
            }`}
          >
            {row.summary.submittedCount > 0 ? 'Rà soát & Duyệt' : 'Xem KPI'}
          </Button>

          {(row.summary.aggregateStatus === 'EMPTY' || row.summary.aggregateStatus === 'DRAFT') &&
            activePeriod && (
              <Tooltip title="Gửi chuông nhắc nhân sự hoàn thiện & Nộp KPI đầu kỳ">
                <Button
                  size="small"
                  icon={<Bell className="w-3.5 h-3.5 text-amber-600" />}
                  onClick={() => onRemindEmployee(activePeriod.id, row.employee.id)}
                  className="rounded-lg border-amber-200 bg-amber-50 hover:bg-amber-100"
                />
              </Tooltip>
            )}
        </Space>
      ),
    },
  ];

  const drawerColumns: ColumnsType<EmployeeGoalItem> = [
    {
      title: 'STT',
      key: 'idx',
      width: 52,
      align: 'center',
      render: (_: unknown, __: EmployeeGoalItem, idx: number) => (
        <span className="font-semibold text-slate-600 tabular-nums">{idx + 1}</span>
      ),
    },
    {
      title: 'Mục tiêu KPI & Mô tả',
      key: 'title',
      width: 260,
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
      width: 82,
      align: 'center',
      render: (w: number) => (
        <span className="font-bold text-indigo-700 tabular-nums">{w}%</span>
      ),
    },
    {
      title: 'Hạn hoàn thành',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 112,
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
      width: 150,
      align: 'center',
      render: (status: string, record: EmployeeGoalItem) => {
        const cfg = GOAL_STATUS_CONFIG[status] || { label: status, color: 'default' };
        return (
          <div className="space-y-1">
            <Tag color={cfg.color} className="m-0 font-semibold">
              {cfg.label}
            </Tag>
            {record.reviewNote && (
              <div className="text-[11px] text-slate-600 text-left">
                Ghi chú: {record.reviewNote}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Xử lý',
      key: 'reviewActions',
      width: 195,
      align: 'center',
      render: (_: unknown, record: EmployeeGoalItem) => {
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

        if (lockState.isClosed || record.status === 'APPROVED') {
          return (
            <div className="inline-flex items-center justify-center gap-1.5">
              {commentBtn}
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                Đã khóa
              </span>
            </div>
          );
        }
        if (record.status !== 'SUBMITTED') {
          return (
            <div className="inline-flex items-center justify-center gap-1.5">
              {commentBtn}
              <span className="text-xs text-slate-500">Chờ NV gửi</span>
            </div>
          );
        }
        return (
          <Space size={4}>
            {commentBtn}
            <Popconfirm
              title="Phê duyệt & Khóa mục tiêu này?"
              okText="Phê duyệt"
              cancelText="Hủy"
              onConfirm={() => handleSingleApprove(record)}
            >
              <Button
                size="small"
                type="primary"
                loading={processingId === record.id}
                className="rounded-lg bg-emerald-600 text-xs font-semibold"
              >
                Duyệt
              </Button>
            </Popconfirm>
            <Button
              size="small"
              danger
              disabled={processingId === record.id}
              onClick={() => {
                setRevisionReason('');
                setRevisionTarget({ mode: 'SINGLE', goal: record });
              }}
              className="rounded-lg text-xs font-semibold"
            >
              Sửa lại
            </Button>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="glass-card p-4 2xl:p-6 rounded-2xl space-y-5">
      {/* Sub-navigation Switcher: Team Review vs Prepared KPI Catalog */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setSubTab('review')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'review'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Rà soát & Phê duyệt KPI nhân viên
            {summary.pendingReview > 0 && (
              <Tag color="blue" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
                {summary.pendingReview}
              </Tag>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'catalog'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            Bảng KPI có sẵn (từ vấn đề sau họp)
          </button>
        </div>
      </div>

      {subTab === 'catalog' ? (
        <GoalCatalogSection
          role="MANAGER"
          periods={periods}
          selectedPeriodId={selectedPeriodId}
          onSelectPeriod={onSelectPeriod}
          teamMembers={teams}
          onAssigned={loadTeamGoals}
        />
      ) : (
        <>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
            <Target className="w-5 h-5 text-indigo-600" />
            Rà soát & Phê duyệt mục tiêu KPI đầu kỳ
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 m-0">
            Xem danh sách mục tiêu KPI nhân viên cấp dưới đã gửi, phê duyệt khóa làm căn cứ đánh giá hoặc yêu cầu sửa lại kèm lý do bắt buộc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            size="middle"
            value={selectedPeriodId ?? undefined}
            onChange={onSelectPeriod}
            popupMatchSelectWidth={false}
            placeholder="Chọn kỳ đánh giá"
            className="w-64 sm:w-72"
            options={periods.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.status})`,
            }))}
          />
          <Button
            size="middle"
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={loadTeamGoals}
            className="rounded-xl"
          >
            Làm mới
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
          <div className="text-xs font-semibold text-slate-600">Nhân sự trực thuộc</div>
          <div className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
            {summary.totalSubordinates}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
          <div className="text-xs font-semibold text-blue-700">Chờ duyệt KPI</div>
          <div className="text-xl font-black text-blue-800 tabular-nums mt-0.5">
            {summary.pendingReview}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
          <div className="text-xs font-semibold text-emerald-700">Đã duyệt & Khóa</div>
          <div className="text-xl font-black text-emerald-800 tabular-nums mt-0.5">
            {summary.approvedAll}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
          <div className="text-xs font-semibold text-amber-800">Chưa lập / Cần sửa</div>
          <div className="text-xl font-black text-amber-900 tabular-nums mt-0.5">
            {summary.notRegistered + summary.revisionRequested}
          </div>
        </div>
      </div>

      {/* Team Table */}
      <Table
        bordered
        rowKey={(r) => r.employee.id}
        loading={loading}
        columns={teamColumns}
        dataSource={teams}
        pagination={{ pageSize: 8 }}
        scroll={{ x: 940 }}
        size="middle"
      />

      {/* Drawer Review Goals for Subordinate */}
      <Drawer
        title={
          activeGroup ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Mục tiêu KPI đầu kỳ: {activeGroup.employee.fullName} ({activeGroup.employee.code})
                </div>
                <div className="text-xs font-normal text-slate-600">
                  {activeGroup.employee.position?.name} • {activeGroup.employee.department?.name}
                </div>
              </div>
              <Tag
                color={
                  AGGREGATE_GOAL_STATUS_CONFIG[activeGroup.summary.aggregateStatus]?.color ||
                  'default'
                }
                className="m-0 font-semibold"
              >
                {AGGREGATE_GOAL_STATUS_CONFIG[activeGroup.summary.aggregateStatus]?.label ||
                  activeGroup.summary.aggregateStatus}
              </Tag>
            </div>
          ) : (
            'Chi tiết mục tiêu KPI'
          )
        }
        placement="right"
        size={960}
        open={Boolean(activeGroup)}
        onClose={() => setActiveGroup(null)}
      >
        {activeGroup && (
          <div className="space-y-5">
            <Table
              bordered
              rowKey="id"
              columns={drawerColumns}
              dataSource={activeGroup.goals}
              pagination={false}
              size="small"
              scroll={{ x: 840 }}
              locale={{
                emptyText: 'Nhân viên này chưa tạo mục tiêu KPI nào trong kỳ được chọn.',
              }}
            />

            {!lockState.isClosed && activeGroup.summary.submittedCount > 0 && (
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3.5">
                <div className="text-xs font-bold text-indigo-950">
                  Xử lý nhanh toàn bộ {activeGroup.summary.submittedCount} mục tiêu đang chờ phê duyệt
                </div>
                <Input.TextArea
                  rows={2}
                  value={approveNote}
                  onChange={(e) => setApproveNote(e.target.value)}
                  placeholder="Ghi chú phê duyệt (tùy chọn khi phê duyệt)..."
                  className="rounded-xl text-xs"
                />
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 pt-3 border-t border-indigo-200/70">
                  <span className="text-xs text-slate-600">
                    Khóa KPI làm căn cứ cuối kỳ hoặc trả về nhân viên sửa lại.
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="middle"
                      danger
                      icon={<RotateCcw className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setRevisionReason('');
                        setRevisionTarget({ mode: 'TEAM', group: activeGroup });
                      }}
                      disabled={processingId === 'TEAM'}
                      className="rounded-lg font-semibold inline-flex items-center"
                    >
                      Yêu cầu sửa lại (kèm lý do)
                    </Button>

                    <Popconfirm
                      title="Phê duyệt & Khóa toàn bộ mục tiêu KPI đã nộp?"
                      description="Sau khi phê duyệt, các mục tiêu sẽ được khóa làm căn cứ đánh giá cuối kỳ."
                      okText="Phê duyệt & Khóa"
                      cancelText="Kiểm tra lại"
                      onConfirm={() => handleTeamApproveAll(activeGroup)}
                    >
                      <Button
                        size="middle"
                        type="primary"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        loading={processingId === 'TEAM'}
                        className="rounded-lg font-semibold inline-flex items-center"
                      >
                        Phê duyệt & Khóa KPI
                      </Button>
                    </Popconfirm>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Mandatory Revision Reason Modal */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-rose-700">
            <RotateCcw className="w-4 h-4" />
            Yêu cầu nhân viên chỉnh sửa lại mục tiêu KPI
          </div>
        }
        open={Boolean(revisionTarget)}
        onOk={handleConfirmRevision}
        onCancel={() => {
          setRevisionTarget(null);
          setRevisionReason('');
        }}
        confirmLoading={processingId !== null}
        okText="Gửi yêu cầu sửa lại"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        destroyOnHidden
      >
        <div className="space-y-3 my-2">
          <div className="text-xs text-slate-600">
            {revisionTarget?.mode === 'SINGLE'
              ? `Mục tiêu: "${revisionTarget.goal.title}"`
              : revisionTarget?.mode === 'TEAM'
              ? `Áp dụng cho toàn bộ mục tiêu đang chờ duyệt của ${revisionTarget.group.employee.fullName}`
              : ''}
          </div>
          <div>
            <div className="text-xs font-bold text-slate-800 mb-1">
              Ghi chú lý do yêu cầu chỉnh sửa (*)
            </div>
            <Input.TextArea
              rows={4}
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="Bắt buộc nhập rõ lý do và nội dung cần nhân viên điều chỉnh (VD: Kết quả đầu ra chưa định lượng rõ số liệu...)..."
              className="rounded-xl text-xs"
            />
          </div>
        </div>
      </Modal>
        </>
      )}
    </div>
  );
}
