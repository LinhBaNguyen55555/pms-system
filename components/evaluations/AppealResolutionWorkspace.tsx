'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircle2,
  Eye,
  MessageSquareWarning,
  RefreshCw,
  Scale,
  Search,
} from 'lucide-react';
import {
  FEEDBACK_STATUS_CONFIG,
  resolveGradeClient,
  type EvaluationFeedbackItem,
  type GradingScaleItem,
} from './types';

interface PeriodOption {
  id: number;
  name: string;
  status: string;
}

interface DepartmentOption {
  id: number;
  name: string;
  code: string;
}

interface AppealResolutionWorkspaceProps {
  mode: 'HR' | 'MANAGER';
  periods: PeriodOption[];
  departments?: DepartmentOption[];
  onDataChanged?: () => Promise<void>;
  onPendingCountChange?: (count: number) => void;
}

export default function AppealResolutionWorkspace({
  mode,
  periods,
  departments = [],
  onDataChanged,
  onPendingCountChange,
}: AppealResolutionWorkspaceProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [feedbacks, setFeedbacks] = useState<EvaluationFeedbackItem[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, resolved: 0, rejected: 0 });

  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');

  // Modal state for resolving an appeal
  const [activeFeedback, setActiveFeedback] = useState<EvaluationFeedbackItem | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [responseText, setResponseText] = useState('');
  const [enableRecalibrate, setEnableRecalibrate] = useState(false);
  const [adjustedScore, setAdjustedScore] = useState<number | null>(null);
  const [adjustedGrade, setAdjustedGrade] = useState<string>('B');
  const [submitting, setSubmitting] = useState(false);

  const loadFeedbacks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (periodFilter !== 'ALL') params.set('periodId', periodFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (mode === 'HR' && deptFilter !== 'ALL') params.set('departmentId', deptFilter);

      const res = await fetch(`/api/evaluations/feedbacks?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setFeedbacks(data.feedbacks || []);
        setGradingScales(data.gradingScales || []);
        const nextCounts = data.counts || { total: 0, pending: 0, resolved: 0, rejected: 0 };
        setCounts(nextCounts);
        if (onPendingCountChange) {
          onPendingCountChange(nextCounts.pending || 0);
        }
      } else {
        message.error(data.error || 'Không thể tải danh sách phiên phúc khảo');
      }
    } catch {
      message.error('Lỗi kết nối khi tải danh sách phiên phúc khảo');
    } finally {
      setLoading(false);
    }
  }, [deptFilter, message, mode, onPendingCountChange, periodFilter, statusFilter]);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (periodFilter !== 'ALL') params.set('periodId', periodFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (mode === 'HR' && deptFilter !== 'ALL') params.set('departmentId', deptFilter);

    fetch(`/api/evaluations/feedbacks?${params.toString()}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setFeedbacks(data.feedbacks || []);
          setGradingScales(data.gradingScales || []);
          const nextCounts = data.counts || { total: 0, pending: 0, resolved: 0, rejected: 0 };
          setCounts(nextCounts);
          if (onPendingCountChange) {
            onPendingCountChange(nextCounts.pending || 0);
          }
        } else {
          message.error(data.error || 'Không thể tải danh sách phiên phúc khảo');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối khi tải danh sách phiên phúc khảo');
      });

    return () => {
      ignore = true;
    };
  }, [periodFilter, statusFilter, deptFilter, mode, onPendingCountChange, message]);

  const filteredFeedbacks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return feedbacks;
    return feedbacks.filter((fb) => {
      const empName = (fb.employee?.fullName || '').toLowerCase();
      const empCode = (fb.employee?.code || '').toLowerCase();
      const deptName = (fb.employee?.department?.name || '').toLowerCase();
      const periodName = (fb.form?.period?.name || '').toLowerCase();
      const content = (fb.content || '').toLowerCase();
      return (
        empName.includes(q) ||
        empCode.includes(q) ||
        deptName.includes(q) ||
        periodName.includes(q) ||
        content.includes(q)
      );
    });
  }, [feedbacks, searchText]);

  const openModal = (record: EvaluationFeedbackItem) => {
    setActiveFeedback(record);
    setDecisionStatus(record.status === 'REJECTED' ? 'REJECTED' : 'RESOLVED');
    setResponseText(record.response || '');
    setEnableRecalibrate(false);
    const baseScore = record.form?.finalScore ?? record.form?.managerTotalScore ?? 80;
    setAdjustedScore(baseScore);
    const derivedGrade =
      record.form?.finalGrade ||
      resolveGradeClient(baseScore, gradingScales)?.grade ||
      'B';
    setAdjustedGrade(derivedGrade);
  };

  const handleScoreAdjustChange = (val: number | null) => {
    setAdjustedScore(val);
    if (val !== null) {
      const matched = resolveGradeClient(val, gradingScales);
      if (matched?.grade) {
        setAdjustedGrade(matched.grade);
      }
    }
  };

  const handleResolveSubmit = async () => {
    if (!activeFeedback) return;
    const trimmed = responseText.trim();
    if (trimmed.length < 5) {
      message.warning('Vui lòng nhập giải trình / kết luận phiên phúc khảo (tối thiểu 5 ký tự)!');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        status: decisionStatus,
        response: trimmed,
      };
      if (mode === 'HR' && decisionStatus === 'RESOLVED' && enableRecalibrate) {
        if (adjustedScore !== null && adjustedScore !== undefined) {
          payload.adjustedScore = adjustedScore;
        }
        payload.adjustedGrade = adjustedGrade;
      }

      const res = await fetch(`/api/evaluations/feedbacks/${activeFeedback.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã cập nhật kết luận phiên phúc khảo!');
        setActiveFeedback(null);
        await loadFeedbacks();
        if (onDataChanged) {
          await onDataChanged();
        }
      } else {
        message.error(data.error || 'Không thể lưu kết luận phúc khảo');
      }
    } catch {
      message.error('Lỗi kết nối khi xử lý phiên phúc khảo');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: ColumnsType<EvaluationFeedbackItem> = [
    {
      title: 'Nhân sự gửi khiếu nại',
      key: 'employee',
      width: 230,
      render: (_, record) => (
        <div className="space-y-0.5 text-left">
          <div className="font-bold text-slate-900 text-xs">
            {record.employee?.fullName || '—'}
          </div>
          <div className="text-[11px] text-slate-600 tabular-nums">
            {record.employee?.code} • {record.employee?.position?.name || 'Nhân sự'}
          </div>
          <div className="text-[11px] text-slate-500">
            {record.employee?.department?.name || 'Phòng ban'}
          </div>
        </div>
      ),
    },
    {
      title: 'Kỳ đánh giá',
      key: 'period',
      width: 175,
      align: 'center',
      render: (_, record) => (
        <div className="space-y-1">
          <div className="font-semibold text-slate-800 text-xs">
            {record.form?.period?.name || '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Gửi: {new Date(record.createdAt).toLocaleDateString('vi-VN')}
          </div>
        </div>
      ),
    },
    {
      title: 'Kết quả hiện tại',
      key: 'scores',
      width: 155,
      align: 'center',
      render: (_, record) => (
        <div className="space-y-1 tabular-nums text-xs">
          <div className="text-slate-600">
            Tự chấm: <strong>{record.form?.selfTotalScore ?? '—'}</strong> • QL:{' '}
            <strong>{record.form?.managerTotalScore ?? '—'}</strong>
          </div>
          <div className="flex items-center justify-center gap-1.5">
            <span className="font-black text-emerald-700">
              {record.form?.finalScore ?? '—'}/100
            </span>
            {record.form?.finalGrade && (
              <Tag color="indigo" className="m-0 font-black rounded-full text-[11px]">
                Hạng {record.form.finalGrade}
              </Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Lý do phản hồi & Khiếu nại',
      dataIndex: 'content',
      key: 'content',
      width: 280,
      render: (text: string) => (
        <div className="text-xs text-slate-700 leading-relaxed text-justify [text-align-last:left] line-clamp-3">
          {text}
        </div>
      ),
    },
    {
      title: 'Trạng thái phúc khảo',
      key: 'status',
      width: 175,
      align: 'center',
      render: (_, record) => {
        const meta = FEEDBACK_STATUS_CONFIG[record.status] || {
          label: record.status,
          tagColor: 'default',
        };
        return (
          <div className="flex flex-col items-center gap-1">
            <Tag color={meta.tagColor} className="m-0 font-bold rounded-full text-[11px]">
              {meta.label}
            </Tag>
            {record.respondedByName && (
              <span className="text-[11px] text-slate-500">
                Bởi: {record.respondedByName}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 145,
      fixed: 'right',
      align: 'center',
      render: (_, record) =>
        record.status === 'PENDING' ? (
          <Button
            size="small"
            type="primary"
            icon={<Scale className="w-3.5 h-3.5" />}
            onClick={() => openModal(record)}
            className="rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-semibold"
          >
            Xử lý phúc khảo
          </Button>
        ) : (
          <Button
            size="small"
            icon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => openModal(record)}
            className="rounded-lg text-xs font-semibold"
          >
            Xem kết luận
          </Button>
        ),
    },
  ];

  const isModalPending = activeFeedback?.status === 'PENDING';
  const isAppealPeriodClosed = activeFeedback?.form?.period?.status === 'CLOSED';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-4 h-4 text-amber-600" />
            {mode === 'HR'
              ? 'Tiếp nhận khiếu nại & Phiên phúc khảo toàn công ty'
              : 'Yêu cầu phúc khảo từ nhân sự trực thuộc'}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            {mode === 'HR'
              ? 'Hội đồng nhân sự rà soát kiến nghị, đối chiếu nhận xét và chốt kết luận (có thể điều chỉnh điểm/xếp loại nếu chấp thuận).'
              : 'Trưởng bộ phận xem xét lý do khiếu nại của nhân sự trực thuộc, giải trình và chuyển kết luận cho nhân sự cùng hội đồng.'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="middle"
            allowClear
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            placeholder="Tìm nhân viên, nội dung..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 200 }}
          />
          <Select
            size="middle"
            value={periodFilter}
            onChange={setPeriodFilter}
            popupMatchSelectWidth={false}
            style={{ width: 205 }}
            options={[
              { value: 'ALL', label: 'Tất cả kỳ đánh giá' },
              ...periods.map((p) => ({ value: String(p.id), label: `${p.name} (${p.status})` })),
            ]}
          />
          {mode === 'HR' && (
            <Select
              size="middle"
              value={deptFilter}
              onChange={setDeptFilter}
              style={{ width: 175 }}
              options={[
                { value: 'ALL', label: 'Tất cả phòng ban' },
                ...departments.map((d) => ({ value: String(d.id), label: d.name })),
              ]}
            />
          )}
          <Select
            size="middle"
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 170 }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'PENDING', label: 'Chờ phúc khảo' },
              { value: 'RESOLVED', label: 'Đã giải quyết' },
              { value: 'REJECTED', label: 'Không chấp thuận' },
            ]}
          />
          <Button
            size="middle"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            loading={loading}
            onClick={loadFeedbacks}
            className="rounded-xl"
          >
            Làm mới
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
          <div className="text-xs font-semibold text-slate-600">Tổng phản hồi</div>
          <div className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{counts.total}</div>
        </div>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
          <div className="text-xs font-semibold text-amber-800">Chờ phúc khảo</div>
          <div className="text-lg font-black text-amber-900 tabular-nums mt-0.5">{counts.pending}</div>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
          <div className="text-xs font-semibold text-emerald-700">Đã giải quyết</div>
          <div className="text-lg font-black text-emerald-800 tabular-nums mt-0.5">{counts.resolved}</div>
        </div>
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-center">
          <div className="text-xs font-semibold text-rose-700">Không chấp thuận</div>
          <div className="text-lg font-black text-rose-800 tabular-nums mt-0.5">{counts.rejected}</div>
        </div>
      </div>

      <Table
        bordered
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={filteredFeedbacks}
        pagination={{ pageSize: 8 }}
        scroll={{ x: 980 }}
        size="middle"
      />

      {/* Modal: Xử lý hoặc Xem kết luận phúc khảo */}
      <Modal
        title={
          isModalPending
            ? 'Xử lý kiến nghị & Kết luận phiên phúc khảo'
            : 'Hồ sơ kết luận phiên phúc khảo'
        }
        open={Boolean(activeFeedback)}
        onCancel={() => setActiveFeedback(null)}
        onOk={isModalPending ? handleResolveSubmit : () => setActiveFeedback(null)}
        okText={isModalPending ? 'Lưu kết luận & Thông báo NV' : 'Đóng'}
        cancelText="Quay lại"
        cancelButtonProps={{ style: isModalPending ? undefined : { display: 'none' } }}
        confirmLoading={submitting}
        width={680}
        destroyOnHidden
      >
        {activeFeedback && (
          <div className="space-y-4 mt-3 mb-2 text-xs">
            {/* Employee & Comparison summary */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    {activeFeedback.employee?.fullName} ({activeFeedback.employee?.code})
                  </div>
                  <div className="text-slate-600">
                    {activeFeedback.employee?.department?.name} •{' '}
                    {activeFeedback.employee?.position?.name} •{' '}
                    <strong>{activeFeedback.form?.period?.name}</strong>
                  </div>
                </div>
                {activeFeedback.form?.finalGrade && (
                  <Tag color="indigo" className="m-0 font-black px-3 py-0.5 rounded-full">
                    Hiện tại: Hạng {activeFeedback.form.finalGrade}
                  </Tag>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="p-2 rounded-lg bg-white border border-slate-200">
                  <div className="text-[11px] text-slate-500">NV tự chấm</div>
                  <div className="font-bold text-blue-700 tabular-nums">
                    {activeFeedback.form?.selfTotalScore ?? '—'} / 100
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white border border-slate-200">
                  <div className="text-[11px] text-slate-500">Trưởng bộ phận chấm</div>
                  <div className="font-bold text-cyan-800 tabular-nums">
                    {activeFeedback.form?.managerTotalScore ?? '—'} / 100
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white border border-slate-200">
                  <div className="text-[11px] text-slate-500">Hội đồng chốt</div>
                  <div className="font-black text-emerald-700 tabular-nums">
                    {activeFeedback.form?.finalScore ?? '—'} / 100
                  </div>
                </div>
              </div>

              {activeFeedback.form?.managerNote && (
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-slate-700">
                  <strong>Nhận xét trưởng bộ phận:</strong> {activeFeedback.form.managerNote}
                </div>
              )}
              {activeFeedback.form?.councilNote && (
                <div className="p-2.5 rounded-lg bg-white border border-indigo-200 text-slate-700">
                  <strong>Ghi chú hội đồng:</strong> {activeFeedback.form.councilNote}
                </div>
              )}
            </div>

            {/* Complaint content */}
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1">
              <div className="font-bold text-amber-950 flex items-center justify-between gap-2">
                <span>Nội dung khiếu nại từ nhân sự:</span>
                <span className="font-normal text-[11px] text-amber-800 tabular-nums">
                  {new Date(activeFeedback.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="text-slate-800 whitespace-pre-line leading-relaxed">
                {activeFeedback.content}
              </div>
            </div>

            {isModalPending ? (
              <div className="space-y-3">
                <div>
                  <div className="font-bold text-slate-900 mb-1.5">Quyết định phiên phúc khảo:</div>
                  <Radio.Group
                    value={decisionStatus}
                    onChange={(e) => setDecisionStatus(e.target.value)}
                    className="flex flex-col gap-1.5"
                  >
                    <Radio value="RESOLVED">
                      <span className="font-medium text-emerald-800">
                        Chấp thuận & Đã giải quyết khiếu nại (RESOLVED)
                      </span>
                    </Radio>
                    <Radio value="REJECTED">
                      <span className="font-medium text-rose-800">
                        Giữ nguyên kết quả, không chấp thuận khiếu nại (REJECTED)
                      </span>
                    </Radio>
                  </Radio.Group>
                </div>

                {mode === 'HR' && decisionStatus === 'RESOLVED' && (
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                    {isAppealPeriodClosed ? (
                      <div className="text-xs text-slate-600 leading-relaxed">
                        Kỳ đánh giá đã khóa dữ liệu chỉ đọc (<strong>CLOSED</strong>) — chỉ ghi nhận giải trình kết luận phúc khảo, không chỉnh sửa điểm số hoặc xếp loại lịch sử.
                      </div>
                    ) : (
                      <>
                        <Checkbox
                          checked={enableRecalibrate}
                          onChange={(e) => setEnableRecalibrate(e.target.checked)}
                        >
                          <span className="font-bold text-indigo-950 text-xs">
                            Điều chỉnh điểm số & Xếp loại chung cuộc sau phúc khảo
                          </span>
                        </Checkbox>

                        {enableRecalibrate && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div>
                              <div className="text-[11px] font-semibold text-slate-700 mb-1">
                                Điểm chung cuộc mới (0–100)
                              </div>
                              <InputNumber
                                min={0}
                                max={100}
                                step={0.5}
                                value={adjustedScore}
                                onChange={handleScoreAdjustChange}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <div className="text-[11px] font-semibold text-slate-700 mb-1">
                                Xếp loại chính thức mới
                              </div>
                              <Select
                                value={adjustedGrade}
                                onChange={setAdjustedGrade}
                                className="w-full"
                                options={[
                                  { value: 'A', label: 'Hạng A (xuất sắc)' },
                                  { value: 'B', label: 'Hạng B (tốt)' },
                                  { value: 'C', label: 'Hạng C (đạt yêu cầu)' },
                                  { value: 'D', label: 'Hạng D (cần cải thiện)' },
                                ]}
                              />
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div>
                  <div className="font-bold text-slate-900 mb-1.5">
                    Giải trình chi tiết & Kết luận phúc khảo <span className="text-rose-600">*</span>
                  </div>
                  <Input.TextArea
                    rows={4}
                    maxLength={2000}
                    showCount
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    placeholder="Nhập căn cứ rà soát minh chứng, trao đổi đối thoại và kết luận chính thức gửi tới nhân sự..."
                  />
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Kết luận chính thức ({activeFeedback.respondedByName || 'Hội đồng & Quản lý'})
                  </div>
                  {activeFeedback.respondedAt && (
                    <span className="text-[11px] text-emerald-800 tabular-nums">
                      {new Date(activeFeedback.respondedAt).toLocaleString('vi-VN')}
                    </span>
                  )}
                </div>
                <div className="text-slate-800 whitespace-pre-line leading-relaxed">
                  {activeFeedback.response || 'Chưa có nội dung phản hồi'}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
