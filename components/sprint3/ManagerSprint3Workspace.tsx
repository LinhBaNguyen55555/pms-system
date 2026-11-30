'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Modal,
  message,
  Popconfirm,
  InputNumber,
  Drawer,
  Empty,
  Tooltip,
} from 'antd';
import {
  Target,
  CheckCircle2,
  XCircle,
  Award,
  Send,
  ExternalLink,
  Link2,
  FileText,
  BookOpen,
  History,
  ClipboardCheck,
  Calendar,
  AlertCircle,
  Lock,
} from 'lucide-react';
import type {
  AppraisalPeriod,
  EmployeeGoalItem,
  EvaluationFormItem,
  GradingScaleItem,
} from './types';
import {
  calcWeightedScoreClient,
  predictGradeClient,
  formatDateVN,
  GOAL_STATUS_META,
  FORM_STATUS_META,
  REWARD_TYPE_LABELS,
} from './types';

interface ManagerSprint3WorkspaceProps {
  periods: AppraisalPeriod[];
  gradingScales: GradingScaleItem[];
}

export default function ManagerSprint3Workspace({
  periods,
  gradingScales,
}: ManagerSprint3WorkspaceProps) {
  const defaultPeriodId = useMemo(() => {
    const open = periods.find((p) => p.status === 'OPEN' || p.status === 'REVIEWING');
    return open?.id || periods[0]?.id || null;
  }, [periods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(defaultPeriodId);
  const [subTab, setSubTab] = useState<'kpi_approval' | 'eval_review'>('kpi_approval');

  useEffect(() => {
    if (!selectedPeriodId && defaultPeriodId) {
      setSelectedPeriodId(defaultPeriodId);
    }
  }, [defaultPeriodId, selectedPeriodId]);

  const selectedPeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) || null,
    [periods, selectedPeriodId]
  );

  // ==========================================
  // STATE: PHÊ DUYỆT KPI ĐẦU KỲ
  // ==========================================
  const [subordinateGoals, setSubordinateGoals] = useState<EmployeeGoalItem[]>([]);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [reviewingGoal, setReviewingGoal] = useState(false);

  // Modal Yêu cầu sửa KPI kèm lý do
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionTargetGoalIds, setRevisionTargetGoalIds] = useState<number[]>([]);
  const [revisionReason, setRevisionReason] = useState('');

  // ==========================================
  // STATE: CHẤM ĐIỂM & ĐỐI CHIẾU CUỐI KỲ
  // ==========================================
  const [forms, setForms] = useState<EvaluationFormItem[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Drawer đối chiếu & chấm điểm chi tiết
  const [activeForm, setActiveForm] = useState<EvaluationFormItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [managerScores, setManagerScores] = useState<Record<number, number | null>>({});
  const [managerNote, setManagerNote] = useState('');
  const [rewardType, setRewardType] = useState<string>('NONE');
  const [rewardReason, setRewardReason] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Modal Rubric 5 mức
  const [rubricModal, setRubricModal] = useState<{
    name: string;
    behaviorGuide?: string | null;
  } | null>(null);

  const fetchManagerData = useCallback(async (pid: number) => {
    setLoadingGoals(true);
    setLoadingForms(true);
    try {
      const [gRes, fRes] = await Promise.all([
        fetch(`/api/goals?periodId=${pid}`),
        fetch(`/api/evaluations?periodId=${pid}`),
      ]);
      const [gData, fData] = await Promise.all([gRes.json(), fRes.json()]);
      if (gRes.ok) setSubordinateGoals(gData.goals || []);
      if (fRes.ok) setForms(fData.forms || []);
    } catch {
      message.error('Lỗi tải dữ liệu phê duyệt của Trưởng bộ phận');
    } finally {
      setLoadingGoals(false);
      setLoadingForms(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPeriodId) {
      fetchManagerData(selectedPeriodId);
    }
  }, [selectedPeriodId, fetchManagerData]);

  // Nhóm KPI theo từng nhân viên
  const groupedGoalsByEmp = useMemo(() => {
    const map = new Map<
      number,
      {
        employee: NonNullable<EmployeeGoalItem['employee']>;
        goals: EmployeeGoalItem[];
        totalWeight: number;
        submittedCount: number;
        approvedCount: number;
        revisionCount: number;
      }
    >();

    for (const g of subordinateGoals) {
      if (!g.employee) continue;
      if (!map.has(g.employeeId)) {
        map.set(g.employeeId, {
          employee: g.employee,
          goals: [],
          totalWeight: 0,
          submittedCount: 0,
          approvedCount: 0,
          revisionCount: 0,
        });
      }
      const entry = map.get(g.employeeId)!;
      entry.goals.push(g);
      entry.totalWeight += Number(g.weight);
      if (g.status === 'SUBMITTED') entry.submittedCount++;
      if (g.status === 'APPROVED') entry.approvedCount++;
      if (g.status === 'REVISION_REQUESTED') entry.revisionCount++;
    }

    return Array.from(map.values()).sort((a, b) => b.submittedCount - a.submittedCount);
  }, [subordinateGoals]);

  // ==========================================
  // HANDLERS: KPI APPROVAL
  // ==========================================
  const handleApproveGoals = async (goalIds: number[]) => {
    if (!selectedPeriodId || goalIds.length === 0) return;
    setReviewingGoal(true);
    try {
      const res = await fetch('/api/goals/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalIds,
          decision: 'APPROVE',
          reviewNote: 'Trưởng bộ phận đã phê duyệt mục tiêu KPI.',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchManagerData(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi phê duyệt KPI');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setReviewingGoal(false);
    }
  };

  const openRevisionModal = (goalIds: number[]) => {
    setRevisionTargetGoalIds(goalIds);
    setRevisionReason('');
    setRevisionModalOpen(true);
  };

  const handleConfirmRevision = async () => {
    if (!selectedPeriodId) return;
    if (!revisionReason.trim()) {
      message.error('Vui lòng nhập lý do yêu cầu nhân viên chỉnh sửa KPI!');
      return;
    }
    setReviewingGoal(true);
    try {
      const res = await fetch('/api/goals/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalIds: revisionTargetGoalIds,
          decision: 'REVISION_REQUESTED',
          reviewNote: revisionReason.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setRevisionModalOpen(false);
        fetchManagerData(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi gửi yêu cầu sửa KPI');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setReviewingGoal(false);
    }
  };

  // ==========================================
  // HANDLERS: EVALUATION REVIEW
  // ==========================================
  const openEvaluationDrawer = (f: EvaluationFormItem) => {
    setActiveForm(f);
    const initScores: Record<number, number | null> = {};
    for (const d of f.details) {
      initScores[d.id] = d.managerScore ?? d.selfScore ?? null;
    }
    setManagerScores(initScores);
    setManagerNote(f.managerNote || '');
    const latestReward = f.rewardProposals?.[0];
    setRewardType(latestReward ? latestReward.type : 'NONE');
    setRewardReason(latestReward?.reason || '');
    setDrawerOpen(true);
  };

  const liveManagerScore = useMemo(() => {
    if (!activeForm) return 0;
    return calcWeightedScoreClient(
      activeForm.details.map((d) => ({
        weight: d.weight,
        score: managerScores[d.id],
      }))
    );
  }, [activeForm, managerScores]);

  const livePredictedGrade = useMemo(
    () => predictGradeClient(liveManagerScore, gradingScales),
    [liveManagerScore, gradingScales]
  );

  const isReviewLocked = useMemo(() => {
    if (!activeForm) return true;
    if (selectedPeriod?.status === 'CLOSED') return true;
    if (activeForm.status === 'COMPLETED') return true;
    return activeForm.status === 'NOT_STARTED' || activeForm.status === 'DRAFT';
  }, [activeForm, selectedPeriod]);

  const handleSubmitManagerReview = async () => {
    if (!activeForm || !selectedPeriodId) return;
    if (!managerNote.trim()) {
      message.error('Nhận xét của Trưởng bộ phận là bắt buộc!');
      return;
    }
    if (rewardType !== 'NONE' && !rewardReason.trim()) {
      message.error('Vui lòng nhập lý do chi tiết cho đề xuất đãi ngộ!');
      return;
    }
    for (const d of activeForm.details) {
      const s = managerScores[d.id];
      if (s === null || s === undefined || s < 1 || s > 5) {
        message.error(`Vui lòng chấm đầy đủ điểm (1 - 5) cho tiêu chí "${d.criterion.name}"!`);
        return;
      }
    }

    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/evaluations/${activeForm.id}/manager-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          details: activeForm.details.map((d) => ({
            detailId: d.id,
            managerScore: managerScores[d.id],
          })),
          managerNote: managerNote.trim(),
          rewardProposal: {
            type: rewardType,
            reason: rewardReason.trim(),
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setDrawerOpen(false);
        fetchManagerData(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi lưu kết quả chấm điểm');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    } finally {
      setSubmittingReview(false);
    }
  };

  const filteredForms = useMemo(() => {
    if (statusFilter === 'all') return forms;
    return forms.filter((f) => f.status === statusFilter);
  }, [forms, statusFilter]);

  const stats = useMemo(() => {
    const pendingKpiCount = subordinateGoals.filter((g) => g.status === 'SUBMITTED').length;
    const waitingReviewCount = forms.filter((f) => f.status === 'SELF_SUBMITTED').length;
    const reviewedCount = forms.filter(
      (f) => f.status === 'MANAGER_REVIEWED' || f.status === 'COMPLETED'
    ).length;
    return { pendingKpiCount, waitingReviewCount, reviewedCount };
  }, [subordinateGoals, forms]);

  const parsedGuide = useMemo(() => {
    if (!rubricModal?.behaviorGuide) return {};
    try {
      return JSON.parse(rubricModal.behaviorGuide) as Record<string, string>;
    } catch {
      return {};
    }
  }, [rubricModal]);

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="glass-card p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubTab('kpi_approval')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'kpi_approval'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Target className="w-4 h-4" />
            1. Duyệt mục tiêu KPI đầu kỳ
            {stats.pendingKpiCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white">
                {stats.pendingKpiCount} chờ duyệt
              </span>
            )}
          </button>

          <button
            onClick={() => setSubTab('eval_review')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'eval_review'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            2. Chấm điểm & Đối chiếu cuối kỳ
            {stats.waitingReviewCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-900">
                {stats.waitingReviewCount} chờ chấm
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-blue-600" />
          <span className="text-xs font-semibold text-slate-600">Kỳ đánh giá:</span>
          <Select
            value={selectedPeriodId ?? undefined}
            onChange={(val) => setSelectedPeriodId(val)}
            className="w-80"
            options={periods.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.status === 'OPEN' ? 'Đang mở' : p.status === 'CLOSED' ? 'Đã đóng' : p.status})`,
            }))}
          />
        </div>
      </div>

      {/* ==========================================
          SUB-TAB 1: DUYỆT KPI ĐẦU KỲ
         ========================================== */}
      {subTab === 'kpi_approval' && (
        <div className="space-y-4">
          {loadingGoals && (
            <div className="glass-card p-8 rounded-2xl text-center text-xs text-slate-500">
              Đang tải mục tiêu KPI của nhân viên trực thuộc...
            </div>
          )}

          {!loadingGoals && groupedGoalsByEmp.length === 0 && (
            <div className="glass-card p-8 rounded-2xl">
              <Empty description="Chưa có nhân viên trực thuộc nào đăng ký mục tiêu KPI trong kỳ đánh giá này." />
            </div>
          )}

          {!loadingGoals &&
            groupedGoalsByEmp.map((group) => {
              const submittedIds = group.goals
                .filter((g) => g.status === 'SUBMITTED')
                .map((g) => g.id);

              return (
                <div
                  key={group.employee.id}
                  className="glass-card p-5 rounded-2xl border border-slate-200/80 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-xs">
                          {group.employee.code}
                        </span>
                        <span className="font-bold text-slate-900 text-base">
                          {group.employee.fullName}
                        </span>
                        <Tag color="cyan">{group.employee.position?.name}</Tag>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Tổng trọng số KPI: <strong>{group.totalWeight.toFixed(1)}%</strong> •{' '}
                        Chờ duyệt: <strong className="text-blue-600">{group.submittedCount}</strong> •{' '}
                        Đã duyệt: <strong className="text-emerald-600">{group.approvedCount}</strong> •{' '}
                        Yêu cầu sửa: <strong className="text-rose-600">{group.revisionCount}</strong>
                      </div>
                    </div>

                    {submittedIds.length > 0 && selectedPeriod?.status !== 'CLOSED' && (
                      <div className="flex items-center gap-2">
                        <Popconfirm
                          title={`Phê duyệt toàn bộ ${submittedIds.length} KPI của ${group.employee.fullName}?`}
                          okText="Phê duyệt ngay"
                          cancelText="Hủy"
                          onConfirm={() => handleApproveGoals(submittedIds)}
                        >
                          <Button
                            type="primary"
                            icon={<CheckCircle2 className="w-4 h-4" />}
                            loading={reviewingGoal}
                            className="rounded-xl bg-emerald-600 font-semibold"
                          >
                            Phê duyệt tất cả ({submittedIds.length})
                          </Button>
                        </Popconfirm>
                        <Button
                          danger
                          icon={<XCircle className="w-4 h-4" />}
                          onClick={() => openRevisionModal(submittedIds)}
                          className="rounded-xl font-semibold"
                        >
                          Yêu cầu sửa tất cả
                        </Button>
                      </div>
                    )}
                  </div>

                  <Table
                    size="small"
                    pagination={false}
                    dataSource={group.goals.map((g) => ({ ...g, key: g.id }))}
                    columns={[
                      {
                        title: 'Mục tiêu KPI & Kết quả kỳ vọng',
                        key: 'title',
                        render: (_: unknown, r: EmployeeGoalItem) => (
                          <div className="space-y-1">
                            <div className="font-bold text-slate-900 text-xs">{r.title}</div>
                            <div className="text-[11px] text-indigo-700">
                              Đầu ra: {r.expectedOutput}
                            </div>
                            {r.reviewNote && (
                              <div className="text-[11px] text-rose-600 italic">
                                Ghi chú duyệt: {r.reviewNote}
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        title: 'Trọng số',
                        dataIndex: 'weight',
                        width: 90,
                        align: 'center' as const,
                        render: (w: number) => <span className="font-mono font-bold">{w}%</span>,
                      },
                      {
                        title: 'Hạn',
                        dataIndex: 'dueDate',
                        width: 110,
                        render: (d: string) => <span className="text-xs">{formatDateVN(d)}</span>,
                      },
                      {
                        title: 'Trạng thái',
                        dataIndex: 'status',
                        width: 170,
                        render: (st: string) => {
                          const meta = GOAL_STATUS_META[st] || { label: st, color: 'default' };
                          return <Tag color={meta.color}>{meta.label}</Tag>;
                        },
                      },
                      {
                        title: 'Thao tác',
                        key: 'act',
                        width: 170,
                        align: 'center' as const,
                        render: (_: unknown, r: EmployeeGoalItem) => {
                          if (selectedPeriod?.status === 'CLOSED' || r.status === 'DRAFT') {
                            return <span className="text-[11px] text-slate-400">Chưa gửi duyệt</span>;
                          }
                          return (
                            <div className="flex items-center justify-center gap-1">
                              {r.status !== 'APPROVED' && (
                                <Button
                                  size="small"
                                  type="primary"
                                  className="bg-emerald-600 text-[11px] rounded-lg"
                                  onClick={() => handleApproveGoals([r.id])}
                                >
                                  Duyệt
                                </Button>
                              )}
                              {r.status !== 'REVISION_REQUESTED' && (
                                <Button
                                  size="small"
                                  danger
                                  className="text-[11px] rounded-lg"
                                  onClick={() => openRevisionModal([r.id])}
                                >
                                  Yêu cầu sửa
                                </Button>
                              )}
                            </div>
                          );
                        },
                      },
                    ]}
                  />
                </div>
              );
            })}
        </div>
      )}

      {/* ==========================================
          SUB-TAB 2: CHẤM ĐIỂM & ĐỐI CHIẾU CUỐI KỲ
         ========================================== */}
      {subTab === 'eval_review' && (
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                Danh sách phiếu đánh giá nhân viên trực thuộc ({filteredForms.length})
              </h3>
              <p className="text-xs text-slate-500">
                Đối chiếu điểm nhân viên tự chấm, xem tài liệu minh chứng, chấm điểm quản lý và gửi Hội đồng xét duyệt.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Lọc trạng thái:</span>
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
                className="w-56"
                options={[
                  { value: 'all', label: `Tất cả (${forms.length})` },
                  {
                    value: 'SELF_SUBMITTED',
                    label: `Chờ quản lý chấm (${stats.waitingReviewCount})`,
                  },
                  { value: 'MANAGER_REVIEWED', label: 'Đã chấm (Chờ Hội đồng)' },
                  { value: 'COMPLETED', label: 'Hoàn tất' },
                  { value: 'DRAFT', label: 'Nhân viên đang nháp' },
                  { value: 'NOT_STARTED', label: 'Chưa tự đánh giá' },
                ]}
              />
            </div>
          </div>

          <Table
            loading={loadingForms}
            dataSource={filteredForms.map((f) => ({ ...f, key: f.id }))}
            pagination={{ pageSize: 10 }}
            columns={[
              {
                title: 'Nhân viên',
                key: 'emp',
                render: (_: unknown, f: EvaluationFormItem) => (
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="font-mono text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                        {f.employee.code}
                      </span>
                      {f.employee.fullName}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {f.employee.position?.name}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Trạng thái phiếu',
                dataIndex: 'status',
                key: 'status',
                render: (st: string) => {
                  const meta = FORM_STATUS_META[st] || { label: st, color: 'default' };
                  return <Tag color={meta.color}>{meta.label}</Tag>;
                },
              },
              {
                title: 'NV Tự chấm',
                dataIndex: 'selfTotalScore',
                align: 'center' as const,
                render: (sc: number | null) =>
                  sc !== null && sc !== undefined ? (
                    <span className="font-mono font-bold text-blue-700">{sc.toFixed(2)}</span>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  ),
              },
              {
                title: 'Quản lý chấm',
                dataIndex: 'managerTotalScore',
                align: 'center' as const,
                render: (sc: number | null) =>
                  sc !== null && sc !== undefined ? (
                    <span className="font-mono font-bold text-purple-700">{sc.toFixed(2)}</span>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  ),
              },
              {
                title: 'Xếp loại',
                dataIndex: 'finalGrade',
                align: 'center' as const,
                render: (g: string | null) =>
                  g ? (
                    <Tag color={g === 'A' ? 'gold' : g === 'B' ? 'green' : g === 'C' ? 'blue' : 'red'}>
                      Hạng {g}
                    </Tag>
                  ) : (
                    '—'
                  ),
              },
              {
                title: 'Đề xuất đãi ngộ',
                key: 'reward',
                render: (_: unknown, f: EvaluationFormItem) =>
                  f.rewardProposals && f.rewardProposals.length > 0 ? (
                    <Tag color="magenta">
                      {REWARD_TYPE_LABELS[f.rewardProposals[0].type] || f.rewardProposals[0].type}
                    </Tag>
                  ) : (
                    <span className="text-xs text-slate-400">Không có</span>
                  ),
              },
              {
                title: 'Thao tác',
                key: 'action',
                align: 'center' as const,
                render: (_: unknown, f: EvaluationFormItem) => {
                  const canScore = f.status === 'SELF_SUBMITTED' || f.status === 'MANAGER_REVIEWED';
                  return (
                    <Button
                      size="small"
                      type={f.status === 'SELF_SUBMITTED' ? 'primary' : 'default'}
                      icon={<ClipboardCheck className="w-3.5 h-3.5" />}
                      onClick={() => openEvaluationDrawer(f)}
                      className={`rounded-lg text-xs font-semibold ${
                        f.status === 'SELF_SUBMITTED' ? 'bg-indigo-600' : ''
                      }`}
                    >
                      {canScore ? 'Đối chiếu & Chấm điểm' : 'Xem chi tiết'}
                    </Button>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* ==========================================
          MODAL: YÊU CẦU SỬA KPI KÈM LÝ DO BẮT BUỘC
         ========================================== */}
      <Modal
        title="Yêu cầu nhân viên chỉnh sửa mục tiêu KPI"
        open={revisionModalOpen}
        onOk={handleConfirmRevision}
        onCancel={() => setRevisionModalOpen(false)}
        confirmLoading={reviewingGoal}
        okText="Gửi yêu cầu sửa"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
      >
        <div className="space-y-3 mt-3">
          <div className="text-xs text-slate-600">
            Vui lòng ghi rõ lý do và hướng dẫn điều chỉnh để nhân viên cập nhật lại mục tiêu KPI ({revisionTargetGoalIds.length} mục tiêu):
          </div>
          <Input.TextArea
            rows={4}
            placeholder="VD: Chỉ tiêu doanh số Q4 cần cụ thể hóa bằng số liệu tối thiểu 120%, vui lòng điều chỉnh lại..."
            value={revisionReason}
            onChange={(e) => setRevisionReason(e.target.value)}
          />
        </div>
      </Modal>

      {/* ==========================================
          DRAWER: ĐỐI CHIẾU & CHẤM ĐIỂM NHÂN VIÊN
         ========================================== */}
      <Drawer
        title={
          activeForm && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-900">
                  Chấm điểm đối chiếu: {activeForm.employee.fullName} ({activeForm.employee.code})
                </span>
                <div className="text-xs font-normal text-slate-500">
                  {activeForm.template.name} • {activeForm.period.name}
                </div>
              </div>
              <Tag color={FORM_STATUS_META[activeForm.status]?.color || 'default'}>
                {FORM_STATUS_META[activeForm.status]?.label || activeForm.status}
              </Tag>
            </div>
          )
        }
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        size="large"
        styles={{ wrapper: { width: 1020 } }}
      >
        {activeForm && (
          <div className="space-y-5">
            {(activeForm.status === 'NOT_STARTED' || activeForm.status === 'DRAFT') && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Nhân viên chưa nộp phiếu tự đánh giá cuối kỳ. Bạn chỉ có thể chấm điểm đối chiếu sau khi nhân viên bấm "Nộp phiếu tự đánh giá".
              </div>
            )}

            {activeForm.status === 'COMPLETED' && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                Phiếu đánh giá này đã được Hội đồng Nhân sự (HR) phê duyệt hoàn tất và khóa chỉnh sửa.
              </div>
            )}

            {/* Score Comparison Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-[11px] font-bold text-blue-600 uppercase">
                  Điểm NV tự chấm
                </div>
                <div className="text-2xl font-black text-blue-900 mt-0.5">
                  {activeForm.selfTotalScore !== null && activeForm.selfTotalScore !== undefined
                    ? `${activeForm.selfTotalScore.toFixed(2)} / 100`
                    : 'Chưa chấm'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200">
                <div className="text-[11px] font-bold text-purple-600 uppercase">
                  Điểm Trưởng bộ phận chấm
                </div>
                <div className="text-2xl font-black text-purple-900 mt-0.5">
                  {liveManagerScore.toFixed(2)} / 100
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] font-bold text-emerald-600 uppercase">
                  Xếp loại dự kiến (Thang điểm)
                </div>
                <div className="text-2xl font-black text-emerald-900 mt-0.5">
                  Hạng {livePredictedGrade}
                </div>
              </div>
            </div>

            {/* Criteria Comparison Table */}
            <div className="space-y-3">
              {activeForm.details.map((d, idx) => (
                <div
                  key={d.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400">#{idx + 1}</span>
                      <Tag
                        color={
                          d.criterion.category === 'KPI'
                            ? 'blue'
                            : d.criterion.category === 'NĂNG LỰC'
                            ? 'purple'
                            : 'gold'
                        }
                      >
                        {d.criterion.category}
                      </Tag>
                      <span className="font-bold text-slate-900 text-sm">{d.criterion.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-xs font-bold">
                        Trọng số: {d.weight}%
                      </span>
                      <Button
                        size="small"
                        icon={<BookOpen className="w-3.5 h-3.5" />}
                        onClick={() => setRubricModal(d.criterion)}
                      >
                        Rubric
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    {/* Cột trái: Tự chấm + Minh chứng của NV */}
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700">Nhân viên tự chấm:</span>
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                          {d.selfScore !== null && d.selfScore !== undefined
                            ? `${d.selfScore} / 5 ★`
                            : 'Chưa chấm'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        <strong>Giải trình:</strong> {d.note || 'Không có ghi chú'}
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                          <FileText className="w-3 h-3 text-blue-600" /> Minh chứng ({d.evidences.length}):
                        </div>
                        {d.evidences.length === 0 ? (
                          <span className="text-[11px] text-slate-400 italic">Không có minh chứng</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {d.evidences.map((ev) => (
                              <a
                                key={ev.id}
                                href={ev.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-blue-200 text-[11px] text-blue-700 hover:underline"
                              >
                                <Link2 className="w-3 h-3" />
                                {ev.fileName}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Cột phải: Điểm Trưởng bộ phận chấm */}
                    <div className="p-3 rounded-lg bg-purple-50/40 border border-purple-200 space-y-2">
                      <div className="text-xs font-bold text-purple-900">
                        Điểm Trưởng bộ phận chấm (1.0 – 5.0):
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            disabled={isReviewLocked}
                            onClick={() =>
                              setManagerScores((prev) => ({ ...prev, [d.id]: lv }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                              managerScores[d.id] === lv
                                ? 'bg-purple-600 text-white border-purple-600'
                                : 'bg-white text-slate-700 border-slate-300 hover:border-purple-400'
                            } ${isReviewLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                          >
                            {lv} ★
                          </button>
                        ))}
                        <InputNumber
                          min={1}
                          max={5}
                          step={0.5}
                          disabled={isReviewLocked}
                          value={managerScores[d.id] ?? undefined}
                          onChange={(val) =>
                            setManagerScores((prev) => ({
                              ...prev,
                              [d.id]: val === null ? null : Number(val),
                            }))
                          }
                          className="w-20"
                        />
                      </div>
                      <div className="text-[11px] text-purple-700">
                        Đóng góp:{' '}
                        <strong className="font-mono">
                          +
                          {managerScores[d.id]
                            ? (((Number(managerScores[d.id]) / 5) * d.weight)).toFixed(2)
                            : '0.00'}{' '}
                          điểm
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Nhận xét bắt buộc & Đề xuất đãi ngộ */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div>
                <div className="text-xs font-bold text-slate-800 mb-1.5">
                  Nhận xét đánh giá tổng quát của Trưởng bộ phận <span className="text-rose-500">* (Bắt buộc)</span>
                </div>
                <Input.TextArea
                  rows={3}
                  disabled={isReviewLocked}
                  value={managerNote}
                  onChange={(e) => setManagerNote(e.target.value)}
                  placeholder="Nhận xét về mức độ hoàn thành KPI, điểm mạnh, điểm cần cải thiện của nhân viên trong kỳ..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <div className="text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-600" />
                    Đề xuất đãi ngộ gửi Hội đồng xét duyệt
                  </div>
                  <Select
                    disabled={isReviewLocked}
                    value={rewardType}
                    onChange={setRewardType}
                    className="w-full"
                    options={Object.entries(REWARD_TYPE_LABELS).map(([k, label]) => ({
                      value: k,
                      label,
                    }))}
                  />
                </div>

                {rewardType !== 'NONE' && (
                  <div>
                    <div className="text-xs font-bold text-slate-800 mb-1.5">
                      Lý do đề xuất đãi ngộ <span className="text-rose-500">*</span>
                    </div>
                    <Input
                      disabled={isReviewLocked}
                      value={rewardReason}
                      onChange={(e) => setRewardReason(e.target.value)}
                      placeholder="VD: Vượt KPI 120%, hỗ trợ hoàn thành dự án trọng điểm..."
                    />
                  </div>
                )}
              </div>

              {!isReviewLocked && (
                <div className="flex justify-end pt-2">
                  <Tooltip title="Lưu điểm, xếp loại và gửi kết quả lên Hội đồng Nhân sự (HR)">
                    <Button
                      type="primary"
                      size="large"
                      icon={<Send className="w-4 h-4" />}
                      loading={submittingReview}
                      onClick={handleSubmitManagerReview}
                      className="rounded-xl bg-indigo-600 font-bold"
                    >
                      Lưu điểm & Gửi Hội đồng xét duyệt
                    </Button>
                  </Tooltip>
                </div>
              )}
            </div>

            {/* Nhật ký phê duyệt */}
            {activeForm.approvalLogs && activeForm.approvalLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-600" />
                  Nhật ký phê duyệt
                </div>
                {activeForm.approvalLogs.map((log) => (
                  <div
                    key={log.id}
                    className="text-xs p-2.5 rounded-lg bg-white border border-slate-200 flex justify-between gap-2"
                  >
                    <div>
                      <Tag color="blue">{log.action}</Tag>
                      <span className="font-semibold">
                        {log.actor?.employee?.fullName || log.actor?.username}
                      </span>{' '}
                      • <span className="text-slate-600">{log.comment}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal xem nhanh Rubric */}
      <Modal
        title={`Rubric 5 mức: ${rubricModal?.name || ''}`}
        open={Boolean(rubricModal)}
        onCancel={() => setRubricModal(null)}
        footer={[
          <Button key="close" onClick={() => setRubricModal(null)}>
            Đóng
          </Button>,
        ]}
        width={620}
      >
        <div className="space-y-2 mt-3">
          {[1, 2, 3, 4, 5].map((lv) => (
            <div key={lv} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <strong className="text-indigo-700 mr-2">Mức {lv} ★:</strong>
              {parsedGuide[`level${lv}`] || `Mức đạt chuẩn ${lv}/5`}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
