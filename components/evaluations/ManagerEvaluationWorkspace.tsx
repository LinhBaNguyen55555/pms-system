'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  Button,
  Checkbox,
  Drawer,
  Input,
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
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  Save,
  Send,
  Star,
} from 'lucide-react';
import DirectCommentButton from '@/components/comments/DirectCommentButton';
import {
  computeWeightedScoreClient,
  formatFileSize,
  FORM_STATUS_CONFIG,
  parseRubricLevels,
  resolveGradeClient,
  REWARD_TYPE_CONFIG,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';
import AppealResolutionWorkspace from './AppealResolutionWorkspace';

interface PeriodOption {
  id: number;
  name: string;
  status: string;
}

interface MissingSubordinate {
  id: number;
  code: string;
  fullName: string;
  email: string;
  position: { id: number; name: string; code: string };
}

interface ManagerEvaluationWorkspaceProps {
  periods: PeriodOption[];
  selectedPeriodId: number | null;
  onSelectPeriod: (periodId: number) => void;
  onRemindEmployee: (periodId: number, empId: number) => Promise<void>;
}

const MANAGER_SCORE_OPTIONS = [
  { value: 1, label: '1 sao (20%)' },
  { value: 2, label: '2 sao (40%)' },
  { value: 3, label: '3 sao (60%)' },
  { value: 4, label: '4 sao (80%)' },
  { value: 5, label: '5 sao (100%)' },
];

export default function ManagerEvaluationWorkspace({
  periods,
  selectedPeriodId,
  onSelectPeriod,
  onRemindEmployee,
}: ManagerEvaluationWorkspaceProps) {
  const { message } = App.useApp();

  const [workspaceTab, setWorkspaceTab] = useState<'scoring' | 'appeals'>('scoring');
  const [pendingAppealCount, setPendingAppealCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [forms, setForms] = useState<EvaluationFormRecord[]>([]);
  const [missingSubs, setMissingSubs] = useState<MissingSubordinate[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    notStarted: 0,
    selfSubmitted: 0,
    managerReviewed: 0,
    completed: 0,
  });

  // Review Drawer State
  const [reviewingForm, setReviewingForm] = useState<EvaluationFormRecord | null>(null);
  const [mgrScores, setMgrScores] = useState<Record<number, number | null>>({});
  const [managerNote, setManagerNote] = useState('');
  const [selectedRewards, setSelectedRewards] = useState<RewardType[]>([]);
  const [rewardReasons, setRewardReasons] = useState<Record<RewardType, string>>({
    KHEN_THUONG: '',
    TANG_LUONG: '',
    DAO_TAO_LAI: '',
  });
  const [savingAction, setSavingAction] = useState<'DRAFT' | 'SUBMIT' | null>(null);
  const [confirmLateBypass, setConfirmLateBypass] = useState(false);
  const [expandedRubricDetailId, setExpandedRubricDetailId] = useState<number | null>(null);

  const loadedPeriodRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const loadTeamEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedPeriodId ? `?periodId=${selectedPeriodId}` : '';
      const res = await fetch(`/api/evaluations/team${qs}`);
      const data = await res.json();
      if (res.ok) {
        setForms(data.forms || []);
        setMissingSubs(data.missingFormSubordinates || []);
        setGradingScales(data.gradingScales || []);
        if (data.summary) setSummary(data.summary);
        loadedPeriodRef.current = data.period?.id ?? null;
        hasLoadedOnceRef.current = true;
      } else {
        message.error(data.error || 'Lỗi tải danh sách phiếu đánh giá đội ngũ');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi tải danh sách phiếu đội ngũ');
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
    fetch(`/api/evaluations/team${qs}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setForms(data.forms || []);
          setMissingSubs(data.missingFormSubordinates || []);
          setGradingScales(data.gradingScales || []);
          if (data.summary) setSummary(data.summary);
          loadedPeriodRef.current = data.period?.id ?? null;
          hasLoadedOnceRef.current = true;
        } else {
          message.error(data.error || 'Lỗi tải danh sách phiếu đánh giá đội ngũ');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối máy chủ khi tải danh sách phiếu đội ngũ');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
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

  const openReviewDrawer = (form: EvaluationFormRecord) => {
    setReviewingForm(form);
    const nextScores: Record<number, number | null> = {};
    for (const d of form.details) {
      nextScores[d.id] = d.managerScore ?? null;
    }
    setMgrScores(nextScores);
    setManagerNote(form.managerNote || '');

    const props = form.rewardProposals || [];
    const nextTypes: RewardType[] = [];
    const nextReasons: Record<RewardType, string> = {
      KHEN_THUONG: '',
      TANG_LUONG: '',
      DAO_TAO_LAI: '',
    };
    for (const p of props) {
      if (p.type === 'KHEN_THUONG' || p.type === 'TANG_LUONG' || p.type === 'DAO_TAO_LAI') {
        nextTypes.push(p.type);
        nextReasons[p.type] = p.reason || '';
      }
    }
    setSelectedRewards(nextTypes);
    setRewardReasons(nextReasons);
    setConfirmLateBypass(false);
    setExpandedRubricDetailId(null);
  };

  const liveManagerTotal = useMemo(() => {
    if (!reviewingForm) return null;
    return computeWeightedScoreClient(
      reviewingForm.details.map((d) => ({
        score: mgrScores[d.id] ?? null,
        weight: d.weight,
      }))
    );
  }, [reviewingForm, mgrScores]);

  const livePredictedGrade = useMemo(
    () => resolveGradeClient(liveManagerTotal, gradingScales),
    [liveManagerTotal, gradingScales]
  );

  const mgrScoredCount = useMemo(() => {
    if (!reviewingForm) return 0;
    return reviewingForm.details.filter((d) => {
      const val = mgrScores[d.id];
      return val !== null && val !== undefined && Number.isFinite(val);
    }).length;
  }, [reviewingForm, mgrScores]);

  const handleSaveManagerReview = async (action: 'DRAFT' | 'SUBMIT') => {
    if (!reviewingForm) return;

    const needsSelfFirst = reviewingForm.status === 'NOT_STARTED' || reviewingForm.status === 'DRAFT';
    if (needsSelfFirst && !reviewingForm.isPastSelfDeadline) {
      message.warning('Nhân viên chưa nộp bản tự đánh giá và vẫn đang trong thời hạn tự chấm!');
      return;
    }
    if (needsSelfFirst && reviewingForm.isPastSelfDeadline && !confirmLateBypass) {
      message.warning('Vui lòng tick xác nhận ngoại lệ chấm thay do nhân viên đã quá hạn tự chấm!');
      return;
    }

    if (action === 'SUBMIT') {
      if (mgrScoredCount < reviewingForm.details.length) {
        message.warning('Vui lòng chấm đủ điểm cho toàn bộ tiêu chí trước khi gửi lên hội đồng!');
        return;
      }
      if (!managerNote.trim()) {
        message.warning('Bắt buộc nhập nhận xét chi tiết về thái độ, hiệu suất và định hướng phát triển!');
        return;
      }
      for (const rType of selectedRewards) {
        if (!rewardReasons[rType]?.trim()) {
          message.warning(`Vui lòng nhập lý do đề xuất cho "${REWARD_TYPE_CONFIG[rType].label}"!`);
          return;
        }
      }
    }

    setSavingAction(action);
    try {
      const res = await fetch(`/api/evaluations/${reviewingForm.id}/manager-evaluate`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          details: reviewingForm.details.map((d) => ({
            detailId: d.id,
            managerScore: mgrScores[d.id] ?? null,
          })),
          managerNote: managerNote.trim(),
          rewardProposals: selectedRewards.map((type) => ({
            type,
            reason: rewardReasons[type]?.trim() || '',
          })),
          allowLateBypass: confirmLateBypass,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setReviewingForm(null);
        await loadTeamEvaluations();
      } else {
        message.error(data.error || 'Lỗi lưu kết quả chấm điểm');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi lưu đánh giá');
    } finally {
      setSavingAction(null);
    }
  };

  const toggleRewardType = (type: RewardType, checked: boolean) => {
    setSelectedRewards((prev) =>
      checked ? Array.from(new Set([...prev, type])) : prev.filter((item) => item !== type)
    );
  };

  const teamColumns: ColumnsType<EvaluationFormRecord> = [
    {
      title: 'Mã NV',
      dataIndex: ['employee', 'code'],
      key: 'code',
      width: 96,
      align: 'center',
      render: (code: string) => (
        <span className="tabular-nums font-bold text-[13px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
          {code}
        </span>
      ),
    },
    {
      title: 'Họ tên & Chức danh',
      key: 'employee',
      width: 240,
      render: (_, record) => (
        <div className="text-left">
          <div className="font-semibold text-slate-900 text-[13.5px]">{record.employee.fullName}</div>
          <div className="text-xs text-slate-600">{record.employee.position?.name}</div>
        </div>
      ),
    },
    {
      title: 'Trạng thái phiếu',
      dataIndex: 'status',
      key: 'status',
      width: 175,
      align: 'center',
      render: (status: string) => {
        const meta = FORM_STATUS_CONFIG[status] || { label: status, tagColor: 'default' };
        return (
          <Tag color={meta.tagColor} className="m-0 font-semibold rounded-full px-2.5">
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: 'Tự chấm',
      dataIndex: 'selfTotalScore',
      key: 'selfTotalScore',
      width: 100,
      align: 'center',
      render: (score: number | null) => (
        <span className="tabular-nums font-semibold text-slate-700">
          {score !== null ? `${score}/100` : '—'}
        </span>
      ),
    },
    {
      title: 'Điểm QL',
      dataIndex: 'managerTotalScore',
      key: 'managerTotalScore',
      width: 100,
      align: 'center',
      render: (score: number | null) => (
        <span className="tabular-nums font-bold text-indigo-700">
          {score !== null ? `${score}/100` : '—'}
        </span>
      ),
    },
    {
      title: 'Xếp loại',
      dataIndex: 'finalGrade',
      key: 'finalGrade',
      width: 96,
      align: 'center',
      render: (grade: string | null) =>
        grade ? (
          <Tag color={grade === 'A' ? 'green' : grade === 'B' ? 'blue' : grade === 'C' ? 'gold' : 'red'} className="m-0 font-black">
            Hạng {grade}
          </Tag>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'Đề xuất đãi ngộ',
      key: 'rewards',
      width: 190,
      align: 'center',
      render: (_, record) => {
        const props = record.rewardProposals || [];
        if (props.length === 0) return <span className="text-xs text-slate-500">Không đề xuất</span>;
        return (
          <div className="flex flex-wrap justify-center gap-1">
            {props.map((p) => {
              const cfg = REWARD_TYPE_CONFIG[p.type as RewardType];
              return (
                <Tag key={p.id} color={cfg?.color || 'default'} className="m-0 text-[11px] font-semibold">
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
      width: 194,
      fixed: 'right',
      align: 'center',
      render: (_, record) => {
        const locked = Boolean(record.isManagerReviewLocked);
        return (
          <Space size={6}>
            <Button
              type={locked ? 'default' : 'primary'}
              size="small"
              icon={locked ? <Eye className="w-3.5 h-3.5" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
              onClick={() => openReviewDrawer(record)}
              className={`rounded-lg text-xs font-semibold ${locked ? '' : 'bg-indigo-600'}`}
            >
              {locked ? 'Xem phiếu' : 'Chấm đối chiếu'}
            </Button>
            {(record.status === 'NOT_STARTED' || record.status === 'DRAFT') && (
              <Tooltip title="Gửi đôn đốc tự đánh giá">
                <Button
                  size="small"
                  type="text"
                  icon={<Bell className="w-3.5 h-3.5 text-amber-600" />}
                  onClick={() => onRemindEmployee(record.periodId, record.employeeId)}
                />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

  // Parallel 3-Column Comparison Table inside Review Drawer
  const comparisonColumns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí & Trọng số',
      key: 'criterion',
      width: 245,
      render: (_, record) => {
        const rubricOpen = expandedRubricDetailId === record.id;
        return (
          <div className="space-y-1.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <Tag
                color={
                  record.criterion.category === 'KPI'
                    ? 'blue'
                    : record.criterion.category === 'NĂNG LỰC'
                    ? 'purple'
                    : 'gold'
                }
                className="m-0 text-[11px] font-bold"
              >
                {record.criterion.category}
              </Tag>
              <span className="tabular-nums font-bold text-xs text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {record.weight}%
              </span>
            </div>
            <div className="font-bold text-slate-900 text-[13px] leading-snug">
              {record.criterion.name}
            </div>
            <Button
              type="link"
              size="small"
              icon={<BookOpen className="w-3 h-3" />}
              onClick={() =>
                setExpandedRubricDetailId(rubricOpen ? null : record.id)
              }
              className="p-0 h-auto text-[11.5px] font-medium"
            >
              {rubricOpen ? 'Ẩn Rubric 5 mức' : 'Xem Rubric 5 mức'}
            </Button>
            {rubricOpen && (
              <div className="mt-1 p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                {parseRubricLevels(record.criterion.behaviorGuide).map((l) => (
                  <div key={l.level} className="text-[11px] text-slate-700 leading-snug">
                    <strong className="text-slate-900">Mức {l.level}:</strong> {l.desc}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: '1. Điểm tự chấm (NV)',
      key: 'selfCol',
      width: 185,
      render: (_, record) => {
        const s = record.selfScore;
        const pts = s !== null && s !== undefined ? Math.round(((s / 5) * record.weight) * 100) / 100 : null;
        return (
          <div className="space-y-1.5 text-left">
            {s !== null && s !== undefined ? (
              <div className="flex items-center justify-between gap-2">
                <Tag color="blue" className="m-0 font-bold tabular-nums">
                  {s} / 5 sao
                </Tag>
                <span className="tabular-nums text-xs font-semibold text-blue-700">
                  {pts}/{record.weight}đ
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500 italic">NV chưa chấm điểm</span>
            )}
            {record.note && (
              <div className="text-xs text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200/80 text-justify [text-align-last:left]">
                {record.note}
              </div>
            )}
            <div>
              <DirectCommentButton
                targetType="EVALUATION_DETAIL"
                targetId={record.id}
                targetTitle={record.criterion.name}
                initialCount={record._count?.discussionComments ?? 0}
                readOnly={reviewingForm?.period?.status === 'CLOSED'}
                label="Trao đổi tiêu chí"
              />
            </div>
          </div>
        );
      },
    },
    {
      title: '2. Minh chứng đối chứng',
      key: 'evidenceCol',
      width: 220,
      render: (_, record) => {
        const evs = record.evidences || [];
        if (evs.length === 0) {
          return <div className="text-xs text-slate-500 italic text-center">Không có minh chứng</div>;
        }
        return (
          <div className="space-y-1.5 text-left">
            {evs.map((ev) => (
              <div
                key={ev.id}
                className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <a
                    href={ev.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline min-w-0 flex-1"
                  >
                    {ev.fileType === 'FILE' ? (
                      <FileText className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    )}
                    <span className="truncate">{ev.fileName}</span>
                  </a>
                  <DirectCommentButton
                    targetType="EVIDENCE"
                    targetId={ev.id}
                    targetTitle={ev.fileName}
                    initialCount={ev._count?.discussionComments ?? 0}
                    readOnly={reviewingForm?.period?.status === 'CLOSED'}
                    compact
                  />
                </div>
                {ev.fileSize ? (
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Dung lượng: {formatFileSize(ev.fileSize)}
                  </div>
                ) : null}
                {ev.description && (
                  <div className="text-[11.5px] text-slate-600 leading-snug">{ev.description}</div>
                )}
              </div>
            ))}
          </div>
        );
      },
    },
    {
      title: '3. Điểm trưởng bộ phận chấm',
      key: 'managerCol',
      width: 215,
      render: (_, record) => {
        const val = mgrScores[record.id] ?? null;
        const pts = val !== null ? Math.round(((val / 5) * record.weight) * 100) / 100 : null;
        const locked = Boolean(reviewingForm?.isManagerReviewLocked);
        return (
          <div className="space-y-1.5 text-left">
            <Select
              disabled={locked}
              value={val ?? undefined}
              placeholder="Chọn mức 1 - 5"
              onChange={(nextVal) =>
                setMgrScores((prev) => ({ ...prev, [record.id]: nextVal }))
              }
              className="w-full"
              options={MANAGER_SCORE_OPTIONS}
            />
            {pts !== null && (
              <div className="text-xs font-bold text-indigo-700 tabular-nums flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                Quy đổi: {pts} / {record.weight} điểm
              </div>
            )}
          </div>
        );
      },
    },
  ];

  const isDrawerLocked = Boolean(reviewingForm?.isManagerReviewLocked);

  return (
    <div className="glass-card p-4 2xl:p-6 rounded-2xl space-y-5">
      {/* Switcher: Chấm điểm kỳ này vs Phiên phúc khảo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setWorkspaceTab('scoring')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              workspaceTab === 'scoring'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Chấm điểm đối chiếu đội ngũ
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('appeals')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              workspaceTab === 'appeals'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareWarning className="w-3.5 h-3.5" />
            Phiên phúc khảo đội ngũ
            {pendingAppealCount > 0 && (
              <Tag color="orange" className="m-0 text-[11px] font-bold rounded-full px-1.5 tabular-nums">
                {pendingAppealCount}
              </Tag>
            )}
          </button>
        </div>
      </div>

      {workspaceTab === 'appeals' ? (
        <AppealResolutionWorkspace
          mode="MANAGER"
          periods={periods}
          onDataChanged={loadTeamEvaluations}
          onPendingCountChange={setPendingAppealCount}
        />
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                Chấm điểm đối chiếu & Đề xuất đãi ngộ đội ngũ trực thuộc
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 m-0">
                Đối chiếu song song điểm tự chấm và minh chứng của nhân viên, chấm điểm, nhận xét bắt buộc và chuyển lên hội đồng nhân sự.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                value={selectedPeriodId ?? undefined}
                onChange={onSelectPeriod}
                popupMatchSelectWidth={false}
                placeholder="Chọn kỳ đánh giá"
                className="w-72"
                options={periods.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.status})`,
                }))}
              />
              <Button
                icon={<RefreshCw className="w-4 h-4" />}
                loading={loading}
                onClick={loadTeamEvaluations}
                className="rounded-xl"
              >
                Làm mới
              </Button>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <div className="text-xs font-semibold text-slate-600">Tổng phiếu kỳ này</div>
              <div className="text-xl font-black text-slate-900 tabular-nums mt-0.5">{summary.total}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
              <div className="text-xs font-semibold text-blue-700">NV đã tự chấm (chờ QL)</div>
              <div className="text-xl font-black text-blue-800 tabular-nums mt-0.5">{summary.selfSubmitted}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-cyan-50 border border-cyan-200 text-center">
              <div className="text-xs font-semibold text-cyan-800">QL đã gửi lên HR</div>
              <div className="text-xl font-black text-cyan-900 tabular-nums mt-0.5">{summary.managerReviewed}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-xs font-semibold text-emerald-700">Hội đồng đã chốt</div>
              <div className="text-xl font-black text-emerald-800 tabular-nums mt-0.5">{summary.completed}</div>
            </div>
          </div>

          {missingSubs.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Có <strong>{missingSubs.length}</strong> nhân sự trực thuộc chưa được HR phát hành phiếu trong kỳ này (
                {missingSubs.map((m) => m.fullName).join(', ')}).
              </span>
            </div>
          )}

          {/* Forms Table */}
          <Table
            bordered
            rowKey="id"
            loading={loading}
            columns={teamColumns}
            dataSource={forms}
            pagination={{ pageSize: 8 }}
            scroll={{ x: 980 }}
            size="middle"
          />
        </>
      )}

      {/* Drawer: Chấm điểm đối chiếu 3 cột & Đề xuất đãi ngộ */}
      <Drawer
        title={
          reviewingForm ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Chấm điểm đối chiếu: {reviewingForm.employee.fullName} ({reviewingForm.employee.code})
                </div>
                <div className="text-xs font-normal text-slate-600">
                  {reviewingForm.employee.position?.name} • {reviewingForm.period.name}
                </div>
              </div>
              <Tag color={FORM_STATUS_CONFIG[reviewingForm.status]?.tagColor || 'default'} className="m-0 font-semibold">
                {FORM_STATUS_CONFIG[reviewingForm.status]?.label || reviewingForm.status}
              </Tag>
            </div>
          ) : (
            'Chấm điểm đối chiếu'
          )
        }
        placement="right"
        size={1040}
        onClose={() => setReviewingForm(null)}
        open={Boolean(reviewingForm)}
      >
        {reviewingForm && (
          <div className="space-y-6">
            {isDrawerLocked && (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-2 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                <span>
                  Phiếu đã ở chế độ chỉ đọc (đã quá hạn trưởng bộ phận duyệt, kỳ đã đóng hoặc hội đồng đã chốt).
                </span>
              </div>
            )}

            {(reviewingForm.status === 'NOT_STARTED' || reviewingForm.status === 'DRAFT') && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  reviewingForm.isPastSelfDeadline
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      reviewingForm.isPastSelfDeadline ? 'text-amber-600' : 'text-rose-600'
                    }`}
                  />
                  <span>
                    {reviewingForm.isPastSelfDeadline
                      ? 'Nhân viên đã quá hạn tự đánh giá nhưng chưa nộp phiếu. Để không bỏ sót tiến độ phòng ban, bạn cần xác nhận ngoại lệ bên dưới trước khi lưu/gửi kết quả chấm thay.'
                      : 'Nhân viên chưa hoàn tất nộp bản tự đánh giá và hiện vẫn đang trong hạn tự chấm. Vui lòng gửi thông báo đôn đốc và chờ nhân viên tự chấm xong trước khi trưởng bộ phận đánh giá đối chiếu.'}
                  </span>
                </div>
                {reviewingForm.isPastSelfDeadline && (
                  <div className="pl-6">
                    <Checkbox
                      disabled={isDrawerLocked}
                      checked={confirmLateBypass}
                      onChange={(e) => setConfirmLateBypass(e.target.checked)}
                    >
                      <span className="text-xs font-semibold text-amber-950">
                        Xác nhận ngoại lệ: chấm thay do nhân viên quá hạn tự đánh giá
                      </span>
                    </Checkbox>
                  </div>
                )}
              </div>
            )}

            {/* Approved KPI Reference (Phân hệ 4) */}
            <ApprovedGoalsReference goals={reviewingForm.approvedGoals} />

            {/* 3-Column Parallel Scoring Table */}
            <Table
              bordered
              rowKey="id"
              columns={comparisonColumns}
              dataSource={reviewingForm.details}
              pagination={false}
              scroll={{ x: 880 }}
              size="small"
            />

            {/* Score & Predicted Grade Box (5.3) */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50/70 to-blue-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-indigo-800 uppercase">
                  Kết quả trưởng bộ phận chấm & Xếp loại dự kiến
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Tự động tính từ điểm mức 1–5 nhân trọng số (%) và đối chiếu với thang xếp loại A/B/C/D.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-center">
                  <div className="text-[11px] text-slate-500 font-semibold">NV tự chấm</div>
                  <div className="text-base font-bold text-slate-800 tabular-nums">
                    {reviewingForm.selfTotalScore !== null ? `${reviewingForm.selfTotalScore}/100` : '—'}
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-white border border-indigo-200 text-center">
                  <div className="text-[11px] text-indigo-700 font-semibold">Điểm QL tính</div>
                  <div className="text-lg font-black text-indigo-800 tabular-nums">
                    {liveManagerTotal !== null ? `${liveManagerTotal}/100` : '—'}
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-center min-w-28">
                  <div className="text-[11px] opacity-90 font-semibold">Xếp loại dự kiến</div>
                  <div className="text-lg font-black tabular-nums">
                    {livePredictedGrade ? `Hạng ${livePredictedGrade.grade}` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {livePredictedGrade?.description && (
              <div className="text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
                <strong>Mô tả mức xếp loại:</strong> {livePredictedGrade.description}
              </div>
            )}

            {/* Mandatory Manager Detailed Review (5.2) */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-900">
                Nhận xét chi tiết của trưởng bộ phận (*)
              </div>
              <p className="text-xs text-slate-600 m-0">
                Bắt buộc đánh giá đầy đủ 3 khía cạnh: thái độ làm việc, hiệu suất thực tế và định hướng phát triển tiếp theo.
              </p>
              <Input.TextArea
                disabled={isDrawerLocked}
                rows={4}
                value={managerNote}
                onChange={(e) => setManagerNote(e.target.value)}
                placeholder="Ví dụ: Thái độ chủ động, hoàn thành tốt các đầu việc cốt lõi... Định hướng quý tới: nâng cao kỹ năng tối ưu quy trình..."
                className="rounded-xl"
              />
            </div>

            {/* Reward Proposals (5.3) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Award className="w-4 h-4 text-amber-600" />
                Đề xuất chế độ đãi ngộ gửi hội đồng nhân sự (tùy chọn 0, 1 hoặc nhiều phương án)
              </div>

              <div className="space-y-3">
                {(['KHEN_THUONG', 'TANG_LUONG', 'DAO_TAO_LAI'] as RewardType[]).map((type) => {
                  const cfg = REWARD_TYPE_CONFIG[type];
                  const checked = selectedRewards.includes(type);
                  return (
                    <div
                      key={type}
                      className={`p-3 rounded-xl border transition-colors ${
                        checked ? 'bg-white border-indigo-300 shadow-2xs' : 'bg-white/60 border-slate-200'
                      }`}
                    >
                      <Checkbox
                        disabled={isDrawerLocked}
                        checked={checked}
                        onChange={(e) => toggleRewardType(type, e.target.checked)}
                        className="font-semibold text-slate-900"
                      >
                        {cfg.label}
                        <span className="text-xs font-normal text-slate-500 ml-2">({cfg.hint})</span>
                      </Checkbox>

                      {checked && (
                        <div className="mt-2 pl-6">
                          <Input
                            disabled={isDrawerLocked}
                            value={rewardReasons[type]}
                            onChange={(e) =>
                              setRewardReasons((prev) => ({ ...prev, [type]: e.target.value }))
                            }
                            placeholder={`Nhập lý do đề xuất "${cfg.label}" (*)...`}
                            className="rounded-lg text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Controls */}
            {!isDrawerLocked && (() => {
              const needsSelfFirst =
                reviewingForm.status === 'NOT_STARTED' || reviewingForm.status === 'DRAFT';
              const blockedByOrder =
                needsSelfFirst && (!reviewingForm.isPastSelfDeadline || !confirmLateBypass);
              return (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <div className="text-xs text-slate-600 tabular-nums">
                  Đã chấm: <strong>{mgrScoredCount}/{reviewingForm.details.length}</strong> tiêu chí
                </div>

                <Space>
                  <Button
                    icon={<Save className="w-4 h-4" />}
                    loading={savingAction === 'DRAFT'}
                    disabled={savingAction === 'SUBMIT' || blockedByOrder}
                    onClick={() => handleSaveManagerReview('DRAFT')}
                    className="h-10 rounded-xl font-semibold"
                  >
                    Lưu nháp
                  </Button>

                  <Popconfirm
                    title="Chuyển phiếu đánh giá lên hội đồng nhân sự?"
                    description={`Điểm QL: ${liveManagerTotal ?? 0}/100 • Xếp loại dự kiến: Hạng ${livePredictedGrade?.grade || '—'}`}
                    okText="Xác nhận gửi"
                    cancelText="Kiểm tra lại"
                    disabled={blockedByOrder}
                    onConfirm={() => handleSaveManagerReview('SUBMIT')}
                  >
                    <Button
                      type="primary"
                      icon={<Send className="w-4 h-4" />}
                      loading={savingAction === 'SUBMIT'}
                      disabled={savingAction === 'DRAFT' || blockedByOrder}
                      className="h-10 rounded-xl font-semibold bg-indigo-600"
                    >
                      Hoàn tất &amp; Gửi lên hội đồng nhân sự
                    </Button>
                  </Popconfirm>
                </Space>
              </div>
              );
            })()}

            {reviewingForm.status === 'COMPLETED' && reviewingForm.councilNote && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Hội đồng đã chốt kết quả ({reviewingForm.finalScore}/100 • Hạng {reviewingForm.finalGrade}):</strong>{' '}
                  {reviewingForm.councilNote}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
