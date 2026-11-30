'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Drawer,
  Input,
  InputNumber,
  Radio,
  Select,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  formatFileSize,
  FORM_STATUS_CONFIG,
  resolveGradeClient,
  REWARD_TYPE_CONFIG,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';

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

interface CouncilReviewSectionProps {
  periods: PeriodOption[];
  departments: DepartmentOption[];
  selectedPeriodId: number | null;
  onSelectPeriod: (periodId: number) => void;
  onDataChanged: () => Promise<void>;
}

export default function CouncilReviewSection({
  periods,
  departments,
  selectedPeriodId,
  onSelectPeriod,
  onDataChanged,
}: CouncilReviewSectionProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [forms, setForms] = useState<EvaluationFormRecord[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    notStarted: 0,
    selfSubmitted: 0,
    managerReviewed: 0,
    completed: 0,
    withProposals: 0,
  });

  // Filters
  const [searchText, setSearchText] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Review Drawer
  const [activeForm, setActiveForm] = useState<EvaluationFormRecord | null>(null);
  const [finalScore, setFinalScore] = useState<number>(0);
  const [finalGrade, setFinalGrade] = useState<string>('C');
  const [councilNote, setCouncilNote] = useState('');
  const [rewardDecisions, setRewardDecisions] = useState<Record<number, 'APPROVED' | 'REJECTED'>>({});
  const [submitting, setSubmitting] = useState(false);

  const fetchCouncilForms = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedPeriodId) params.set('periodId', String(selectedPeriodId));
      if (deptFilter !== 'all') params.set('departmentId', deptFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (searchText.trim()) params.set('search', searchText.trim());

      const res = await fetch(`/api/evaluations?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setForms(data.forms || []);
        setGradingScales(data.gradingScales || []);
        if (data.summary) setSummary(data.summary);
      } else {
        message.error(data.error || 'Lỗi tải danh sách phiếu Hội đồng');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi tải dữ liệu Hội đồng');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId, deptFilter, statusFilter, searchText, message]);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (selectedPeriodId) params.set('periodId', String(selectedPeriodId));
    if (deptFilter !== 'all') params.set('departmentId', deptFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (searchText.trim()) params.set('search', searchText.trim());

    fetch(`/api/evaluations?${params.toString()}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setForms(data.forms || []);
          setGradingScales(data.gradingScales || []);
          if (data.summary) setSummary(data.summary);
        } else {
          message.error(data.error || 'Lỗi tải danh sách phiếu Hội đồng');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối máy chủ khi tải dữ liệu Hội đồng');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [selectedPeriodId, deptFilter, statusFilter, searchText, message]);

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
        await onDataChanged();
      } else {
        message.error(data.error || 'Lỗi chốt kết quả đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối khi chốt kết quả');
    } finally {
      setSubmitting(false);
    }
  };

  const canApproveActiveForm = useMemo(() => {
    if (!activeForm) return false;
    return (
      activeForm.status === 'MANAGER_REVIEWED' ||
      activeForm.status === 'COMPLETED' ||
      (activeForm.employee.managerId === null && activeForm.status === 'SELF_SUBMITTED')
    );
  }, [activeForm]);

  const columns: ColumnsType<EvaluationFormRecord> = [
    {
      title: 'Mã NV',
      dataIndex: ['employee', 'code'],
      key: 'code',
      width: 94,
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
          <div className="font-semibold text-slate-900 text-[13.5px]">{record.employee.fullName}</div>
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
      width: 170,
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
      width: 95,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-medium text-slate-700">{s !== null ? `${s}` : '—'}</span>
      ),
    },
    {
      title: 'QL chấm',
      dataIndex: 'managerTotalScore',
      key: 'managerTotalScore',
      width: 95,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-bold text-indigo-700">{s !== null ? `${s}` : '—'}</span>
      ),
    },
    {
      title: 'Chung cuộc',
      dataIndex: 'finalScore',
      key: 'finalScore',
      width: 105,
      align: 'center',
      render: (s: number | null) => (
        <span className="tabular-nums font-black text-slate-900">{s !== null ? `${s}/100` : '—'}</span>
      ),
    },
    {
      title: 'Xếp loại',
      dataIndex: 'finalGrade',
      key: 'finalGrade',
      width: 95,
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
      width: 185,
      align: 'center',
      render: (_, record) => {
        const list = record.rewardProposals || [];
        if (list.length === 0) return <span className="text-xs text-slate-500">Không có</span>;
        return (
          <div className="flex flex-wrap justify-center gap-1">
            {list.map((p) => {
              const cfg = REWARD_TYPE_CONFIG[p.type as RewardType];
              const color = p.status === 'APPROVED' ? 'green' : p.status === 'REJECTED' ? 'red' : cfg?.color || 'default';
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
      width: 135,
      align: 'center',
      render: (_, record) => (
        <Button
          size="small"
          type={record.status === 'MANAGER_REVIEWED' ? 'primary' : 'default'}
          icon={<ShieldCheck className="w-3.5 h-3.5" />}
          onClick={() => openCouncilDrawer(record)}
          className={`rounded-lg text-xs font-semibold ${
            record.status === 'MANAGER_REVIEWED' ? 'bg-indigo-600' : ''
          }`}
        >
          {record.status === 'MANAGER_REVIEWED' ? 'Duyệt & Chốt' : 'Xem / Hiệu chỉnh'}
        </Button>
      ),
    },
  ];

  const drawerDetailColumns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí',
      key: 'criterion',
      width: 240,
      render: (_, d) => (
        <div className="text-left">
          <div className="font-semibold text-slate-900 text-xs">{d.criterion.name}</div>
          <div className="text-[11px] text-slate-500">{d.criterion.category}</div>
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
              <a
                key={ev.id}
                href={ev.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-blue-700 hover:underline truncate"
              >
                {ev.fileType === 'FILE' ? (
                  <FileText className="w-3 h-3 shrink-0" />
                ) : (
                  <ExternalLink className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">{ev.fileName}</span>
                {ev.fileSize ? (
                  <span className="text-[10px] text-slate-500">({formatFileSize(ev.fileSize)})</span>
                ) : null}
              </a>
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
    <div className="glass-card p-6 rounded-2xl space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/70 p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <Input
            placeholder="Tìm mã NV, họ tên..."
            prefix={<Search className="w-4 h-4 text-slate-500 mr-1" />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            className="w-52 h-10 rounded-xl"
          />

          <Select
            value={selectedPeriodId ?? undefined}
            onChange={onSelectPeriod}
            className="w-64 h-10"
            placeholder="Chọn kỳ đánh giá"
            options={periods.map((p) => ({ value: p.id, label: `${p.name} (${p.status})` }))}
          />

          <Select
            value={deptFilter}
            onChange={setDeptFilter}
            className="w-48 h-10"
            options={[
              { value: 'all', label: 'Tất cả phòng ban' },
              ...departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` })),
            ]}
          />

          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-48 h-10"
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'MANAGER_REVIEWED', label: 'Chờ HR chốt kết quả' },
              { value: 'COMPLETED', label: 'Hội đồng đã chốt' },
              { value: 'SELF_SUBMITTED', label: 'NV đã tự chấm' },
              { value: 'NOT_STARTED', label: 'Chưa tự chấm' },
            ]}
          />
        </div>

        <Button
          icon={<RefreshCw className="w-4 h-4" />}
          onClick={fetchCouncilForms}
          loading={loading}
          className="h-10 rounded-xl"
        >
          Làm mới
        </Button>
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

      {/* Table */}
      <Table
        bordered
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={forms}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        scroll={{ x: 1080 }}
        size="middle"
      />

      {/* Drawer Review & Council Calibration */}
      <Drawer
        title={
          activeForm ? (
            <div>
              <div className="font-bold text-slate-900 text-sm">
                Hội đồng Nhân sự rà soát: {activeForm.employee.fullName} ({activeForm.employee.code})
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
                <div className="font-bold text-slate-900 mb-1">Nhận xét của Trưởng bộ phận:</div>
                <div className="whitespace-pre-line">{activeForm.managerNote}</div>
              </div>
            )}

            {/* Reward Decisions */}
            {activeForm.rewardProposals && activeForm.rewardProposals.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-600" />
                  Phê duyệt Đề xuất Chế độ Đãi ngộ từ Trưởng bộ phận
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

            {/* Council Final Calibration Box */}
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
                  Ghi chú của Hội đồng Nhân sự (tùy chọn)
                </div>
                <Input.TextArea
                  disabled={!canApproveActiveForm}
                  rows={3}
                  value={councilNote}
                  onChange={(e) => setCouncilNote(e.target.value)}
                  placeholder="Ghi chú lý do hiệu chỉnh (nếu có) hoặc kết luận Hội đồng..."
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
                  Phiếu cần được Trưởng bộ phận chấm đối chiếu xong (MANAGER_REVIEWED) trước khi Hội đồng chốt kết quả.
                </div>
              )}
            </div>

            {/* Approval History */}
            {activeForm.approvalLogs && activeForm.approvalLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  Nhật ký luân chuyển & phê duyệt
                </div>
                <div className="space-y-1.5">
                  {activeForm.approvalLogs.map((log) => (
                    <div
                      key={log.id}
                      className="text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2"
                    >
                      <span>
                        <strong>{log.actor?.employee?.fullName || log.actor?.username}</strong> —{' '}
                        {log.comment || log.action}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </span>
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
