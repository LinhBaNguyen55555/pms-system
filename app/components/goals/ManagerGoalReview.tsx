'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Collapse,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCheck, CheckCircle2, ClipboardCheck, RotateCcw } from 'lucide-react';
import {
  type Goal,
  type GoalPeriodOption,
  type GoalStatus,
  GoalStatusTag,
  apiFetch,
  errMsg,
  fmtDate,
  fmtDateTime,
} from './goal-shared';

interface ReviewEmployee {
  id: number;
  code: string;
  fullName: string;
  email: string;
  department: { id: number; name: string };
  position: { id: number; name: string };
  counts: Record<GoalStatus, number>;
  totalGoals: number;
  totalWeight: number;
  goals: Goal[];
}

interface ReviewResponse {
  period: { id: number; name: string; status: string; goalDeadline: string };
  reviewerScope: 'MANAGER' | 'HR';
  summary: { SUBMITTED: number; APPROVED: number; REVISION_REQUESTED: number; notRegistered: number };
  employees: ReviewEmployee[];
}

type FetchResult = { ok: true; res: ReviewResponse } | { ok: false; error: string };

/** Chỉ gọi API, không đụng state (để dùng an toàn trong useEffect) */
function fetchReview(pid: number, st: string): Promise<FetchResult> {
  return apiFetch<ReviewResponse>(`/api/manager/goals?periodId=${pid}&status=${st}`).then(
    (res) => ({ ok: true as const, res }),
    (e) => ({ ok: false as const, error: errMsg(e) })
  );
}

const STATUS_FILTERS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'SUBMITTED', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REVISION_REQUESTED', label: 'Cần sửa' },
];

interface Props {
  /** HR: duyệt KPI của Trưởng bộ phận và nhân viên không có quản lý trực tiếp */
  role: 'MANAGER' | 'HR';
}

export default function ManagerGoalReview({ role }: Props) {
  const [periods, setPeriods] = useState<GoalPeriodOption[] | null>(null);
  const [periodId, setPeriodId] = useState<number | null>(null);
  const [status, setStatus] = useState<string>('ALL');
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionKey, setActionKey] = useState<string | null>(null);
  const [revisionGoal, setRevisionGoal] = useState<Goal | null>(null);
  const [revisionForm] = Form.useForm<{ reviewNote: string }>();

  useEffect(() => {
    apiFetch<{ periods: GoalPeriodOption[] }>('/api/goals/periods')
      .then((res) => {
        setPeriods(res.periods);
        const preferred = res.periods.find((p) => p.status === 'OPEN') ?? res.periods[0];
        setPeriodId(preferred ? preferred.id : null);
      })
      .catch((e) => {
        setPeriods([]);
        message.error(errMsg(e));
      });
  }, []);

  const queryKey = periodId !== null ? `${periodId}|${status}` : null;

  const applyResult = useCallback((key: string, r: FetchResult) => {
    setData(r.ok ? r.res : null);
    setLoadError(r.ok ? null : r.error);
    setLoadedKey(key);
  }, []);

  const load = useCallback(
    async (pid: number, st: string) => applyResult(`${pid}|${st}`, await fetchReview(pid, st)),
    [applyResult]
  );

  useEffect(() => {
    if (periodId === null) return;
    let cancelled = false;
    fetchReview(periodId, status).then((r) => {
      if (!cancelled) applyResult(`${periodId}|${status}`, r);
    });
    return () => {
      cancelled = true;
    };
  }, [periodId, status, applyResult]);

  const reload = () => (periodId !== null ? load(periodId, status) : Promise.resolve());
  const loading = periods === null || (queryKey !== null && loadedKey !== queryKey);

  // ---------- Hành động ----------
  const runAction = async (key: string, fn: () => Promise<{ message: string }>) => {
    setActionKey(key);
    try {
      const res = await fn();
      message.success(res.message);
      await reload();
      return true;
    } catch (e) {
      message.error(errMsg(e));
      await reload();
      return false;
    } finally {
      setActionKey(null);
    }
  };

  const approve = (goal: Goal) =>
    runAction(`approve-${goal.id}`, () =>
      apiFetch(`/api/manager/goals/${goal.id}/approve`, { method: 'POST' })
    );

  const approveAll = (emp: ReviewEmployee) =>
    runAction(`all-${emp.id}`, () =>
      apiFetch('/api/manager/goals/approve-all', {
        method: 'POST',
        body: JSON.stringify({ employeeId: emp.id, periodId }),
      })
    );

  const openRevision = (goal: Goal) => {
    revisionForm.resetFields();
    setRevisionGoal(goal);
  };

  const submitRevision = async () => {
    if (!revisionGoal) return;
    let values: { reviewNote: string };
    try {
      values = await revisionForm.validateFields();
    } catch {
      return;
    }
    const ok = await runAction(`revise-${revisionGoal.id}`, () =>
      apiFetch(`/api/manager/goals/${revisionGoal.id}/request-revision`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote: values.reviewNote.trim() }),
      })
    );
    if (ok) setRevisionGoal(null);
  };

  // ---------- Hiển thị ----------
  const goalColumns: ColumnsType<Goal> = [
    {
      title: 'Mục tiêu',
      dataIndex: 'title',
      key: 'title',
      width: '26%',
      render: (title: string, record) => (
        <div>
          <div className="font-semibold text-slate-800">{title}</div>
          {record.description && <div className="text-xs text-slate-500 mt-0.5">{record.description}</div>}
          {record.status === 'REVISION_REQUESTED' && record.reviewNote && (
            <div className="mt-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
              Lý do đã gửi: {record.reviewNote}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Kết quả đầu ra',
      dataIndex: 'expectedOutput',
      key: 'expectedOutput',
      render: (v: string) => <span className="text-sm whitespace-pre-line">{v}</span>,
    },
    {
      title: 'Trọng số',
      dataIndex: 'weight',
      key: 'weight',
      align: 'center',
      width: 90,
      render: (w: number) => <span className="font-bold text-indigo-600">{w}%</span>,
    },
    { title: 'Hạn', dataIndex: 'dueDate', key: 'dueDate', width: 110, render: (d: string) => fmtDate(d) },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (s: GoalStatus, r) => (
        <Tooltip title={r.submittedAt ? `Gửi lúc ${fmtDateTime(r.submittedAt)}` : undefined}>
          <span>
            <GoalStatusTag status={s} />
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Hành động',
      key: 'action',
      width: 210,
      render: (_: unknown, record) =>
        record.status === 'SUBMITTED' ? (
          <div className="flex items-center gap-1.5">
            <Popconfirm
              title="Phê duyệt mục tiêu này?"
              description="Mục tiêu sẽ bị khóa làm căn cứ đánh giá cuối kỳ."
              okText="Phê duyệt"
              cancelText="Hủy"
              onConfirm={() => approve(record)}
            >
              <Button
                size="small"
                type="primary"
                className="bg-emerald-600"
                loading={actionKey === `approve-${record.id}`}
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                Phê duyệt
              </Button>
            </Popconfirm>
            <Button
              size="small"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              className="text-amber-700 border-amber-300"
              onClick={() => openRevision(record)}
            >
              Yêu cầu sửa
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">
            {record.reviewedBy ? `${record.reviewedBy.fullName} • ${fmtDateTime(record.reviewedAt)}` : '—'}
          </span>
        ),
    },
  ];

  const collapseItems = (data?.employees ?? []).map((emp) => ({
    key: String(emp.id),
    label: (
      <div className="flex flex-wrap items-center gap-3">
        <Avatar className="bg-gradient-to-tr from-blue-600 to-indigo-600 font-bold">{emp.fullName.charAt(0)}</Avatar>
        <div className="min-w-[180px]">
          <div className="font-semibold text-slate-800 leading-tight">
            {emp.fullName} <span className="text-xs font-mono text-slate-400">({emp.code})</span>
          </div>
          <div className="text-xs text-slate-500">
            {emp.position?.name} • {emp.department?.name}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {emp.counts.SUBMITTED > 0 && (
            <Badge count={`${emp.counts.SUBMITTED} chờ duyệt`} style={{ backgroundColor: '#f59e0b' }} />
          )}
          {emp.counts.APPROVED > 0 && <Tag color="success">{emp.counts.APPROVED} đã duyệt</Tag>}
          {emp.counts.REVISION_REQUESTED > 0 && <Tag color="warning">{emp.counts.REVISION_REQUESTED} cần sửa</Tag>}
          {emp.counts.DRAFT > 0 && <Tag>{emp.counts.DRAFT} nháp chưa gửi</Tag>}
          {emp.totalGoals === 0 && <Tag color="default">Chưa đăng ký KPI</Tag>}
          {emp.totalGoals > 0 && (
            <Tag color={emp.totalWeight === 100 ? 'green' : 'red'}>Tổng {emp.totalWeight}%</Tag>
          )}
        </div>
      </div>
    ),
    extra:
      emp.counts.SUBMITTED > 0 ? (
        <div onClick={(e) => e.stopPropagation()}>
          <Popconfirm
            title={`Duyệt tất cả mục tiêu của ${emp.fullName}?`}
            description={`${emp.counts.SUBMITTED} mục tiêu đang chờ duyệt sẽ được phê duyệt và khóa.`}
            okText="Duyệt tất cả"
            cancelText="Hủy"
            onConfirm={() => approveAll(emp)}
          >
            <Button
              size="small"
              type="primary"
              className="bg-indigo-600"
              loading={actionKey === `all-${emp.id}`}
              icon={<CheckCheck className="w-3.5 h-3.5" />}
            >
              Duyệt tất cả
            </Button>
          </Popconfirm>
        </div>
      ) : null,
    children:
      emp.goals.length > 0 ? (
        <Table<Goal>
          rowKey="id"
          size="small"
          dataSource={emp.goals}
          columns={goalColumns}
          pagination={false}
          scroll={{ x: 900 }}
        />
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            emp.counts.DRAFT > 0
              ? `Nhân viên đang soạn ${emp.counts.DRAFT} mục tiêu nháp, chưa gửi duyệt`
              : 'Nhân viên chưa gửi mục tiêu KPI nào'
          }
        />
      ),
  }));

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <div className="glass-card p-5 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center border border-blue-500/20">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">
                {role === 'HR' ? 'Duyệt KPI Trưởng bộ phận' : 'Duyệt KPI cấp dưới'}
              </h2>
              <p className="text-xs text-slate-500">
                {role === 'HR'
                  ? 'Hội đồng Nhân sự duyệt mục tiêu KPI của Trưởng bộ phận và nhân sự không có quản lý trực tiếp.'
                  : 'Rà soát mục tiêu KPI đầu kỳ của nhân viên thuộc quyền quản lý trực tiếp (managerId).'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="min-w-[260px]"
              placeholder="Chọn kỳ đánh giá"
              loading={periods === null}
              value={periodId ?? undefined}
              onChange={(v: number) => setPeriodId(v)}
              options={(periods ?? []).map((p) => ({ value: p.id, label: p.name }))}
            />
            <Select className="min-w-[170px]" value={status} onChange={setStatus} options={STATUS_FILTERS} />
          </div>
        </div>

        {summary && (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Chờ duyệt', value: summary.SUBMITTED, cls: 'text-amber-600 bg-amber-50 border-amber-200' },
              { label: 'Đã duyệt', value: summary.APPROVED, cls: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
              { label: 'Cần sửa', value: summary.REVISION_REQUESTED, cls: 'text-orange-600 bg-orange-50 border-orange-200' },
              { label: 'Chưa đăng ký', value: summary.notRegistered, cls: 'text-slate-600 bg-slate-50 border-slate-200' },
            ].map((s) => (
              <div key={s.label} className={`rounded-xl border px-4 py-2.5 ${s.cls}`}>
                <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{s.label}</div>
                <div className="text-2xl font-black">{s.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-16 flex justify-center">
          <Spin size="large" />
        </div>
      ) : periods && periods.length === 0 ? (
        <div className="glass-card rounded-2xl p-10">
          <Empty description="Hiện chưa có kỳ đánh giá nào được mở" />
        </div>
      ) : loadError ? (
        <Alert type="error" showIcon title="Không tải được dữ liệu" description={loadError} />
      ) : collapseItems.length === 0 ? (
        <div className="glass-card rounded-2xl p-10">
          <Empty
            description={
              status === 'ALL'
                ? 'Không có nhân viên nào thuộc thẩm quyền duyệt của bạn'
                : 'Không có mục tiêu nào khớp bộ lọc'
            }
          />
        </div>
      ) : (
        <Collapse items={collapseItems} className="bg-white/70 rounded-2xl" />
      )}

      <Modal
        title="Yêu cầu sửa mục tiêu KPI"
        open={!!revisionGoal}
        onCancel={() => setRevisionGoal(null)}
        onOk={submitRevision}
        okText="Gửi yêu cầu sửa"
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-amber-600' }}
        confirmLoading={!!revisionGoal && actionKey === `revise-${revisionGoal.id}`}
        forceRender
      >
        {revisionGoal && (
          <div className="mb-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
            <div className="font-semibold text-slate-800">{revisionGoal.title}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Trọng số {revisionGoal.weight}% • Hạn {fmtDate(revisionGoal.dueDate)}
            </div>
          </div>
        )}
        <Form form={revisionForm} layout="vertical">
          <Form.Item
            name="reviewNote"
            label="Lý do yêu cầu sửa"
            rules={[
              {
                validator: (_, v?: string) => {
                  const len = (v ?? '').trim().length;
                  if (len === 0) return Promise.reject(new Error('Vui lòng nhập lý do yêu cầu sửa'));
                  if (len < 10) return Promise.reject(new Error('Lý do phải có ít nhất 10 ký tự'));
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input.TextArea
              rows={4}
              maxLength={2000}
              showCount
              placeholder="VD: Kết quả đầu ra chưa đo lường được, cần bổ sung chỉ số cụ thể (số lượng, %...)"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
