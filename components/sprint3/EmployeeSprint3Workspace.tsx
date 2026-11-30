'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  message,
  Popconfirm,
  Progress,
  InputNumber,
  Tooltip,
  Empty,
  Radio,
} from 'antd';
import {
  Target,
  Plus,
  Send,
  Edit3,
  Trash2,
  CheckCircle2,
  Lock,
  UploadCloud,
  Link2,
  FileText,
  ExternalLink,
  Award,
  Save,
  BookOpen,
  History,
  AlertCircle,
  Sparkles,
  Calendar,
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

interface EmployeeSprint3WorkspaceProps {
  periods: AppraisalPeriod[];
  gradingScales: GradingScaleItem[];
}

export default function EmployeeSprint3Workspace({
  periods,
  gradingScales,
}: EmployeeSprint3WorkspaceProps) {
  const defaultPeriodId = useMemo(() => {
    const open = periods.find((p) => p.status === 'OPEN' || p.status === 'REVIEWING');
    return open?.id || periods[0]?.id || null;
  }, [periods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(defaultPeriodId);
  const [subTab, setSubTab] = useState<'goals' | 'self_eval'>('goals');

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
  // STATE: MỤC TIÊU KPI ĐẦU KỲ
  // ==========================================
  const [goals, setGoals] = useState<EmployeeGoalItem[]>([]);
  const [goalsTotalWeight, setGoalsTotalWeight] = useState<number>(0);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<EmployeeGoalItem | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [submittingGoals, setSubmittingGoals] = useState(false);
  const [goalForm] = Form.useForm();

  // ==========================================
  // STATE: PHIẾU TỰ ĐÁNH GIÁ & MINH CHỨNG
  // ==========================================
  const [form, setForm] = useState<EvaluationFormItem | null>(null);
  const [loadingForm, setLoadingForm] = useState(false);
  const [draftScores, setDraftScores] = useState<Record<number, number | null>>({});
  const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});
  const [savingSelfEval, setSavingSelfEval] = useState(false);

  // Modal đính kèm minh chứng
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [activeDetailId, setActiveDetailId] = useState<number | null>(null);
  const [evidenceMode, setEvidenceMode] = useState<'link' | 'file'>('link');
  const [evidenceFileName, setEvidenceFileName] = useState('');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState('');
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [evidenceFileObj, setEvidenceFileObj] = useState<File | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Modal xem hướng dẫn Rubric 5 mức
  const [rubricDetailModal, setRubricDetailModal] = useState<{
    name: string;
    category: string;
    behaviorGuide?: string | null;
  } | null>(null);

  // ==========================================
  // LOAD DATA
  // ==========================================
  const fetchGoals = useCallback(async (pid: number) => {
    setLoadingGoals(true);
    try {
      const res = await fetch(`/api/goals?periodId=${pid}`);
      const data = await res.json();
      if (res.ok) {
        setGoals(data.goals || []);
        setGoalsTotalWeight(Number(data.totalWeight || 0));
      } else {
        message.error(data.error || 'Không tải được mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi tải KPI');
    } finally {
      setLoadingGoals(false);
    }
  }, []);

  const fetchEvaluationForm = useCallback(async (pid: number) => {
    setLoadingForm(true);
    try {
      const res = await fetch(`/api/evaluations?periodId=${pid}`);
      const data = await res.json();
      if (res.ok && data.form) {
        const fetched: EvaluationFormItem = data.form;
        setForm(fetched);
        const scoresInit: Record<number, number | null> = {};
        const notesInit: Record<number, string> = {};
        for (const d of fetched.details) {
          scoresInit[d.id] = d.selfScore ?? null;
          notesInit[d.id] = d.note || '';
        }
        setDraftScores(scoresInit);
        setDraftNotes(notesInit);
      } else if (!res.ok) {
        message.error(data.error || 'Không tải được phiếu đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối khi tải phiếu đánh giá');
    } finally {
      setLoadingForm(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedPeriodId) return;
    fetchGoals(selectedPeriodId);
    fetchEvaluationForm(selectedPeriodId);
  }, [selectedPeriodId, fetchGoals, fetchEvaluationForm]);

  // ==========================================
  // HANDLERS: KPI GOALS
  // ==========================================
  const openCreateGoal = () => {
    setEditingGoal(null);
    goalForm.resetFields();
    const remain = Math.max(0, Math.round((100 - goalsTotalWeight) * 100) / 100);
    goalForm.setFieldsValue({
      weight: remain > 0 ? Math.min(remain, 30) : 10,
      dueDate: selectedPeriod?.goalDeadline
        ? selectedPeriod.goalDeadline.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    });
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: EmployeeGoalItem) => {
    setEditingGoal(g);
    goalForm.setFieldsValue({
      title: g.title,
      description: g.description || '',
      expectedOutput: g.expectedOutput,
      weight: g.weight,
      dueDate: g.dueDate ? new Date(g.dueDate).toISOString().slice(0, 10) : '',
    });
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async () => {
    if (!selectedPeriodId) return;
    try {
      const values = await goalForm.validateFields();
      setSavingGoal(true);
      const url = editingGoal ? `/api/goals/${editingGoal.id}` : '/api/goals';
      const method = editingGoal ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, periodId: selectedPeriodId }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setGoalModalOpen(false);
        fetchGoals(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi lưu mục tiêu KPI');
      }
    } catch {
      // validation error
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDeleteGoal = async (goalId: number) => {
    if (!selectedPeriodId) return;
    try {
      const res = await fetch(`/api/goals/${goalId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchGoals(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi xóa mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const handleSubmitGoals = async () => {
    if (!selectedPeriodId) return;
    setSubmittingGoals(true);
    try {
      const res = await fetch('/api/goals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId: selectedPeriodId }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchGoals(selectedPeriodId);
      } else {
        message.error(data.error || 'Không thể gửi mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setSubmittingGoals(false);
    }
  };

  const hasSubmittableGoals = goals.some(
    (g) => g.status === 'DRAFT' || g.status === 'REVISION_REQUESTED'
  );
  const isPeriodClosed = selectedPeriod?.status === 'CLOSED';

  // ==========================================
  // HANDLERS: SELF EVALUATION & EVIDENCES
  // ==========================================
  const isSelfFormLocked = useMemo(() => {
    if (!form) return true;
    if (isPeriodClosed) return true;
    return (
      form.status === 'SELF_SUBMITTED' ||
      form.status === 'MANAGER_REVIEWED' ||
      form.status === 'COMPLETED'
    );
  }, [form, isPeriodClosed]);

  const liveSelfScore = useMemo(() => {
    if (!form) return 0;
    return calcWeightedScoreClient(
      form.details.map((d) => ({
        weight: d.weight,
        score: draftScores[d.id],
      }))
    );
  }, [form, draftScores]);

  const livePredictedGrade = useMemo(
    () => predictGradeClient(liveSelfScore, gradingScales),
    [liveSelfScore, gradingScales]
  );

  const handleSaveOrSubmitSelfEval = async (action: 'DRAFT' | 'SUBMIT') => {
    if (!form || !selectedPeriodId) return;
    setSavingSelfEval(true);
    try {
      const payload = {
        formId: form.id,
        action,
        details: form.details.map((d) => ({
          detailId: d.id,
          selfScore: draftScores[d.id] ?? null,
          note: draftNotes[d.id] ?? '',
        })),
      };
      const res = await fetch('/api/evaluations/self', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchEvaluationForm(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi lưu phiếu tự đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ');
    } finally {
      setSavingSelfEval(false);
    }
  };

  const openEvidenceModal = (detailId: number) => {
    setActiveDetailId(detailId);
    setEvidenceMode('link');
    setEvidenceFileName('');
    setEvidenceFileUrl('');
    setEvidenceDescription('');
    setEvidenceFileObj(null);
    setEvidenceModalOpen(true);
  };

  const handleUploadEvidence = async () => {
    if (!activeDetailId || !selectedPeriodId) return;
    setUploadingEvidence(true);
    try {
      let res: Response;
      if (evidenceMode === 'file') {
        if (!evidenceFileObj) {
          message.error('Vui lòng chọn tệp từ máy tính!');
          setUploadingEvidence(false);
          return;
        }
        const fd = new FormData();
        fd.append('detailId', String(activeDetailId));
        fd.append('file', evidenceFileObj);
        if (evidenceDescription.trim()) fd.append('description', evidenceDescription.trim());
        res = await fetch('/api/evidences', { method: 'POST', body: fd });
      } else {
        if (!evidenceFileName.trim() || !evidenceFileUrl.trim()) {
          message.error('Vui lòng nhập tên tài liệu và đường dẫn URL minh chứng!');
          setUploadingEvidence(false);
          return;
        }
        res = await fetch('/api/evidences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            detailId: activeDetailId,
            fileName: evidenceFileName.trim(),
            fileUrl: evidenceFileUrl.trim(),
            description: evidenceDescription.trim() || null,
          }),
        });
      }
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setEvidenceModalOpen(false);
        fetchEvaluationForm(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi đính kèm minh chứng');
      }
    } catch {
      message.error('Lỗi kết nối khi tải minh chứng');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleDeleteEvidence = async (evidenceId: number) => {
    if (!selectedPeriodId) return;
    try {
      const res = await fetch(`/api/evidences/${evidenceId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchEvaluationForm(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi xóa minh chứng');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const parsedGuide = useMemo(() => {
    if (!rubricDetailModal?.behaviorGuide) return {};
    try {
      return JSON.parse(rubricDetailModal.behaviorGuide) as Record<string, string>;
    } catch {
      return {};
    }
  }, [rubricDetailModal]);

  return (
    <div className="space-y-5">
      {/* Thanh chọn Kỳ đánh giá & Điều hướng Sub-Tab */}
      <div className="glass-card p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubTab('goals')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'goals'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Target className="w-4 h-4" />
            1. Đăng ký mục tiêu KPI đầu kỳ
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                subTab === 'goals' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
              }`}
            >
              {goals.length}
            </span>
          </button>

          <button
            onClick={() => setSubTab('self_eval')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'self_eval'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            2. Tự đánh giá cuối kỳ & Minh chứng
            {form && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  subTab === 'self_eval' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {FORM_STATUS_META[form.status]?.label || form.status}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-600" />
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
          SUB-TAB 1: ĐĂNG KÝ KPI ĐẦU KỲ
         ========================================== */}
      {subTab === 'goals' && (
        <div className="glass-card p-6 rounded-2xl space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-600" />
                Bảng đăng ký mục tiêu KPI đầu kỳ
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Xây dựng bộ mục tiêu công việc đạt tổng trọng số <strong>100%</strong>, lưu nháp và gửi Trưởng bộ phận phê duyệt.
                {selectedPeriod?.goalDeadline && (
                  <span className="ml-2 text-indigo-700 font-semibold">
                    (Hạn đăng ký: {formatDateVN(selectedPeriod.goalDeadline)})
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isPeriodClosed && (
                <>
                  <Button
                    icon={<Plus className="w-4 h-4" />}
                    onClick={openCreateGoal}
                    disabled={goalsTotalWeight >= 100}
                    className="rounded-xl font-semibold"
                  >
                    Thêm mục tiêu KPI
                  </Button>
                  <Popconfirm
                    title="Gửi mục tiêu KPI lên Trưởng bộ phận?"
                    description="Sau khi gửi duyệt, các mục tiêu sẽ được khóa chỉnh sửa cho tới khi Trưởng bộ phận phê duyệt hoặc yêu cầu sửa."
                    okText="Gửi duyệt ngay"
                    cancelText="Hủy"
                    onConfirm={handleSubmitGoals}
                    disabled={!hasSubmittableGoals || Math.abs(goalsTotalWeight - 100) > 0.01}
                  >
                    <Button
                      type="primary"
                      icon={<Send className="w-4 h-4" />}
                      loading={submittingGoals}
                      disabled={!hasSubmittableGoals || Math.abs(goalsTotalWeight - 100) > 0.01}
                      className="rounded-xl bg-indigo-600 font-semibold"
                    >
                      Gửi Trưởng bộ phận duyệt
                    </Button>
                  </Popconfirm>
                </>
              )}
            </div>
          </div>

          {/* Thanh tiến độ tổng trọng số KPI */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">
                Tổng trọng số KPI đã phân bổ trong kỳ:
              </span>
              <span
                className={`font-mono font-extrabold text-sm ${
                  Math.abs(goalsTotalWeight - 100) <= 0.01
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }`}
              >
                {goalsTotalWeight.toFixed(1)}% / 100%
              </span>
            </div>
            <Progress
              percent={Math.min(100, goalsTotalWeight)}
              status={
                Math.abs(goalsTotalWeight - 100) <= 0.01
                  ? 'success'
                  : 'active'
              }
              strokeColor={Math.abs(goalsTotalWeight - 100) <= 0.01 ? '#10b981' : '#4f46e5'}
              showInfo={false}
            />
            {Math.abs(goalsTotalWeight - 100) > 0.01 && (
              <div className="text-[11px] text-amber-700 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                Cần bổ sung thêm {(100 - goalsTotalWeight).toFixed(1)}% trọng số để đủ điều kiện gửi duyệt KPI (bắt buộc 100%).
              </div>
            )}
          </div>

          <Table
            loading={loadingGoals}
            dataSource={goals.map((g) => ({ ...g, key: g.id }))}
            locale={{
              emptyText: (
                <Empty
                  description="Chưa có mục tiêu KPI nào trong kỳ này. Hãy nhấn 'Thêm mục tiêu KPI' để bắt đầu."
                />
              ),
            }}
            pagination={false}
            columns={[
              {
                title: 'Mục tiêu KPI & Kết quả kỳ vọng',
                key: 'title',
                render: (_: unknown, r: EmployeeGoalItem) => (
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">{r.title}</div>
                    {r.description && (
                      <div className="text-xs text-slate-500">{r.description}</div>
                    )}
                    <div className="text-xs text-indigo-700 bg-indigo-50/70 px-2 py-1 rounded border border-indigo-100 inline-block">
                      <strong>Đầu ra kỳ vọng:</strong> {r.expectedOutput}
                    </div>
                    {r.reviewNote && (
                      <div className="text-xs text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded border border-rose-200 mt-1">
                        <strong>Phản hồi của Trưởng bộ phận:</strong> {r.reviewNote}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Trọng số',
                dataIndex: 'weight',
                key: 'weight',
                width: 100,
                align: 'center' as const,
                render: (w: number) => (
                  <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                    {w}%
                  </span>
                ),
              },
              {
                title: 'Hạn hoàn thành',
                dataIndex: 'dueDate',
                key: 'dueDate',
                width: 130,
                render: (d: string) => <span className="text-xs font-medium">{formatDateVN(d)}</span>,
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                key: 'status',
                width: 190,
                render: (st: string) => {
                  const meta = GOAL_STATUS_META[st] || { label: st, color: 'default' };
                  return <Tag color={meta.color}>{meta.label}</Tag>;
                },
              },
              {
                title: 'Thao tác',
                key: 'action',
                width: 120,
                align: 'center' as const,
                render: (_: unknown, r: EmployeeGoalItem) => {
                  const canEdit =
                    !isPeriodClosed &&
                    (r.status === 'DRAFT' || r.status === 'REVISION_REQUESTED');
                  if (!canEdit) {
                    return (
                      <Tooltip title="Đã gửi duyệt hoặc đã phê duyệt (khóa chỉnh sửa)">
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="w-3.5 h-3.5" /> Đã khóa
                        </span>
                      </Tooltip>
                    );
                  }
                  return (
                    <div className="flex items-center justify-center gap-1">
                      <Tooltip title="Chỉnh sửa KPI">
                        <Button
                          type="text"
                          size="small"
                          icon={<Edit3 className="w-4 h-4 text-blue-600" />}
                          onClick={() => openEditGoal(r)}
                        />
                      </Tooltip>
                      <Popconfirm
                        title="Xóa mục tiêu KPI này?"
                        okText="Xóa"
                        cancelText="Hủy"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => handleDeleteGoal(r.id)}
                      >
                        <Button
                          type="text"
                          size="small"
                          icon={<Trash2 className="w-4 h-4 text-rose-500" />}
                        />
                      </Popconfirm>
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* ==========================================
          SUB-TAB 2: PHIẾU TỰ ĐÁNH GIÁ & MINH CHỨNG
         ========================================== */}
      {subTab === 'self_eval' && (
        <div className="space-y-5">
          {loadingForm && (
            <div className="glass-card p-8 rounded-2xl text-center text-sm text-slate-500">
              Đang tải phiếu đánh giá theo vị trí chức danh...
            </div>
          )}

          {!loadingForm && form && (
            <>
              {/* Summary Header Card */}
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Tag color={FORM_STATUS_META[form.status]?.color || 'default'}>
                        {FORM_STATUS_META[form.status]?.label || form.status}
                      </Tag>
                      {isSelfFormLocked && (
                        <Tag icon={<Lock className="w-3 h-3 inline mr-1" />} color="red">
                          Đã khóa chỉnh sửa
                        </Tag>
                      )}
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 mt-2">
                      {form.template.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Kỳ đánh giá: <strong>{form.period.name}</strong> • Hạn tự đánh giá:{' '}
                      <strong className="text-indigo-700">
                        {formatDateVN(form.period.selfReviewDeadline)}
                      </strong>
                    </p>
                  </div>

                  {/* Action Buttons */}
                  {!isSelfFormLocked && (
                    <div className="flex items-center gap-2">
                      <Button
                        icon={<Save className="w-4 h-4" />}
                        loading={savingSelfEval}
                        onClick={() => handleSaveOrSubmitSelfEval('DRAFT')}
                        className="rounded-xl font-semibold"
                      >
                        Lưu nháp
                      </Button>
                      <Popconfirm
                        title="Xác nhận nộp phiếu tự đánh giá?"
                        description="Sau khi nộp, phiếu tự đánh giá và minh chứng sẽ bị KHÓA hoàn toàn và chuyển tới Trưởng bộ phận chấm điểm."
                        okText="Nộp phiếu ngay"
                        cancelText="Kiểm tra lại"
                        onConfirm={() => handleSaveOrSubmitSelfEval('SUBMIT')}
                      >
                        <Button
                          type="primary"
                          icon={<Send className="w-4 h-4" />}
                          loading={savingSelfEval}
                          className="rounded-xl bg-emerald-600 font-semibold"
                        >
                          Nộp phiếu tự đánh giá
                        </Button>
                      </Popconfirm>
                    </div>
                  )}
                </div>

                {/* Live Scoreboard */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                    <div className="text-[11px] font-bold text-blue-600 uppercase">
                      Điểm tự chấm (Trọng số)
                    </div>
                    <div className="text-2xl font-black text-blue-900 mt-0.5">
                      {liveSelfScore.toFixed(2)}
                      <span className="text-xs font-normal text-blue-500 ml-1">/ 100</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80">
                    <div className="text-[11px] font-bold text-indigo-600 uppercase">
                      Xếp loại tự chấm dự kiến
                    </div>
                    <div className="text-2xl font-black text-indigo-900 mt-0.5">
                      Hạng {livePredictedGrade}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200/80">
                    <div className="text-[11px] font-bold text-purple-600 uppercase">
                      Điểm Trưởng bộ phận chấm
                    </div>
                    <div className="text-2xl font-black text-purple-900 mt-0.5">
                      {form.managerTotalScore !== null && form.managerTotalScore !== undefined
                        ? `${Number(form.managerTotalScore).toFixed(2)}`
                        : 'Chờ chấm'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                    <div className="text-[11px] font-bold text-emerald-600 uppercase">
                      Xếp loại chính thức
                    </div>
                    <div className="text-2xl font-black text-emerald-900 mt-0.5">
                      {form.finalGrade ? `Hạng ${form.finalGrade}` : '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Manager Review & Reward Proposal Banner (nếu đã chấm) */}
              {(form.status === 'MANAGER_REVIEWED' || form.status === 'COMPLETED') && (
                <div className="glass-card p-5 rounded-2xl border-purple-200 bg-gradient-to-r from-purple-50/60 to-indigo-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-purple-900 flex items-center gap-2 text-sm">
                      <Award className="w-5 h-5 text-purple-600" />
                      Kết quả & Nhận xét từ Trưởng bộ phận
                    </div>
                    {form.finalGrade && (
                      <Tag color="purple" className="font-bold">
                        Xếp loại chốt: Hạng {form.finalGrade} ({form.finalScore}/100)
                      </Tag>
                    )}
                  </div>
                  <div className="p-3 bg-white/90 rounded-xl border border-purple-100 text-xs text-slate-700">
                    <strong>Nhận xét của Trưởng bộ phận:</strong> {form.managerNote || '—'}
                  </div>
                  {form.rewardProposals && form.rewardProposals.length > 0 && (
                    <div className="p-3 bg-white/90 rounded-xl border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong>Đề xuất đãi ngộ gửi Hội đồng:</strong>{' '}
                        {REWARD_TYPE_LABELS[form.rewardProposals[0].type] ||
                          form.rewardProposals[0].type}{' '}
                        {form.rewardProposals[0].reason
                          ? `— "${form.rewardProposals[0].reason}"`
                          : ''}
                      </div>
                      <Tag
                        color={
                          form.rewardProposals[0].status === 'APPROVED'
                            ? 'success'
                            : form.rewardProposals[0].status === 'REJECTED'
                            ? 'error'
                            : 'processing'
                        }
                      >
                        {form.rewardProposals[0].status}
                      </Tag>
                    </div>
                  )}
                </div>
              )}

              {/* Criteria Scoring List */}
              <div className="space-y-4">
                {form.details.map((detail, idx) => {
                  const score = draftScores[detail.id];
                  const weightedContrib =
                    score !== null && score !== undefined
                      ? (((Number(score) / 5) * detail.weight)).toFixed(2)
                      : '0.00';

                  return (
                    <div
                      key={detail.id}
                      className="glass-card p-5 rounded-2xl border border-slate-200/80 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 flex-1 min-w-[260px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <Tag
                              color={
                                detail.criterion.category === 'KPI'
                                  ? 'blue'
                                  : detail.criterion.category === 'NĂNG LỰC'
                                  ? 'purple'
                                  : 'gold'
                              }
                            >
                              {detail.criterion.category}
                            </Tag>
                            <span className="font-bold text-slate-900 text-sm">
                              {detail.criterion.name}
                            </span>
                          </div>
                          {detail.criterion.description && (
                            <p className="text-xs text-slate-500">{detail.criterion.description}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-mono text-xs font-bold border border-indigo-200">
                            Trọng số: {detail.weight}%
                          </span>
                          <Button
                            size="small"
                            icon={<BookOpen className="w-3.5 h-3.5" />}
                            onClick={() => setRubricDetailModal(detail.criterion)}
                            className="rounded-lg text-xs"
                          >
                            Xem Rubric 1–5
                          </Button>
                        </div>
                      </div>

                      {/* Scoring & Note Controls */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-2 border-t border-slate-100">
                        <div className="lg:col-span-5 space-y-2">
                          <div className="text-xs font-bold text-slate-700">
                            Điểm tự đánh giá (Thang 1.0 – 5.0):
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {[1, 2, 3, 4, 5].map((lv) => (
                              <button
                                key={lv}
                                type="button"
                                disabled={isSelfFormLocked}
                                onClick={() =>
                                  setDraftScores((prev) => ({ ...prev, [detail.id]: lv }))
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                  score === lv
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                    : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-400'
                                } ${isSelfFormLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                {lv} ★
                              </button>
                            ))}
                            <InputNumber
                              min={1}
                              max={5}
                              step={0.5}
                              disabled={isSelfFormLocked}
                              value={score ?? undefined}
                              placeholder="1 - 5"
                              onChange={(val) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [detail.id]: val === null ? null : Number(val),
                                }))
                              }
                              className="w-20"
                            />
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Đóng góp vào tổng điểm:{' '}
                            <strong className="text-emerald-700 font-mono">
                              +{weightedContrib} điểm
                            </strong>
                            {detail.managerScore !== null && detail.managerScore !== undefined && (
                              <span className="ml-3 text-purple-700 font-semibold">
                                • Điểm Quản lý chấm: <strong>{detail.managerScore}/5</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="lg:col-span-7 space-y-2">
                          <div className="text-xs font-bold text-slate-700">
                            Giải trình kết quả thực tế đạt được:
                          </div>
                          <Input.TextArea
                            rows={2}
                            disabled={isSelfFormLocked}
                            value={draftNotes[detail.id] || ''}
                            onChange={(e) =>
                              setDraftNotes((prev) => ({ ...prev, [detail.id]: e.target.value }))
                            }
                            placeholder="Mô tả ngắn gọn kết quả công việc, chỉ số hoàn thành theo tiêu chí này..."
                          />
                        </div>
                      </div>

                      {/* Evidences Section */}
                      <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                            Tài liệu / Link minh chứng ({detail.evidences.length})
                          </span>
                          {!isSelfFormLocked && (
                            <Button
                              size="small"
                              type="dashed"
                              icon={<UploadCloud className="w-3.5 h-3.5" />}
                              onClick={() => openEvidenceModal(detail.id)}
                              className="rounded-lg text-xs font-semibold text-blue-600 border-blue-300"
                            >
                              Đính kèm file / link minh chứng
                            </Button>
                          )}
                        </div>

                        {detail.evidences.length === 0 ? (
                          <div className="text-[11px] text-slate-400 italic">
                            Chưa có minh chứng đính kèm cho tiêu chí này.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {detail.evidences.map((ev) => (
                              <div
                                key={ev.id}
                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs shadow-2xs"
                              >
                                <Link2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <a
                                  href={ev.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-blue-700 hover:underline flex items-center gap-1"
                                >
                                  {ev.fileName}
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                                {ev.description && (
                                  <span className="text-[11px] text-slate-400">
                                    ({ev.description})
                                  </span>
                                )}
                                {!isSelfFormLocked && (
                                  <Popconfirm
                                    title="Xóa minh chứng này?"
                                    okText="Xóa"
                                    cancelText="Hủy"
                                    okButtonProps={{ danger: true }}
                                    onConfirm={() => handleDeleteEvidence(ev.id)}
                                  >
                                    <button
                                      type="button"
                                      className="text-rose-400 hover:text-rose-600 ml-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </Popconfirm>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Approval Logs History */}
              {form.approvalLogs && form.approvalLogs.length > 0 && (
                <div className="glass-card p-5 rounded-2xl space-y-3">
                  <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-600" />
                    Nhật ký luồng phê duyệt phiếu đánh giá
                  </div>
                  <div className="space-y-2">
                    {form.approvalLogs.map((log) => (
                      <div
                        key={log.id}
                        className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <Tag color="blue">{log.action}</Tag>
                          <span className="font-semibold text-slate-800">
                            {log.actor?.employee?.fullName || log.actor?.username}
                          </span>
                          <span className="text-slate-500 ml-1.5">• {log.comment}</span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(log.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==========================================
          MODAL: THÊM / SỬA MỤC TIÊU KPI
         ========================================== */}
      <Modal
        title={editingGoal ? 'Chỉnh sửa mục tiêu KPI' : 'Thêm mới mục tiêu KPI đầu kỳ'}
        open={goalModalOpen}
        onOk={handleSaveGoal}
        onCancel={() => setGoalModalOpen(false)}
        confirmLoading={savingGoal}
        okText={editingGoal ? 'Cập nhật mục tiêu' : 'Lưu nháp mục tiêu'}
        cancelText="Hủy"
        width={600}
      >
        <Form form={goalForm} layout="vertical" className="mt-4">
          <Form.Item
            name="title"
            label="Tên mục tiêu KPI"
            rules={[{ required: true, message: 'Vui lòng nhập tên mục tiêu KPI!' }]}
          >
            <Input placeholder="VD: Hoàn thành phát triển phân hệ đánh giá hiệu suất Sprint 3" />
          </Form.Item>

          <Form.Item
            name="expectedOutput"
            label="Chỉ tiêu / Kết quả đầu ra kỳ vọng"
            rules={[{ required: true, message: 'Vui lòng nhập kết quả đầu ra cần đạt!' }]}
          >
            <Input.TextArea
              rows={2}
              placeholder="VD: Đạt 100% test cases kiểm thử, triển khai đúng hạn không phát sinh lỗi nghiêm trọng"
            />
          </Form.Item>

          <Form.Item name="description" label="Mô tả kế hoạch thực hiện (tùy chọn)">
            <Input.TextArea rows={2} placeholder="Chi tiết giải pháp hoặc các mốc triển khai..." />
          </Form.Item>

          <div className="grid grid-cols-2 gap-4">
            <Form.Item
              name="weight"
              label="Trọng số KPI (%)"
              rules={[
                { required: true, message: 'Nhập trọng số (%)' },
                { type: 'number', min: 1, max: 100, message: 'Từ 1% đến 100%' },
              ]}
            >
              <InputNumber min={1} max={100} className="w-full" suffix="%" />
            </Form.Item>

            <Form.Item
              name="dueDate"
              label="Hạn hoàn thành"
              rules={[{ required: true, message: 'Chọn hạn hoàn thành!' }]}
            >
              <Input type="date" />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* ==========================================
          MODAL: ĐÍNH KÈM FILE / LINK MINH CHỨNG
         ========================================== */}
      <Modal
        title="Đính kèm tài liệu hoặc đường dẫn minh chứng"
        open={evidenceModalOpen}
        onOk={handleUploadEvidence}
        onCancel={() => setEvidenceModalOpen(false)}
        confirmLoading={uploadingEvidence}
        okText="Lưu minh chứng"
        cancelText="Hủy"
      >
        <div className="space-y-4 mt-3">
          <Radio.Group
            value={evidenceMode}
            onChange={(e) => setEvidenceMode(e.target.value)}
            optionType="button"
            buttonStyle="solid"
          >
            <Radio.Button value="link">Gắn Link URL (Drive / Jira / GitHub)</Radio.Button>
            <Radio.Button value="file">Tải tệp lên từ máy tính</Radio.Button>
          </Radio.Group>

          {evidenceMode === 'link' ? (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">
                  Tên tài liệu minh chứng *
                </div>
                <Input
                  placeholder="VD: Báo cáo doanh số Q4.pdf hoặc PR #42"
                  value={evidenceFileName}
                  onChange={(e) => setEvidenceFileName(e.target.value)}
                />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">
                  Đường dẫn URL (bắt đầu với https://) *
                </div>
                <Input
                  placeholder="https://drive.google.com/file/d/..."
                  value={evidenceFileUrl}
                  onChange={(e) => setEvidenceFileUrl(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Chọn tệp minh chứng (tối đa 10MB):
              </div>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.zip"
                onChange={(e) => setEvidenceFileObj(e.target.files?.[0] || null)}
                className="text-xs block w-full"
              />
              {evidenceFileObj && (
                <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã chọn: {evidenceFileObj.name} (
                  {(evidenceFileObj.size / 1024).toFixed(1)} KB)
                </div>
              )}
            </div>
          )}

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1">
              Ghi chú mô tả thêm (tùy chọn)
            </div>
            <Input
              placeholder="VD: Minh chứng kết quả nghiệm thu tháng 12..."
              value={evidenceDescription}
              onChange={(e) => setEvidenceDescription(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      {/* ==========================================
          MODAL: XEM CHI TIẾT RUBRIC 5 MỨC
         ========================================== */}
      <Modal
        title={`Thang đo hành vi Rubric 5 mức: ${rubricDetailModal?.name || ''}`}
        open={Boolean(rubricDetailModal)}
        onCancel={() => setRubricDetailModal(null)}
        footer={[
          <Button key="close" onClick={() => setRubricDetailModal(null)}>
            Đóng
          </Button>,
        ]}
        width={650}
      >
        <div className="space-y-2.5 mt-3">
          {[1, 2, 3, 4, 5].map((lv) => (
            <div
              key={lv}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3"
            >
              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold text-xs shrink-0">
                Mức {lv} ★
              </span>
              <span className="text-xs text-slate-700">
                {parsedGuide[`level${lv}`] || `Mức độ đạt chuẩn ${lv}/5`}
              </span>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
