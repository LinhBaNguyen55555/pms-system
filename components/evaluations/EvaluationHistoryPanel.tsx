'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Button, Drawer, Input, Select, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  History,
  MessageSquareWarning,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  FEEDBACK_STATUS_CONFIG,
  FORM_STATUS_CONFIG,
  formatFileSize,
  resolveGradeClient,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
} from './types';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';
import EvaluationResultComparisonBlock from './EvaluationResultComparisonBlock';
import DirectCommentButton from '@/components/comments/DirectCommentButton';

interface HistorySummary {
  totalPeriods: number;
  completedCount: number;
  confirmedCount: number;
  averageFinalScore: number | null;
  bestGrade: string | null;
  openAppealsCount: number;
  totalAppealsCount: number;
}

interface EvaluationHistoryPanelProps {
  onFormChanged?: () => Promise<void>;
  refreshTrigger?: number;
}

const EMPTY_SUMMARY: HistorySummary = {
  totalPeriods: 0,
  completedCount: 0,
  confirmedCount: 0,
  averageFinalScore: null,
  bestGrade: null,
  openAppealsCount: 0,
  totalAppealsCount: 0,
};

export default function EvaluationHistoryPanel({
  onFormChanged,
  refreshTrigger = 0,
}: EvaluationHistoryPanelProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [forms, setForms] = useState<EvaluationFormRecord[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [summary, setSummary] = useState<HistorySummary>(EMPTY_SUMMARY);

  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');

  const [detailForm, setDetailForm] = useState<EvaluationFormRecord | null>(null);

  const loadHistory = useCallback(
    async (syncDetailId?: number) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (yearFilter !== 'ALL') params.set('year', yearFilter);
        if (statusFilter !== 'ALL') params.set('status', statusFilter);

        const res = await fetch(`/api/evaluations/history?${params.toString()}`);
        const data = await res.json();
        if (res.ok) {
          const list: EvaluationFormRecord[] = data.forms || [];
          setForms(list);
          setAvailableYears(data.availableYears || []);
          setGradingScales(data.gradingScales || []);
          setSummary(data.summary || EMPTY_SUMMARY);
          if (syncDetailId) {
            const matched = list.find((item) => item.id === syncDetailId);
            if (matched) setDetailForm(matched);
          }
        } else {
          message.error(data.error || 'Không thể tải lịch sử đánh giá');
        }
      } catch {
        message.error('Lỗi kết nối khi tải lịch sử đánh giá');
      } finally {
        setLoading(false);
      }
    },
    [message, statusFilter, yearFilter]
  );

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (yearFilter !== 'ALL') params.set('year', yearFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);

    fetch(`/api/evaluations/history?${params.toString()}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setForms(data.forms || []);
          setAvailableYears(data.availableYears || []);
          setGradingScales(data.gradingScales || []);
          setSummary(data.summary || EMPTY_SUMMARY);
        } else {
          message.error(data.error || 'Không thể tải lịch sử đánh giá');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối khi tải lịch sử đánh giá');
      });

    return () => {
      ignore = true;
    };
  }, [yearFilter, statusFilter, refreshTrigger, message]);

  const filteredForms = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return forms;
    return forms.filter(
      (f) =>
        f.period.name.toLowerCase().includes(q) ||
        (f.template?.name || '').toLowerCase().includes(q) ||
        (f.finalGrade || '').toLowerCase().includes(q)
    );
  }, [forms, searchText]);

  const handleDrawerRefresh = async () => {
    await loadHistory(detailForm?.id);
    if (onFormChanged) {
      await onFormChanged();
    }
  };

  const historyColumns: ColumnsType<EvaluationFormRecord> = [
    {
      title: 'Kỳ đánh giá',
      key: 'period',
      width: 260,
      render: (_, record) => (
        <div className="space-y-1 text-left">
          <div className="font-bold text-slate-900 text-[13px]">{record.period.name}</div>
          <div className="text-xs text-slate-600">
            Mẫu: {record.template?.name || 'Mẫu đánh giá chuẩn'}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
            <span>
              {new Date(record.period.startDate).toLocaleDateString('vi-VN')} –{' '}
              {new Date(record.period.endDate).toLocaleDateString('vi-VN')}
            </span>
            <Tag
              color={
                record.period.status === 'CLOSED'
                  ? 'default'
                  : record.period.status === 'OPEN'
                  ? 'green'
                  : 'blue'
              }
              className="m-0 text-[10px] font-bold rounded-full px-1.5"
            >
              {record.period.status}
            </Tag>
          </div>
        </div>
      ),
    },
    {
      title: 'Năm',
      key: 'year',
      width: 80,
      align: 'center',
      render: (_, record) => (
        <span className="font-bold text-slate-700 tabular-nums">
          {new Date(record.period.startDate).getFullYear()}
        </span>
      ),
    },
    {
      title: 'Tự chấm',
      dataIndex: 'selfTotalScore',
      key: 'selfTotalScore',
      width: 105,
      align: 'center',
      render: (val: number | null) =>
        val !== null && val !== undefined ? (
          <span className="font-semibold text-blue-700 tabular-nums">{val} / 100</span>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'QL / HĐ chấm',
      dataIndex: 'managerTotalScore',
      key: 'managerTotalScore',
      width: 115,
      align: 'center',
      render: (val: number | null) =>
        val !== null && val !== undefined ? (
          <span className="font-semibold text-cyan-800 tabular-nums">{val} / 100</span>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'Chung cuộc',
      dataIndex: 'finalScore',
      key: 'finalScore',
      width: 110,
      align: 'center',
      render: (val: number | null) =>
        val !== null && val !== undefined ? (
          <span className="font-black text-emerald-700 tabular-nums">{val} / 100</span>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'Xếp loại',
      key: 'finalGrade',
      width: 105,
      align: 'center',
      render: (_, record) => {
        const effScore = record.finalScore ?? record.managerTotalScore ?? null;
        const grade =
          record.finalGrade ||
          (effScore !== null ? resolveGradeClient(effScore, gradingScales)?.grade || null : null);
        if (!grade) return <span className="text-slate-500">—</span>;
        const color =
          grade === 'A'
            ? 'emerald'
            : grade === 'B'
            ? 'blue'
            : grade === 'C'
            ? 'gold'
            : 'red';
        return (
          <Tag color={color} className="m-0 font-black px-2.5 py-0.5 rounded-full">
            Hạng {grade}
          </Tag>
        );
      },
    },
    {
      title: 'Xác nhận & Phúc khảo',
      key: 'confirmationAndFeedback',
      width: 195,
      align: 'center',
      render: (_, record) => {
        const statusMeta = FORM_STATUS_CONFIG[record.status] || {
          label: record.status,
          tagColor: 'default',
        };
        const latestFeedback = record.feedbacks?.[0];
        const fbMeta = latestFeedback
          ? FEEDBACK_STATUS_CONFIG[latestFeedback.status] || {
              label: latestFeedback.status,
              tagColor: 'default',
            }
          : null;

        return (
          <div className="flex flex-col items-center gap-1">
            <Tag color={statusMeta.tagColor} className="m-0 font-semibold rounded-full text-[11px]">
              {statusMeta.label}
            </Tag>
            {record.confirmedAt && (
              <Tag color="green" className="m-0 font-bold rounded-full text-[11px]">
                Đã xác nhận kết quả
              </Tag>
            )}
            {fbMeta && (
              <Tag color={fbMeta.tagColor} className="m-0 font-bold rounded-full text-[11px]">
                {fbMeta.label}
              </Tag>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 155,
      align: 'center',
      render: (_, record) => {
        const pendingFb = record.feedbacks?.some((f) => f.status === 'PENDING');
        const needsAction = record.status === 'COMPLETED' && !record.confirmedAt && !pendingFb;
        return (
          <Button
            size="small"
            type={needsAction ? 'primary' : 'default'}
            icon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => setDetailForm(record)}
            className={`rounded-lg text-xs font-semibold ${
              needsAction ? 'bg-indigo-600' : ''
            }`}
          >
            Xem đối chiếu
          </Button>
        );
      },
    },
  ];

  const detailColumns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí đánh giá',
      key: 'criterion',
      width: 260,
      render: (_, record) => (
        <div className="space-y-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag
              color={
                record.criterion.category === 'KPI'
                  ? 'blue'
                  : record.criterion.category === 'NĂNG LỰC'
                  ? 'purple'
                  : 'gold'
              }
              className="m-0 text-[10px] font-bold"
            >
              {record.criterion.category}
            </Tag>
            <span className="font-bold text-slate-900 text-xs">{record.criterion.name}</span>
          </div>
          {record.criterion.description && (
            <div className="text-[11.5px] text-slate-600 leading-relaxed text-justify [text-align-last:left]">
              {record.criterion.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trọng số',
      dataIndex: 'weight',
      key: 'weight',
      width: 85,
      align: 'center',
      render: (w: number) => (
        <span className="font-bold text-slate-800 tabular-nums">{w}%</span>
      ),
    },
    {
      title: 'Tự chấm',
      key: 'selfScore',
      width: 110,
      align: 'center',
      render: (_, record) =>
        record.selfScore !== null && record.selfScore !== undefined ? (
          <div>
            <Tag color="blue" className="m-0 font-bold tabular-nums">
              {record.selfScore} / 5 sao
            </Tag>
            <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
              {Math.round(((record.selfScore / 5) * record.weight) * 100) / 100} / {record.weight}đ
            </div>
          </div>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'QL / HĐ duyệt',
      key: 'managerScore',
      width: 115,
      align: 'center',
      render: (_, record) =>
        record.managerScore !== null && record.managerScore !== undefined ? (
          <div>
            <Tag color="cyan" className="m-0 font-bold tabular-nums">
              {record.managerScore} / 5 sao
            </Tag>
            <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
              {Math.round(((record.managerScore / 5) * record.weight) * 100) / 100} / {record.weight}đ
            </div>
          </div>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      title: 'Chênh lệch',
      key: 'diff',
      width: 95,
      align: 'center',
      render: (_, record) => {
        if (
          record.selfScore === null ||
          record.selfScore === undefined ||
          record.managerScore === null ||
          record.managerScore === undefined
        ) {
          return <span className="text-slate-500">—</span>;
        }
        const delta = Math.round((record.managerScore - record.selfScore) * 100) / 100;
        if (delta === 0) {
          return (
            <Tag color="green" className="m-0 text-[11px] font-semibold">
              Khớp
            </Tag>
          );
        }
        return (
          <Tag color={delta > 0 ? 'blue' : 'orange'} className="m-0 text-[11px] font-bold tabular-nums">
            {delta > 0 ? `+${delta} sao` : `${delta} sao`}
          </Tag>
        );
      },
    },
    {
      title: 'Minh chứng',
      key: 'evidences',
      width: 190,
      render: (_, record) => {
        const list = record.evidences || [];
        if (list.length === 0) {
          return <span className="text-xs text-slate-500 italic">Không có</span>;
        }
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
                  readOnly={detailForm?.period?.status === 'CLOSED'}
                  compact
                />
              </div>
            ))}
          </div>
        );
      },
    },
  ];

  return (
    <div className="glass-card p-6 rounded-2xl space-y-5">
      {/* Header & Single-row Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
            <History className="w-5 h-5 text-indigo-600 shrink-0" />
            Tra cứu lịch sử đánh giá & Kết quả qua các năm
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 m-0">
            Lưu trữ toàn bộ kết quả đối chiếu điểm, xếp loại chung cuộc, nhận xét của cấp trên và trạng thái giải quyết khiếu nại qua từng kỳ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="middle"
            allowClear
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            placeholder="Tìm tên kỳ, xếp loại..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 205 }}
          />
          <Select
            size="middle"
            value={yearFilter}
            onChange={setYearFilter}
            style={{ width: 162 }}
            options={[
              { value: 'ALL', label: 'Tất cả các năm' },
              ...availableYears.map((yr) => ({
                value: String(yr),
                label: `Năm ${yr}`,
              })),
            ]}
          />
          <Select
            size="middle"
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 175 }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'COMPLETED', label: 'Hội đồng đã chốt' },
              { value: 'MANAGER_REVIEWED', label: 'QL đã chấm (chờ HR)' },
              { value: 'SELF_SUBMITTED', label: 'Đã tự chấm (chờ QL)' },
              { value: 'DRAFT', label: 'Đang lưu nháp' },
              { value: 'NOT_STARTED', label: 'Chưa tự chấm' },
            ]}
          />
          <Button
            size="middle"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            loading={loading}
            onClick={() => loadHistory()}
            className="rounded-xl"
          >
            Làm mới
          </Button>
        </div>
      </div>

      {/* Archival Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
          <div className="text-xs font-semibold text-slate-600">Tổng kỳ tham gia</div>
          <div className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
            {summary.totalPeriods}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {summary.completedCount} kỳ đã có kết quả chính thức
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
          <div className="text-xs font-semibold text-blue-700">Điểm TB chung cuộc</div>
          <div className="text-xl font-black text-blue-900 tabular-nums mt-0.5">
            {summary.averageFinalScore !== null ? `${summary.averageFinalScore} / 100` : '—'}
          </div>
          <div className="text-[11px] text-blue-700/80">
            Tính trên các kỳ đã chấm điểm
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
          <div className="text-xs font-semibold text-emerald-700 flex items-center justify-center gap-1">
            <Award className="w-3.5 h-3.5" />
            Xếp loại cao nhất
          </div>
          <div className="text-xl font-black text-emerald-800 mt-0.5">
            {summary.bestGrade ? `Hạng ${summary.bestGrade}` : '—'}
          </div>
          <div className="text-[11px] text-emerald-700/80 flex items-center justify-center gap-1 tabular-nums">
            <CheckCircle2 className="w-3 h-3" />
            {summary.confirmedCount} kỳ đã xác nhận đồng thuận
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
          <div className="text-xs font-semibold text-amber-800 flex items-center justify-center gap-1">
            <MessageSquareWarning className="w-3.5 h-3.5" />
            Phản hồi & Phúc khảo
          </div>
          <div className="text-xl font-black text-amber-900 tabular-nums mt-0.5">
            {summary.openAppealsCount} chờ xử lý
          </div>
          <div className="text-[11px] text-amber-800/80 tabular-nums">
            Tổng {summary.totalAppealsCount} yêu cầu đã gửi
          </div>
        </div>
      </div>

      {/* Archival Table */}
      <Table
        bordered
        rowKey="id"
        loading={loading}
        columns={historyColumns}
        dataSource={filteredForms}
        pagination={{ pageSize: 8 }}
        scroll={{ x: 960 }}
        size="middle"
      />

      {/* Detail Comparison Drawer */}
      <Drawer
        title={
          detailForm ? (
            <div>
              <div className="text-sm font-bold text-slate-900">
                Chi tiết đối chiếu kết quả: {detailForm.period.name}
              </div>
              <div className="text-xs font-normal text-slate-600">
                {detailForm.employee.fullName} ({detailForm.employee.code}) •{' '}
                {detailForm.employee.department?.name || 'Phòng ban'} •{' '}
                {detailForm.employee.position?.name || 'Chức danh'}
              </div>
            </div>
          ) : (
            'Chi tiết đối chiếu đánh giá'
          )
        }
        open={Boolean(detailForm)}
        onClose={() => setDetailForm(null)}
        size="large"
        styles={{ wrapper: { width: 920, maxWidth: '96vw' } }}
      >
        {detailForm && (
          <div className="space-y-5 pb-6">
            <ApprovedGoalsReference goals={detailForm.approvedGoals} />

            <EvaluationResultComparisonBlock
              form={detailForm}
              gradingScales={gradingScales}
              onRefresh={handleDrawerRefresh}
            />

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Bảng đối chiếu điểm từng tiêu chí ({detailForm.template?.name || 'Mẫu đánh giá'})
              </div>
              <Table
                bordered
                rowKey="id"
                columns={detailColumns}
                dataSource={detailForm.details}
                pagination={false}
                scroll={{ x: 780 }}
                size="small"
              />
            </div>

            {detailForm.approvalLogs && detailForm.approvalLogs.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  Lịch sử phê duyệt & Phúc khảo phiếu
                </div>
                <div className="space-y-1.5">
                  {detailForm.approvalLogs.map((log) => (
                    <div
                      key={log.id}
                      className="text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-slate-700">
                          <strong className="text-slate-900">
                            {log.actor?.employee?.fullName || log.actor?.username || 'Hệ thống'}
                          </strong>
                          {log.comment ? ` — ${log.comment}` : ` (${log.action})`}
                        </div>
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
    </div>
  );
}
