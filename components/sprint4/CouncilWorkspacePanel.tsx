'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Drawer,
  Modal,
  InputNumber,
  Radio,
  Popconfirm,
  message,
} from 'antd';
import {
  Crown,
  ShieldCheck,
  MessageSquare,
  CheckCircle2,
  Lock,
  History,
  Award,
  Sliders,
  Send,
  Calendar,
} from 'lucide-react';
import type {
  AppraisalPeriod,
  EvaluationFormItem,
  EvaluationFeedbackItem,
  GradingScaleItem,
} from '../sprint3/types';
import {
  calcWeightedScoreClient,
  predictGradeClient,
  FORM_STATUS_META,
  REWARD_TYPE_LABELS,
} from '../sprint3/types';

interface CouncilWorkspacePanelProps {
  periods: AppraisalPeriod[];
  gradingScales: GradingScaleItem[];
}

export default function CouncilWorkspacePanel({
  periods,
  gradingScales,
}: CouncilWorkspacePanelProps) {
  const defaultPeriodId = useMemo(() => {
    const open = periods.find((p) => p.status === 'OPEN' || p.status === 'REVIEWING');
    return open?.id || periods[0]?.id || null;
  }, [periods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(defaultPeriodId);
  const [subTab, setSubTab] = useState<'managers' | 'staff_review' | 'feedbacks'>('managers');

  useEffect(() => {
    if (!selectedPeriodId && defaultPeriodId) {
      setSelectedPeriodId(defaultPeriodId);
    }
  }, [defaultPeriodId, selectedPeriodId]);

  const [managerForms, setManagerForms] = useState<EvaluationFormItem[]>([]);
  const [staffForms, setStaffForms] = useState<EvaluationFormItem[]>([]);
  const [feedbacks, setFeedbacks] = useState<EvaluationFeedbackItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Drawer Hội đồng chấm Trưởng bộ phận HOẶC Rà soát/Điều chỉnh nhân viên
  const [activeForm, setActiveForm] = useState<EvaluationFormItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<'manager_score' | 'staff_review'>('manager_score');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [scoresDraft, setScoresDraft] = useState<Record<number, number | null>>({});
  const [councilNote, setCouncilNote] = useState('');
  const [adjustedScore, setAdjustedScore] = useState<number | null>(null);
  const [adjustedGrade, setAdjustedGrade] = useState<string>('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [rewardDecision, setRewardDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [rewardType, setRewardType] = useState<string>('NONE');
  const [rewardReason, setRewardReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal xử lý phản hồi
  const [activeFeedback, setActiveFeedback] = useState<EvaluationFeedbackItem | null>(null);
  const [fbModalOpen, setFbModalOpen] = useState(false);
  const [fbStatus, setFbStatus] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [fbResponse, setFbResponse] = useState('');
  const [fbNewScore, setFbNewScore] = useState<number | null>(null);
  const [fbNewGrade, setFbNewGrade] = useState<string>('');
  const [savingFb, setSavingFb] = useState(false);

  const loadAll = useCallback(async (pid: number) => {
    setLoading(true);
    try {
      const [mgrRes, stfRes, fbRes] = await Promise.all([
        fetch(`/api/evaluations?periodId=${pid}&role=MANAGER`),
        fetch(`/api/evaluations?periodId=${pid}`),
        fetch(`/api/feedbacks?periodId=${pid}`),
      ]);
      const [mgrData, stfData, fbData] = await Promise.all([
        mgrRes.json(),
        stfRes.json(),
        fbRes.json(),
      ]);
      if (mgrRes.ok) setManagerForms(mgrData.forms || []);
      if (stfRes.ok) {
        const all: EvaluationFormItem[] = stfData.forms || [];
        setStaffForms(
          all.filter(
            (f) =>
              f.employee.user?.role?.name !== 'MANAGER' &&
              (f.status === 'MANAGER_REVIEWED' || f.status === 'COMPLETED')
          )
        );
      }
      if (fbRes.ok) setFeedbacks(fbData.feedbacks || []);
    } catch {
      message.error('Lỗi tải dữ liệu Hội đồng đánh giá');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPeriodId) loadAll(selectedPeriodId);
  }, [selectedPeriodId, loadAll]);

  const openManagerScoringDrawer = (f: EvaluationFormItem) => {
    setActiveForm(f);
    setDrawerMode('manager_score');
    const scInit: Record<number, number | null> = {};
    for (const d of f.details) {
      scInit[d.id] = d.managerScore ?? d.selfScore ?? 4;
    }
    setScoresDraft(scInit);
    setCouncilNote(f.managerNote || '');
    const latestRp = f.rewardProposals?.[0];
    setRewardType(latestRp ? latestRp.type : 'NONE');
    setRewardReason(latestRp?.reason || '');
    setAdjustedScore(f.finalScore ?? null);
    setAdjustedGrade(f.finalGrade ?? '');
    setAdjustmentReason('');
    setRewardDecision('APPROVED');
    setDrawerOpen(true);
  };

  const openStaffReviewDrawer = (f: EvaluationFormItem) => {
    setActiveForm(f);
    setDrawerMode('staff_review');
    setCouncilNote(f.managerNote || '');
    const baseScore = f.finalScore ?? f.managerTotalScore ?? 0;
    const baseGrade = f.finalGrade || predictGradeClient(baseScore, gradingScales);
    setAdjustedScore(baseScore);
    setAdjustedGrade(baseGrade);
    setAdjustmentReason('');
    setRewardDecision(
      f.rewardProposals?.[0]?.status === 'REJECTED' ? 'REJECTED' : 'APPROVED'
    );
    setDrawerOpen(true);
  };

  const liveManagerScore = useMemo(() => {
    if (!activeForm) return 0;
    return calcWeightedScoreClient(
      activeForm.details.map((d) => ({ weight: d.weight, score: scoresDraft[d.id] }))
    );
  }, [activeForm, scoresDraft]);

  const liveManagerGrade = useMemo(
    () => predictGradeClient(liveManagerScore, gradingScales),
    [liveManagerScore, gradingScales]
  );

  const handleSaveCouncilDecision = async () => {
    if (!activeForm || !selectedPeriodId) return;
    setSubmitting(true);
    try {
      let payload: Record<string, unknown>;
      if (drawerMode === 'manager_score') {
        if (!councilNote.trim()) {
          message.error('Vui lòng nhập nhận xét của Hội đồng cho Trưởng bộ phận!');
          setSubmitting(false);
          return;
        }
        payload = {
          details: activeForm.details.map((d) => ({
            detailId: d.id,
            managerScore: scoresDraft[d.id],
          })),
          managerNote: councilNote.trim(),
          rewardProposal: { type: rewardType, reason: rewardReason.trim() },
          rewardDecision: 'APPROVED',
          finalize: true,
        };
      } else {
        payload = {
          adjustedFinalScore: adjustedScore,
          adjustedFinalGrade: adjustedGrade,
          adjustmentReason: adjustmentReason.trim(),
          rewardDecision,
          finalize: true,
        };
      }

      const res = await fetch(`/api/evaluations/${activeForm.id}/council-approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setDrawerOpen(false);
        loadAll(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi chốt kết quả');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchFinalize = async () => {
    if (!selectedPeriodId) return;
    setLoading(true);
    try {
      const res = await fetch('/api/evaluations/council-batch-finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: selectedPeriodId }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        loadAll(selectedPeriodId);
      } else {
        message.error(data.error || 'Không thể chốt hàng loạt');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setLoading(false);
    }
  };

  const openFeedbackModal = (fb: EvaluationFeedbackItem) => {
    setActiveFeedback(fb);
    setFbStatus('RESOLVED');
    setFbResponse(fb.response || '');
    setFbNewScore(fb.form?.finalScore ?? null);
    setFbNewGrade(fb.form?.finalGrade || '');
    setFbModalOpen(true);
  };

  const handleSaveFeedback = async () => {
    if (!activeFeedback || !selectedPeriodId) return;
    if (!fbResponse.trim()) {
      message.error('Vui lòng nhập nội dung giải trình / phản hồi!');
      return;
    }
    setSavingFb(true);
    try {
      const res = await fetch(`/api/feedbacks/${activeFeedback.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: fbStatus,
          response: fbResponse.trim(),
          ...(fbStatus === 'RESOLVED' && fbNewScore !== null
            ? { adjustedFinalScore: fbNewScore, adjustedFinalGrade: fbNewGrade }
            : {}),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setFbModalOpen(false);
        loadAll(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi xử lý phản hồi');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setSavingFb(false);
    }
  };

  const pendingStaffCount = staffForms.filter((f) => f.status === 'MANAGER_REVIEWED').length;
  const pendingFbCount = feedbacks.filter((fb) => fb.status === 'PENDING').length;

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="glass-card p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubTab('managers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'managers'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Crown className="w-4 h-4" />
            1. Hội đồng chấm Trưởng bộ phận ({managerForms.length})
          </button>

          <button
            onClick={() => setSubTab('staff_review')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'staff_review'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            2. Rà soát & Chốt kết quả NV
            {pendingStaffCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-900">
                {pendingStaffCount} chờ chốt
              </span>
            )}
          </button>

          <button
            onClick={() => setSubTab('feedbacks')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'feedbacks'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            3. Tiếp nhận & Xử lý phản hồi
            {pendingFbCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white">
                {pendingFbCount} mới
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-600" />
          <Select
            value={selectedPeriodId ?? undefined}
            onChange={setSelectedPeriodId}
            className="w-72"
            options={periods.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </div>

      {/* SUB-TAB 1: CHẤM ĐIỂM TRƯỞNG BỘ PHẬN */}
      {subTab === 'managers' && (
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              Hội đồng Nhân sự chấm điểm & xếp loại Trưởng bộ phận
            </h3>
            <p className="text-xs text-slate-500">
              Áp dụng mẫu đánh giá cấp Quản lý/Trưởng bộ phận (HEAD) cho toàn bộ 13 Trưởng phòng ban.
            </p>
          </div>

          <Table
            size="small"
            loading={loading}
            pagination={{ pageSize: 15 }}
            dataSource={managerForms.map((f) => ({ ...f, key: f.id }))}
            columns={[
              {
                title: 'Trưởng bộ phận',
                key: 'mgr',
                render: (_: unknown, f: EvaluationFormItem) => (
                  <div>
                    <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded mr-1.5">
                      {f.employee.code}
                    </span>
                    <span className="font-bold text-slate-900 text-xs">{f.employee.fullName}</span>
                    <div className="text-[11px] text-slate-500">
                      {f.employee.department?.name}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Tự chấm',
                dataIndex: 'selfTotalScore',
                align: 'center' as const,
                render: (s: number | null) =>
                  s !== null && s !== undefined ? `${s.toFixed(1)}` : '—',
              },
              {
                title: 'HĐ chấm',
                dataIndex: 'finalScore',
                align: 'center' as const,
                render: (s: number | null) =>
                  s !== null && s !== undefined ? (
                    <span className="font-mono font-bold text-indigo-700">{s.toFixed(1)}</span>
                  ) : (
                    '—'
                  ),
              },
              {
                title: 'Xếp loại',
                dataIndex: 'finalGrade',
                align: 'center' as const,
                render: (g: string | null) =>
                  g ? <Tag color="gold">Hạng {g}</Tag> : '—',
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (st: string) => {
                  const meta = FORM_STATUS_META[st] || { label: st, color: 'default' };
                  return <Tag color={meta.color}>{meta.label}</Tag>;
                },
              },
              {
                title: 'Thao tác',
                key: 'act',
                align: 'center' as const,
                render: (_: unknown, f: EvaluationFormItem) =>
                  f.status === 'COMPLETED' ? (
                    <Button size="small" onClick={() => openManagerScoringDrawer(f)}>
                      Xem kết quả (Đã khóa)
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      type="primary"
                      className="bg-indigo-600 rounded-lg text-xs"
                      onClick={() => openManagerScoringDrawer(f)}
                    >
                      Chấm điểm Trưởng phòng
                    </Button>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* SUB-TAB 2: RÀ SOÁT, ĐIỀU CHỈNH & CHỐT KẾT QUẢ NHÂN VIÊN */}
      {subTab === 'staff_review' && (
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                Hội đồng rà soát xếp loại, duyệt đãi ngộ & chốt kết quả nhân viên
              </h3>
              <p className="text-xs text-slate-500">
                Kiểm duyệt phiếu đã qua Trưởng bộ phận, điều chỉnh điểm/hạng (kèm lý do), duyệt đề xuất đãi ngộ và khóa dữ liệu chính thức.
              </p>
            </div>

            {pendingStaffCount > 0 && (
              <Popconfirm
                title={`Chốt đồng loạt ${pendingStaffCount} phiếu đang chờ Hội đồng?`}
                description="Sau khi chốt, toàn bộ kết quả & đề xuất đãi ngộ sẽ được phê duyệt chính thức và khóa chỉnh sửa vĩnh viễn."
                okText="Chốt hàng loạt"
                cancelText="Hủy"
                onConfirm={handleBatchFinalize}
              >
                <Button
                  type="primary"
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  className="bg-emerald-600 rounded-xl font-semibold"
                >
                  Chốt hàng loạt ({pendingStaffCount} phiếu)
                </Button>
              </Popconfirm>
            )}
          </div>

          <Table
            size="small"
            loading={loading}
            pagination={{ pageSize: 10 }}
            dataSource={staffForms.map((f) => ({ ...f, key: f.id }))}
            columns={[
              {
                title: 'Nhân viên',
                key: 'emp',
                render: (_: unknown, f: EvaluationFormItem) => (
                  <div>
                    <span className="font-mono text-xs font-bold text-blue-600 mr-1.5">
                      {f.employee.code}
                    </span>
                    <span className="font-bold text-slate-900 text-xs">{f.employee.fullName}</span>
                    <div className="text-[11px] text-slate-400">
                      {f.employee.department?.code} • {f.employee.position?.name}
                    </div>
                  </div>
                ),
              },
              {
                title: 'QL chấm',
                dataIndex: 'managerTotalScore',
                align: 'center' as const,
                render: (s: number | null) => (s !== null ? `${s.toFixed(1)}` : '—'),
              },
              {
                title: 'Điểm chốt',
                dataIndex: 'finalScore',
                align: 'center' as const,
                render: (s: number | null) =>
                  s !== null ? (
                    <span className="font-mono font-bold text-indigo-700">{s.toFixed(1)}</span>
                  ) : (
                    '—'
                  ),
              },
              {
                title: 'Xếp loại',
                dataIndex: 'finalGrade',
                align: 'center' as const,
                render: (g: string | null) =>
                  g ? <Tag color="purple">Hạng {g}</Tag> : '—',
              },
              {
                title: 'Đề xuất đãi ngộ',
                key: 'rp',
                render: (_: unknown, f: EvaluationFormItem) =>
                  f.rewardProposals && f.rewardProposals.length > 0 ? (
                    <Tag color="magenta">
                      {REWARD_TYPE_LABELS[f.rewardProposals[0].type] || f.rewardProposals[0].type} (
                      {f.rewardProposals[0].status})
                    </Tag>
                  ) : (
                    <span className="text-xs text-slate-400">Không có</span>
                  ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (st: string) => {
                  const meta = FORM_STATUS_META[st] || { label: st, color: 'default' };
                  return <Tag color={meta.color}>{meta.label}</Tag>;
                },
              },
              {
                title: 'Thao tác',
                key: 'act',
                align: 'center' as const,
                render: (_: unknown, f: EvaluationFormItem) => (
                  <Button
                    size="small"
                    type={f.status === 'MANAGER_REVIEWED' ? 'primary' : 'default'}
                    icon={<Sliders className="w-3.5 h-3.5" />}
                    onClick={() => openStaffReviewDrawer(f)}
                    className={`rounded-lg text-xs ${
                      f.status === 'MANAGER_REVIEWED' ? 'bg-indigo-600' : ''
                    }`}
                  >
                    {f.status === 'COMPLETED' ? 'Xem nhật ký' : 'Rà soát & Chốt'}
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* SUB-TAB 3: TIẾP NHẬN & XỬ LÝ PHẢN HỒI */}
      {subTab === 'feedbacks' && (
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-purple-600" />
              Tiếp nhận & Xử lý Phản hồi / Kiến nghị kết quả đánh giá
            </h3>
            <p className="text-xs text-slate-500">
              Xem xét các kiến nghị sau công bố kết quả, nhập giải trình xử lý và điều chỉnh điểm phúc khảo (nếu có).
            </p>
          </div>

          <Table
            size="small"
            loading={loading}
            dataSource={feedbacks.map((fb) => ({ ...fb, key: fb.id }))}
            columns={[
              {
                title: 'Nhân sự gửi kiến nghị',
                key: 'emp',
                render: (_: unknown, fb: EvaluationFeedbackItem) => (
                  <div>
                    <span className="font-mono text-xs font-bold text-blue-600 mr-1.5">
                      {fb.employee?.code}
                    </span>
                    <span className="font-bold text-xs">{fb.employee?.fullName}</span>
                    <div className="text-[11px] text-slate-400">
                      {fb.employee?.department?.code} • {fb.form?.period?.name}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Kết quả hiện tại',
                key: 'res',
                align: 'center' as const,
                render: (_: unknown, fb: EvaluationFeedbackItem) => (
                  <span className="font-mono text-xs font-bold">
                    {fb.form?.finalScore ?? '—'} (Hạng {fb.form?.finalGrade || '—'})
                  </span>
                ),
              },
              {
                title: 'Nội dung phản hồi',
                dataIndex: 'content',
                render: (c: string) => <span className="text-xs text-slate-800">{c}</span>,
              },
              {
                title: 'Giải trình của Hội đồng',
                dataIndex: 'response',
                render: (r: string | null) => (
                  <span className="text-xs text-emerald-700">{r || '—'}</span>
                ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (st: string) => (
                  <Tag
                    color={
                      st === 'RESOLVED' ? 'success' : st === 'REJECTED' ? 'error' : 'processing'
                    }
                  >
                    {st === 'PENDING'
                      ? 'Chờ xử lý'
                      : st === 'RESOLVED'
                      ? 'Đã giải quyết'
                      : 'Từ chối'}
                  </Tag>
                ),
              },
              {
                title: 'Xử lý',
                key: 'act',
                align: 'center' as const,
                render: (_: unknown, fb: EvaluationFeedbackItem) => (
                  <Button
                    size="small"
                    type={fb.status === 'PENDING' ? 'primary' : 'default'}
                    onClick={() => openFeedbackModal(fb)}
                    className={`rounded-lg text-xs ${
                      fb.status === 'PENDING' ? 'bg-purple-600' : ''
                    }`}
                  >
                    {fb.status === 'PENDING' ? 'Xử lý ngay' : 'Cập nhật'}
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* DRAWER CHẤM TRƯỞNG BỘ PHẬN / RÀ SOÁT NHÂN VIÊN */}
      <Drawer
        title={
          activeForm && (
            <div>
              <div className="font-bold text-slate-900">
                {drawerMode === 'manager_score'
                  ? `Hội đồng chấm điểm Trưởng bộ phận: ${activeForm.employee.fullName}`
                  : `Hội đồng rà soát & chốt kết quả: ${activeForm.employee.fullName}`}
              </div>
              <div className="text-xs font-normal text-slate-500">
                {activeForm.employee.code} • {activeForm.employee.department?.name} •{' '}
                {activeForm.period.name}
              </div>
            </div>
          )
        }
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        size="large"
        styles={{ wrapper: { width: 920 } }}
      >
        {activeForm && (
          <div className="space-y-5">
            {activeForm.status === 'COMPLETED' && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Phiếu đánh giá này đã được chốt chính thức và khóa dữ liệu vĩnh viễn.
              </div>
            )}

            {drawerMode === 'manager_score' ? (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-[11px] font-bold text-blue-600">Tự chấm</div>
                    <div className="text-xl font-black text-blue-900">
                      {activeForm.selfTotalScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                    <div className="text-[11px] font-bold text-indigo-600">Điểm Hội đồng</div>
                    <div className="text-xl font-black text-indigo-900">
                      {liveManagerScore.toFixed(2)} / 100
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] font-bold text-emerald-600">Xếp loại chốt</div>
                    <div className="text-xl font-black text-emerald-900">
                      Hạng {liveManagerGrade}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {activeForm.details.map((d, idx) => (
                    <div
                      key={d.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex-1 min-w-[240px]">
                        <div className="text-xs font-bold text-slate-900">
                          #{idx + 1}. {d.criterion.name}{' '}
                          <span className="font-mono text-indigo-600">({d.weight}%)</span>
                        </div>
                        {d.selfScore && (
                          <div className="text-[11px] text-slate-500">
                            Trưởng phòng tự chấm: {d.selfScore}/5
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            disabled={activeForm.status === 'COMPLETED'}
                            onClick={() =>
                              setScoresDraft((prev) => ({ ...prev, [d.id]: lv }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              scoresDraft[d.id] === lv
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            {lv}★
                          </button>
                        ))}
                        <InputNumber
                          min={1}
                          max={5}
                          step={0.5}
                          disabled={activeForm.status === 'COMPLETED'}
                          value={scoresDraft[d.id] ?? undefined}
                          onChange={(v) =>
                            setScoresDraft((p) => ({
                              ...p,
                              [d.id]: v === null ? null : Number(v),
                            }))
                          }
                          className="w-20"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-800 mb-1">
                      Nhận xét của Hội đồng Nhân sự *
                    </div>
                    <Input.TextArea
                      rows={3}
                      disabled={activeForm.status === 'COMPLETED'}
                      value={councilNote}
                      onChange={(e) => setCouncilNote(e.target.value)}
                      placeholder="Đánh giá mức độ hoàn thành KPI phòng ban & năng lực quản lý điều hành..."
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800 mb-1">Đề xuất đãi ngộ</div>
                      <Select
                        disabled={activeForm.status === 'COMPLETED'}
                        value={rewardType}
                        onChange={setRewardType}
                        className="w-full"
                        options={Object.entries(REWARD_TYPE_LABELS).map(([k, v]) => ({
                          value: k,
                          label: v,
                        }))}
                      />
                    </div>
                    {rewardType !== 'NONE' && (
                      <div>
                        <div className="text-xs font-bold text-slate-800 mb-1">Lý do đãi ngộ</div>
                        <Input
                          disabled={activeForm.status === 'COMPLETED'}
                          value={rewardReason}
                          onChange={(e) => setRewardReason(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Staff Review & Adjustment */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-[11px] font-bold text-blue-600">NV tự chấm</div>
                    <div className="text-xl font-black text-blue-900">
                      {activeForm.selfTotalScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                    <div className="text-[11px] font-bold text-purple-600">Trưởng bộ phận chấm</div>
                    <div className="text-xl font-black text-purple-900">
                      {activeForm.managerTotalScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] font-bold text-emerald-600">Xếp loại QL đề xuất</div>
                    <div className="text-xl font-black text-emerald-900">
                      Hạng {activeForm.finalGrade || '—'}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <strong>Nhận xét Trưởng bộ phận:</strong> {activeForm.managerNote || '—'}
                </div>

                <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-3">
                  <div className="font-bold text-indigo-900 text-xs flex items-center gap-1.5">
                    <Sliders className="w-4 h-4" />
                    Hội đồng rà soát & điều chỉnh kết quả chính thức
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-semibold mb-1">Điểm chốt chính thức (0–100)</div>
                      <InputNumber
                        min={0}
                        max={100}
                        step={0.5}
                        disabled={activeForm.status === 'COMPLETED'}
                        value={adjustedScore ?? undefined}
                        onChange={(v) => {
                          const num = v === null ? 0 : Number(v);
                          setAdjustedScore(num);
                          setAdjustedGrade(predictGradeClient(num, gradingScales));
                        }}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-semibold mb-1">Xếp loại chính thức</div>
                      <Select
                        disabled={activeForm.status === 'COMPLETED'}
                        value={adjustedGrade}
                        onChange={setAdjustedGrade}
                        className="w-full"
                        options={['A', 'B', 'C', 'D'].map((g) => ({
                          value: g,
                          label: `Hạng ${g}`,
                        }))}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold mb-1">
                      Lý do điều chỉnh (bắt buộc nếu sửa điểm/xếp loại khác đề xuất của Trưởng bộ phận)
                    </div>
                    <Input.TextArea
                      rows={2}
                      disabled={activeForm.status === 'COMPLETED'}
                      value={adjustmentReason}
                      onChange={(e) => setAdjustmentReason(e.target.value)}
                      placeholder="VD: Cân đối theo hạn mức loại A toàn công ty hoặc bổ sung thưởng sáng kiến..."
                    />
                  </div>
                </div>

                {activeForm.rewardProposals && activeForm.rewardProposals.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <Award className="w-4 h-4" />
                      Phê duyệt đề xuất đãi ngộ từ Trưởng bộ phận
                    </div>
                    <div className="text-xs text-slate-700">
                      <strong>Loại:</strong>{' '}
                      {REWARD_TYPE_LABELS[activeForm.rewardProposals[0].type] ||
                        activeForm.rewardProposals[0].type}
                      <br />
                      <strong>Lý do:</strong> {activeForm.rewardProposals[0].reason || '—'}
                    </div>
                    <Radio.Group
                      disabled={activeForm.status === 'COMPLETED'}
                      value={rewardDecision}
                      onChange={(e) => setRewardDecision(e.target.value)}
                    >
                      <Radio value="APPROVED">Phê duyệt đãi ngộ (APPROVED)</Radio>
                      <Radio value="REJECTED">Từ chối đãi ngộ (REJECTED)</Radio>
                    </Radio.Group>
                  </div>
                )}
              </>
            )}

            {activeForm.status !== 'COMPLETED' && (
              <div className="flex justify-end">
                <Button
                  type="primary"
                  size="large"
                  icon={<Send className="w-4 h-4" />}
                  loading={submitting}
                  onClick={handleSaveCouncilDecision}
                  className="bg-emerald-600 rounded-xl font-bold"
                >
                  Chốt kết quả chính thức & Khóa dữ liệu
                </Button>
              </div>
            )}

            {/* Approval Logs */}
            {activeForm.approvalLogs && activeForm.approvalLogs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-600" />
                  Nhật ký phê duyệt (Audit Log)
                </div>
                {activeForm.approvalLogs.map((log) => (
                  <div
                    key={log.id}
                    className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between gap-2"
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

      {/* MODAL XỬ LÝ PHẢN HỒI */}
      <Modal
        title="Tiếp nhận & Xử lý Phản hồi kết quả đánh giá"
        open={fbModalOpen}
        onOk={handleSaveFeedback}
        onCancel={() => setFbModalOpen(false)}
        confirmLoading={savingFb}
        okText="Lưu quyết định xử lý"
        cancelText="Hủy"
      >
        {activeFeedback && (
          <div className="space-y-3 mt-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <strong>Nhân sự:</strong> {activeFeedback.employee?.code} -{' '}
              {activeFeedback.employee?.fullName}
              <br />
              <strong>Nội dung kiến nghị:</strong> {activeFeedback.content}
            </div>

            <div>
              <div className="text-xs font-bold mb-1">Quyết định xử lý</div>
              <Radio.Group value={fbStatus} onChange={(e) => setFbStatus(e.target.value)}>
                <Radio value="RESOLVED">Chấp nhận / Đã giải quyết (RESOLVED)</Radio>
                <Radio value="REJECTED">Giữ nguyên kết quả / Từ chối (REJECTED)</Radio>
              </Radio.Group>
            </div>

            {fbStatus === 'RESOLVED' && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-indigo-50/50 border border-indigo-200">
                <div>
                  <div className="text-xs font-semibold mb-1">Điều chỉnh điểm (nếu có)</div>
                  <InputNumber
                    min={0}
                    max={100}
                    step={0.5}
                    value={fbNewScore ?? undefined}
                    onChange={(v) => {
                      const num = v === null ? null : Number(v);
                      setFbNewScore(num);
                      if (num !== null) {
                        setFbNewGrade(predictGradeClient(num, gradingScales));
                      }
                    }}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold mb-1">Điều chỉnh xếp loại</div>
                  <Select
                    value={fbNewGrade}
                    onChange={setFbNewGrade}
                    className="w-full"
                    options={['A', 'B', 'C', 'D'].map((g) => ({ value: g, label: `Hạng ${g}` }))}
                  />
                </div>
              </div>
            )}

            <div>
              <div className="text-xs font-bold mb-1">Nội dung giải trình trả lời nhân sự *</div>
              <Input.TextArea
                rows={3}
                value={fbResponse}
                onChange={(e) => setFbResponse(e.target.value)}
                placeholder="Ghi rõ kết luận của Hội đồng đối với phản hồi của nhân sự..."
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
