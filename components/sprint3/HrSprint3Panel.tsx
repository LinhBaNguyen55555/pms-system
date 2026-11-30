'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Table, Button, Tag, Select, Modal, Form, Input, message, Popconfirm } from 'antd';
import { Calendar, Plus, CheckCircle2, Award, ClipboardCheck, RotateCcw } from 'lucide-react';
import type { AppraisalPeriod, EvaluationFormItem } from './types';
import { formatDateVN, FORM_STATUS_META, REWARD_TYPE_LABELS } from './types';

interface HrSprint3PanelProps {
  periods: AppraisalPeriod[];
  onPeriodsChanged: () => void;
}

export default function HrSprint3Panel({ periods, onPeriodsChanged }: HrSprint3PanelProps) {
  const defaultPeriodId = useMemo(() => {
    const open = periods.find((p) => p.status === 'OPEN' || p.status === 'REVIEWING');
    return open?.id || periods[0]?.id || null;
  }, [periods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(defaultPeriodId);
  const [forms, setForms] = useState<EvaluationFormItem[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('MANAGER_REVIEWED');

  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [periodForm] = Form.useForm();

  useEffect(() => {
    if (!selectedPeriodId && defaultPeriodId) {
      setSelectedPeriodId(defaultPeriodId);
    }
  }, [defaultPeriodId, selectedPeriodId]);

  const fetchHrForms = useCallback(async (pid: number) => {
    setLoadingForms(true);
    try {
      const res = await fetch(`/api/evaluations?periodId=${pid}`);
      const data = await res.json();
      if (res.ok) setForms(data.forms || []);
    } catch {
      message.error('Lỗi tải danh sách phiếu đánh giá');
    } finally {
      setLoadingForms(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPeriodId) fetchHrForms(selectedPeriodId);
  }, [selectedPeriodId, fetchHrForms]);

  const handleChangePeriodStatus = async (periodId: number, status: string) => {
    try {
      const res = await fetch(`/api/periods/${periodId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        onPeriodsChanged();
      } else {
        message.error(data.error || 'Lỗi cập nhật trạng thái kỳ');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const handleCreatePeriod = async () => {
    try {
      const values = await periodForm.validateFields();
      setSavingPeriod(true);
      const res = await fetch('/api/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setPeriodModalOpen(false);
        periodForm.resetFields();
        onPeriodsChanged();
      } else {
        message.error(data.error || 'Lỗi tạo kỳ đánh giá');
      }
    } catch {
      // validation error
    } finally {
      setSavingPeriod(false);
    }
  };

  const handleCouncilApprove = async (formId: number, rewardDecision: 'APPROVED' | 'REJECTED') => {
    if (!selectedPeriodId) return;
    try {
      const res = await fetch(`/api/evaluations/${formId}/council-approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardDecision }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        fetchHrForms(selectedPeriodId);
      } else {
        message.error(data.error || 'Lỗi phê duyệt');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const stats = useMemo(() => {
    const total = forms.length;
    const selfSubmitted = forms.filter((f) => f.status === 'SELF_SUBMITTED').length;
    const mgrReviewed = forms.filter((f) => f.status === 'MANAGER_REVIEWED').length;
    const completed = forms.filter((f) => f.status === 'COMPLETED').length;
    return { total, selfSubmitted, mgrReviewed, completed };
  }, [forms]);

  const filteredForms = useMemo(() => {
    if (statusFilter === 'all') return forms;
    return forms.filter((f) => f.status === statusFilter);
  }, [forms, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Section 1: Quản lý Kỳ đánh giá */}
      <div className="glass-card p-6 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600" />
              Quản lý Kỳ đánh giá hiệu suất (Appraisal Periods)
            </h3>
            <p className="text-xs text-slate-500">
              Thiết lập mốc thời gian đăng ký KPI, tự đánh giá và chấm điểm quản lý cho toàn công ty.
            </p>
          </div>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setPeriodModalOpen(true)}
            className="rounded-xl bg-indigo-600 font-semibold"
          >
            Tạo kỳ đánh giá mới
          </Button>
        </div>

        <Table
          size="small"
          pagination={false}
          dataSource={periods.map((p) => ({ ...p, key: p.id }))}
          columns={[
            {
              title: 'Tên kỳ đánh giá',
              dataIndex: 'name',
              render: (name: string) => <span className="font-bold text-slate-900">{name}</span>,
            },
            {
              title: 'Thời gian',
              key: 'range',
              render: (_: unknown, p: AppraisalPeriod) => (
                <span className="text-xs text-slate-600">
                  {formatDateVN(p.startDate)} – {formatDateVN(p.endDate)}
                </span>
              ),
            },
            {
              title: 'Hạn KPI / Tự đánh giá / Quản lý',
              key: 'deadlines',
              render: (_: unknown, p: AppraisalPeriod) => (
                <div className="text-[11px] text-slate-600 space-y-0.5">
                  <div>KPI: <strong>{formatDateVN(p.goalDeadline)}</strong></div>
                  <div>NV tự chấm: <strong>{formatDateVN(p.selfReviewDeadline)}</strong></div>
                  <div>QL duyệt: <strong>{formatDateVN(p.managerReviewDeadline)}</strong></div>
                </div>
              ),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              render: (st: string, p: AppraisalPeriod) => (
                <Select
                  size="small"
                  value={st}
                  onChange={(val) => handleChangePeriodStatus(p.id, val)}
                  className="w-36"
                  options={[
                    { value: 'DRAFT', label: 'Nháp (DRAFT)' },
                    { value: 'OPEN', label: 'Đang mở (OPEN)' },
                    { value: 'REVIEWING', label: 'Đang duyệt' },
                    { value: 'CLOSED', label: 'Đã đóng (CLOSED)' },
                  ]}
                />
              ),
            },
          ]}
        />
      </div>

      {/* Section 2: Hội đồng xét duyệt kết quả & Đề xuất đãi ngộ */}
      <div className="glass-card p-6 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-emerald-600" />
              Hội đồng xét duyệt kết quả & Đề xuất đãi ngộ (Sprint 3)
            </h3>
            <p className="text-xs text-slate-500">
              Chờ quản lý chấm: <strong>{stats.selfSubmitted}</strong> • Chờ Hội đồng duyệt:{' '}
              <strong className="text-purple-700">{stats.mgrReviewed}</strong> • Hoàn tất:{' '}
              <strong className="text-emerald-700">{stats.completed}</strong> / {stats.total} phiếu
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedPeriodId ?? undefined}
              onChange={setSelectedPeriodId}
              className="w-72"
              options={periods.map((p) => ({ value: p.id, label: p.name }))}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-52"
              options={[
                { value: 'all', label: `Tất cả (${forms.length})` },
                { value: 'MANAGER_REVIEWED', label: `Chờ Hội đồng duyệt (${stats.mgrReviewed})` },
                { value: 'SELF_SUBMITTED', label: `Chờ Quản lý chấm (${stats.selfSubmitted})` },
                { value: 'COMPLETED', label: `Đã hoàn tất (${stats.completed})` },
              ]}
            />
            <Button
              icon={<RotateCcw className="w-4 h-4" />}
              onClick={() => selectedPeriodId && fetchHrForms(selectedPeriodId)}
              loading={loadingForms}
            >
              Làm mới
            </Button>
          </div>
        </div>

        <Table
          loading={loadingForms}
          dataSource={filteredForms.map((f) => ({ ...f, key: f.id }))}
          pagination={{ pageSize: 10 }}
          columns={[
            {
              title: 'Nhân viên & Phòng ban',
              key: 'emp',
              render: (_: unknown, f: EvaluationFormItem) => (
                <div>
                  <div className="font-bold text-slate-900">
                    <span className="font-mono text-xs text-blue-600 mr-1.5">
                      {f.employee.code}
                    </span>
                    {f.employee.fullName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {f.employee.department?.name} • {f.employee.position?.name}
                  </div>
                </div>
              ),
            },
            {
              title: 'NV / QL chấm',
              key: 'scores',
              align: 'center' as const,
              render: (_: unknown, f: EvaluationFormItem) => (
                <div className="text-xs font-mono">
                  <span className="text-blue-700">
                    {f.selfTotalScore !== null && f.selfTotalScore !== undefined
                      ? f.selfTotalScore.toFixed(1)
                      : '—'}
                  </span>
                  {' / '}
                  <span className="text-purple-700 font-bold">
                    {f.managerTotalScore !== null && f.managerTotalScore !== undefined
                      ? f.managerTotalScore.toFixed(1)
                      : '—'}
                  </span>
                </div>
              ),
            },
            {
              title: 'Xếp loại',
              dataIndex: 'finalGrade',
              align: 'center' as const,
              render: (g: string | null) => (g ? <Tag color="purple">Hạng {g}</Tag> : '—'),
            },
            {
              title: 'Nhận xét Trưởng bộ phận',
              dataIndex: 'managerNote',
              render: (n: string | null) => (
                <span className="text-xs text-slate-600 line-clamp-2">{n || '—'}</span>
              ),
            },
            {
              title: 'Đề xuất đãi ngộ',
              key: 'reward',
              render: (_: unknown, f: EvaluationFormItem) =>
                f.rewardProposals && f.rewardProposals.length > 0 ? (
                  <div className="space-y-1">
                    <Tag color="magenta" icon={<Award className="w-3 h-3 inline mr-1" />}>
                      {REWARD_TYPE_LABELS[f.rewardProposals[0].type] ||
                        f.rewardProposals[0].type}
                    </Tag>
                    {f.rewardProposals[0].reason && (
                      <div className="text-[11px] text-slate-500">
                        {f.rewardProposals[0].reason}
                      </div>
                    )}
                  </div>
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
              title: 'Hội đồng duyệt',
              key: 'act',
              align: 'center' as const,
              render: (_: unknown, f: EvaluationFormItem) =>
                f.status === 'MANAGER_REVIEWED' ? (
                  <Popconfirm
                    title="Phê duyệt chốt kết quả & đề xuất đãi ngộ?"
                    okText="Phê duyệt chốt"
                    cancelText="Hủy"
                    onConfirm={() => handleCouncilApprove(f.id, 'APPROVED')}
                  >
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      className="bg-emerald-600 rounded-lg text-xs"
                    >
                      Chốt duyệt
                    </Button>
                  </Popconfirm>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                ),
            },
          ]}
        />
      </div>

      {/* Modal tạo kỳ đánh giá */}
      <Modal
        title="Tạo kỳ đánh giá mới"
        open={periodModalOpen}
        onOk={handleCreatePeriod}
        onCancel={() => setPeriodModalOpen(false)}
        confirmLoading={savingPeriod}
        okText="Tạo kỳ đánh giá"
        cancelText="Hủy"
      >
        <Form form={periodForm} layout="vertical" className="mt-4">
          <Form.Item
            name="name"
            label="Tên kỳ đánh giá"
            rules={[{ required: true, message: 'Nhập tên kỳ đánh giá!' }]}
          >
            <Input placeholder="VD: Đánh giá Hiệu suất Quý 1/2027" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-3">
            <Form.Item name="startDate" label="Ngày bắt đầu" rules={[{ required: true }]}>
              <Input type="date" />
            </Form.Item>
            <Form.Item name="endDate" label="Ngày kết thúc" rules={[{ required: true }]}>
              <Input type="date" />
            </Form.Item>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Form.Item name="goalDeadline" label="Hạn đăng ký KPI">
              <Input type="date" />
            </Form.Item>
            <Form.Item
              name="selfReviewDeadline"
              label="Hạn tự đánh giá"
              rules={[{ required: true }]}
            >
              <Input type="date" />
            </Form.Item>
            <Form.Item
              name="managerReviewDeadline"
              label="Hạn QL chấm"
              rules={[{ required: true }]}
            >
              <Input type="date" />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
