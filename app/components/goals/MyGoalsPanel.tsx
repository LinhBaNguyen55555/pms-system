'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Spin,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { CalendarClock, Edit3, Lock, Plus, Send, Target, Trash2, UserCheck } from 'lucide-react';
import {
  type Goal,
  type GoalPeriodOption,
  GoalStatusTag,
  apiFetch,
  daysUntil,
  errMsg,
  fmtDate,
  fmtDateTime,
} from './goal-shared';

interface MyGoalsResponse {
  goals: Goal[];
  totalWeight: number;
  period: { id: number; name: string; startDate: string; endDate: string; status: string };
  goalDeadline: string;
  isOpen: boolean;
  approver: { type: 'MANAGER' | 'HR'; fullName: string; code?: string };
}

interface GoalFormValues {
  title: string;
  description?: string;
  expectedOutput: string;
  weight: number;
  dueDate: Dayjs;
}

const EDITABLE = ['DRAFT', 'REVISION_REQUESTED'];

type FetchResult = { ok: true; res: MyGoalsResponse } | { ok: false; error: string };

/** Chỉ gọi API, không đụng state (để dùng an toàn trong useEffect) */
function fetchMyGoals(pid: number): Promise<FetchResult> {
  return apiFetch<MyGoalsResponse>(`/api/goals?periodId=${pid}`).then(
    (res) => ({ ok: true as const, res }),
    (e) => ({ ok: false as const, error: errMsg(e) })
  );
}

export default function MyGoalsPanel() {
  const [periods, setPeriods] = useState<GoalPeriodOption[] | null>(null);
  const [periodId, setPeriodId] = useState<number | null>(null);
  const [data, setData] = useState<MyGoalsResponse | null>(null);
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [form] = Form.useForm<GoalFormValues>();

  // ---------- Tải dữ liệu ----------
  useEffect(() => {
    apiFetch<{ periods: GoalPeriodOption[] }>('/api/goals/periods')
      .then((res) => {
        setPeriods(res.periods);
        const preferred = res.periods.find((p) => p.isGoalOpen) ?? res.periods[0];
        setPeriodId(preferred ? preferred.id : null);
      })
      .catch((e) => {
        setPeriods([]);
        message.error(errMsg(e));
      });
  }, []);

  const applyResult = useCallback((pid: number, r: FetchResult) => {
    setData(r.ok ? r.res : null);
    setLoadError(r.ok ? null : r.error);
    setLoadedFor(pid);
  }, []);

  const loadGoals = useCallback(
    async (pid: number) => applyResult(pid, await fetchMyGoals(pid)),
    [applyResult]
  );

  useEffect(() => {
    if (periodId === null) return;
    let cancelled = false;
    fetchMyGoals(periodId).then((r) => {
      if (!cancelled) applyResult(periodId, r);
    });
    return () => {
      cancelled = true;
    };
  }, [periodId, applyResult]);

  const loading = periods === null || (periodId !== null && loadedFor !== periodId);
  const goals = useMemo(() => data?.goals ?? [], [data]);
  const totalWeight = data?.totalWeight ?? 0;
  const isOpen = data?.isOpen ?? false;
  const pendingCount = goals.filter((g) => EDITABLE.includes(g.status)).length;
  const canSubmit = isOpen && totalWeight === 100 && pendingCount > 0;
  const weightOk = totalWeight === 100;

  // ---------- Hành động ----------
  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditing(goal);
    form.setFieldsValue({
      title: goal.title,
      description: goal.description ?? undefined,
      expectedOutput: goal.expectedOutput,
      weight: goal.weight,
      dueDate: dayjs(goal.dueDate),
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!periodId) return;
    let values: GoalFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return; // Lỗi validate đã hiển thị trên form
    }
    setSaving(true);
    try {
      const body = {
        title: values.title,
        description: values.description || null,
        expectedOutput: values.expectedOutput,
        weight: values.weight,
        dueDate: values.dueDate.format('YYYY-MM-DD'),
      };
      const res = editing
        ? await apiFetch<{ message: string }>(`/api/goals/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify(body),
          })
        : await apiFetch<{ message: string }>('/api/goals', {
            method: 'POST',
            body: JSON.stringify({ ...body, periodId }),
          });
      message.success(res.message);
      setModalOpen(false);
      await loadGoals(periodId);
    } catch (e) {
      message.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (goal: Goal) => {
    if (!periodId) return;
    setDeletingId(goal.id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/goals/${goal.id}`, { method: 'DELETE' });
      message.success(res.message);
      await loadGoals(periodId);
    } catch (e) {
      message.error(errMsg(e));
    } finally {
      setDeletingId(null);
    }
  };

  const handleSubmit = async () => {
    if (!periodId) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/goals/submit', {
        method: 'POST',
        body: JSON.stringify({ periodId }),
      });
      message.success(res.message);
      await loadGoals(periodId);
    } catch (e) {
      message.error(errMsg(e));
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Hiển thị ----------
  const period = data?.period;
  const deadlineInfo = (() => {
    if (!data) return null;
    if (data.period.status !== 'OPEN') {
      return <Tag color="default">Kỳ không mở đăng ký</Tag>;
    }
    if (!isOpen) return <Tag color="red">Đã quá hạn đăng ký</Tag>;
    const days = daysUntil(data.goalDeadline);
    return (
      <Tag color={days <= 3 ? 'red' : days <= 7 ? 'orange' : 'green'} className="font-semibold">
        {days <= 0 ? 'Hết hạn trong hôm nay' : `Còn ${days} ngày`}
      </Tag>
    );
  })();

  const columns: ColumnsType<Goal> = [
    {
      title: 'Tên mục tiêu',
      dataIndex: 'title',
      key: 'title',
      width: '28%',
      render: (title: string, record) => (
        <div>
          <div className="font-semibold text-slate-800">{title}</div>
          {record.description && <div className="text-xs text-slate-500 mt-0.5">{record.description}</div>}
          {record.status === 'REVISION_REQUESTED' && record.reviewNote && (
            <Alert
              type="warning"
              showIcon
              className="mt-2"
              title={`Yêu cầu sửa từ ${record.reviewedBy?.fullName ?? 'người duyệt'}`}
              description={<span className="whitespace-pre-line">{record.reviewNote}</span>}
            />
          )}
        </div>
      ),
    },
    {
      title: 'Kết quả đầu ra',
      dataIndex: 'expectedOutput',
      key: 'expectedOutput',
      render: (v: string) => <span className="text-sm text-slate-700 whitespace-pre-line">{v}</span>,
    },
    {
      title: 'Trọng số',
      dataIndex: 'weight',
      key: 'weight',
      align: 'center',
      width: 100,
      render: (w: number) => <span className="font-bold text-indigo-600">{w}%</span>,
    },
    {
      title: 'Hạn hoàn thành',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 130,
      render: (d: string) => fmtDate(d),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (s: Goal['status'], record) => (
        <Tooltip
          title={
            record.status === 'APPROVED'
              ? `Duyệt bởi ${record.reviewedBy?.fullName ?? '—'} lúc ${fmtDateTime(record.reviewedAt)}`
              : record.status === 'SUBMITTED'
              ? `Gửi lúc ${fmtDateTime(record.submittedAt)}`
              : undefined
          }
        >
          <span>
            <GoalStatusTag status={s} />
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Hành động',
      key: 'action',
      width: 120,
      render: (_: unknown, record) => {
        const editable = isOpen && EDITABLE.includes(record.status);
        if (!editable) {
          const reason =
            record.status === 'APPROVED'
              ? 'Mục tiêu đã được duyệt và bị khóa'
              : record.status === 'SUBMITTED'
              ? 'Đang chờ cấp trên duyệt'
              : 'Đã hết hạn đăng ký KPI';
          return (
            <Tooltip title={reason}>
              <Lock className="w-4 h-4 text-slate-400" />
            </Tooltip>
          );
        }
        return (
          <div className="flex items-center gap-1">
            <Tooltip title="Sửa">
              <Button size="small" type="text" icon={<Edit3 className="w-4 h-4 text-blue-600" />} onClick={() => openEdit(record)} />
            </Tooltip>
            <Popconfirm
              title="Xóa mục tiêu này?"
              description="Thao tác không thể hoàn tác."
              okText="Xóa"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDelete(record)}
            >
              <Button
                size="small"
                type="text"
                danger
                loading={deletingId === record.id}
                icon={<Trash2 className="w-4 h-4" />}
              />
            </Popconfirm>
          </div>
        );
      },
    },
  ];

  const remainingForModal = Math.round((100 - (totalWeight - (editing?.weight ?? 0))) * 100) / 100;

  return (
    <div className="space-y-5">
      {/* ---------- Thanh chọn kỳ & hạn đăng ký ---------- */}
      <div className="glass-card p-5 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center border border-indigo-500/20">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">Mục tiêu KPI của tôi</h2>
              <p className="text-xs text-slate-500">
                Đăng ký mục tiêu đầu kỳ, tổng trọng số phải bằng 100% trước khi gửi cấp trên phê duyệt.
              </p>
            </div>
          </div>
          <Select
            className="min-w-[280px]"
            placeholder="Chọn kỳ đánh giá"
            loading={periods === null}
            value={periodId ?? undefined}
            onChange={(v: number) => setPeriodId(v)}
            options={(periods ?? []).map((p) => ({
              value: p.id,
              label: `${p.name}${p.isGoalOpen ? '' : ' (đã khóa)'}`,
            }))}
          />
        </div>

        {data && period && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-indigo-500" />
              Hạn đăng ký KPI: <b className="text-slate-900">{fmtDateTime(data.goalDeadline)}</b>
              {deadlineInfo}
            </span>
            <span>
              Thời gian kỳ: <b className="text-slate-900">{fmtDate(period.startDate)} – {fmtDate(period.endDate)}</b>
            </span>
            <span className="flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-amber-500" />
              Người duyệt:{' '}
              <b className="text-slate-900">
                {data.approver.fullName}
                {data.approver.code ? ` (${data.approver.code})` : ''}
              </b>
            </span>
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
      ) : (
        <div className="glass-card p-5 rounded-2xl space-y-4">
          {!isOpen && (
            <Alert
              type="info"
              showIcon
              title="Kỳ đánh giá đã hết hạn đăng ký hoặc chưa mở. Bạn chỉ có thể xem các mục tiêu."
            />
          )}

          {/* ---------- Tổng trọng số & hành động ---------- */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              className={`flex-1 min-w-[260px] px-4 py-3 rounded-xl border ${
                weightOk ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-300'
              }`}
            >
              <div className={`text-sm font-bold ${weightOk ? 'text-emerald-700' : 'text-rose-700'}`}>
                Tổng trọng số: {totalWeight}/100%
                {!weightOk && (
                  <span className="ml-2 text-xs font-medium">
                    {totalWeight > 100
                      ? `(vượt ${Math.round((totalWeight - 100) * 100) / 100}%)`
                      : `(còn thiếu ${Math.round((100 - totalWeight) * 100) / 100}%)`}
                  </span>
                )}
              </div>
              <Progress
                percent={Math.min(totalWeight, 100)}
                showInfo={false}
                size="small"
                strokeColor={weightOk ? '#10b981' : '#f43f5e'}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate} disabled={!isOpen} className="rounded-xl">
                Thêm mục tiêu
              </Button>
              <Tooltip
                title={
                  !isOpen
                    ? 'Đã hết hạn đăng ký KPI'
                    : pendingCount === 0
                    ? 'Không có mục tiêu Nháp/Cần sửa để gửi'
                    : !weightOk
                    ? 'Tổng trọng số phải bằng đúng 100%'
                    : undefined
                }
              >
                <span>
                  <Popconfirm
                    title="Gửi duyệt mục tiêu KPI?"
                    description={`Gửi ${pendingCount} mục tiêu tới ${data?.approver.fullName}. Sau khi gửi bạn không thể sửa cho tới khi có phản hồi.`}
                    okText="Gửi duyệt"
                    cancelText="Hủy"
                    onConfirm={handleSubmit}
                    disabled={!canSubmit}
                  >
                    <Button
                      type="primary"
                      icon={<Send className="w-4 h-4" />}
                      disabled={!canSubmit}
                      loading={submitting}
                      className="rounded-xl bg-indigo-600"
                    >
                      Gửi duyệt
                    </Button>
                  </Popconfirm>
                </span>
              </Tooltip>
            </div>
          </div>

          <Table<Goal>
            rowKey="id"
            dataSource={goals}
            columns={columns}
            pagination={false}
            rowClassName={(r) => (r.status === 'REVISION_REQUESTED' ? 'bg-amber-50/60' : '')}
            locale={{
              emptyText: (
                <Empty
                  description={isOpen ? 'Bạn chưa có mục tiêu nào. Bấm "Thêm mục tiêu" để bắt đầu.' : 'Không có mục tiêu nào trong kỳ này'}
                />
              ),
            }}
            scroll={{ x: 900 }}
          />
        </div>
      )}

      {/* ---------- Modal Thêm / Sửa ---------- */}
      <Modal
        title={editing ? 'Sửa mục tiêu KPI' : 'Thêm mục tiêu KPI'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        okText={editing ? 'Lưu thay đổi' : 'Thêm mục tiêu'}
        cancelText="Hủy"
        confirmLoading={saving}
        forceRender
        width={620}
      >
        {editing?.status === 'REVISION_REQUESTED' && editing.reviewNote && (
          <Alert type="warning" showIcon className="mb-4" title="Lý do yêu cầu sửa" description={editing.reviewNote} />
        )}
        <Form form={form} layout="vertical" requiredMark>
          <Form.Item
            name="title"
            label="Tên mục tiêu"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tên mục tiêu' },
              { max: 200, message: 'Tên mục tiêu tối đa 200 ký tự' },
            ]}
          >
            <Input placeholder="VD: Hoàn thành module thanh toán trực tuyến" maxLength={200} showCount />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} placeholder="Mô tả ngắn gọn bối cảnh, phạm vi (không bắt buộc)" />
          </Form.Item>
          <Form.Item
            name="expectedOutput"
            label="Kết quả đầu ra dự kiến"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập kết quả đầu ra dự kiến' }]}
          >
            <Input.TextArea rows={3} placeholder="VD: Module được triển khai production, tỷ lệ lỗi < 1%" />
          </Form.Item>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Form.Item
              name="weight"
              label="Trọng số (%)"
              extra={`Trọng số còn trống: ${remainingForModal}%`}
              rules={[
                { required: true, message: 'Vui lòng nhập trọng số' },
                {
                  validator: (_, v: number | null) =>
                    v === null || v === undefined || (v > 0 && v <= 100)
                      ? Promise.resolve()
                      : Promise.reject(new Error('Trọng số phải lớn hơn 0 và không vượt quá 100')),
                },
              ]}
            >
              <InputNumber className="w-full" min={0} max={100} step={5} precision={2} suffix="%" />
            </Form.Item>
            <Form.Item
              name="dueDate"
              label="Hạn hoàn thành"
              rules={[{ required: true, message: 'Vui lòng chọn hạn hoàn thành' }]}
            >
              <DatePicker
                className="w-full"
                format="DD/MM/YYYY"
                placeholder="Chọn ngày"
                disabledDate={(d) =>
                  !!period &&
                  (d.isBefore(dayjs(period.startDate).startOf('day')) || d.isAfter(dayjs(period.endDate).endOf('day')))
                }
              />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
