'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertCircle,
  BookOpenCheck,
  Building2,
  ClipboardList,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type { GoalCatalogItem, GoalLockState, TeamGoalGroup } from './types';
import { formatDateInputVN, formatDateVN } from '@/components/evaluations/types';

interface PeriodOption {
  id: number;
  name: string;
  status: string;
  endDate?: string;
}

interface DepartmentOption {
  id: number;
  name: string;
  code: string;
}

interface GoalCatalogSectionProps {
  role: 'MANAGER' | 'HR';
  periods: PeriodOption[];
  selectedPeriodId: number | null;
  onSelectPeriod: (periodId: number) => void;
  teamMembers?: TeamGoalGroup[];
  onAssigned?: () => Promise<void> | void;
}

interface BatchDraftRow {
  key: string;
  title: string;
  expectedOutput: string;
  description: string;
  suggestedWeight: number;
  defaultDueDate: string;
}

function makeEmptyRow(defaultDueDate: string): BatchDraftRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    expectedOutput: '',
    description: '',
    suggestedWeight: 25,
    defaultDueDate,
  };
}

export default function GoalCatalogSection({
  role,
  periods,
  selectedPeriodId,
  onSelectPeriod,
  teamMembers = [],
  onAssigned,
}: GoalCatalogSectionProps) {
  const { message } = App.useApp();

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<GoalCatalogItem[]>([]);
  const [activePeriod, setActivePeriod] = useState<PeriodOption | null>(null);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [employeeDept, setEmployeeDept] = useState<DepartmentOption | null>(null);
  const [lockState, setLockState] = useState<GoalLockState>({
    isClosed: false,
    isPastGoalDeadline: false,
    isGoalLocked: false,
    goalDeadline: null,
  });

  // Filters
  const [searchText, setSearchText] = useState('');
  const [scopeFilter, setScopeFilter] = useState<string>('ALL');

  // Batch Create Modal ("Vấn đề tồn đọng -> Một loạt công việc KPI")
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [issueContext, setIssueContext] = useState('');
  const [targetDeptId, setTargetDeptId] = useState<number | 'COMPANY'>('COMPANY');
  const [batchRows, setBatchRows] = useState<BatchDraftRow[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);

  // Edit Single Catalog Modal
  const [editingItem, setEditingItem] = useState<GoalCatalogItem | null>(null);
  const [editDraft, setEditDraft] = useState({
    issueContext: '',
    title: '',
    expectedOutput: '',
    description: '',
    suggestedWeight: 25,
    defaultDueDate: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Selection & Direct Assign Modal (MANAGER only when teamMembers provided)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [assignTargets, setAssignTargets] = useState<GoalCatalogItem[]>([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignEmployeeIds, setAssignEmployeeIds] = useState<number[]>([]);
  const [assignSearchText, setAssignSearchText] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedPeriodId ? `?periodId=${selectedPeriodId}` : '';
      const res = await fetch(`/api/goals/catalog${qs}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items || []);
        setActivePeriod(data.period || null);
        setDepartments(data.departments || []);
        setEmployeeDept(data.employeeDepartment || null);
        if (data.lockState) setLockState(data.lockState);
      } else {
        message.error(data.error || 'Lỗi tải bảng KPI có sẵn');
      }
    } catch {
      message.error('Lỗi kết nối khi tải bảng KPI có sẵn');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId, message]);

  useEffect(() => {
    let ignore = false;
    const qs = selectedPeriodId ? `?periodId=${selectedPeriodId}` : '';
    fetch(`/api/goals/catalog${qs}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setItems(data.items || []);
          setActivePeriod(data.period || null);
          setDepartments(data.departments || []);
          setEmployeeDept(data.employeeDepartment || null);
          if (data.lockState) setLockState(data.lockState);
        } else {
          message.error(data.error || 'Lỗi tải bảng KPI có sẵn');
        }
      })
      .catch(() => {
        if (!ignore) message.error('Lỗi kết nối khi tải bảng KPI có sẵn');
      });
    return () => {
      ignore = true;
    };
  }, [selectedPeriodId, message]);

  const defaultDueForActivePeriod = useMemo(() => {
    const matched = periods.find((p) => p.id === (activePeriod?.id ?? selectedPeriodId));
    const endDate = matched?.endDate || activePeriod?.endDate;
    return endDate
      ? formatDateInputVN(endDate)
      : formatDateInputVN(new Date());
  }, [periods, activePeriod, selectedPeriodId]);

  const filteredItems = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (scopeFilter === 'COMPANY' && item.departmentId !== null) return false;
      if (scopeFilter === 'MINE' && item.departmentId !== employeeDept?.id) return false;
      if (
        scopeFilter !== 'ALL' &&
        scopeFilter !== 'COMPANY' &&
        scopeFilter !== 'MINE' &&
        String(item.departmentId) !== scopeFilter
      ) {
        return false;
      }
      if (!kw) return true;
      return (
        item.issueContext.toLowerCase().includes(kw) ||
        item.title.toLowerCase().includes(kw) ||
        item.expectedOutput.toLowerCase().includes(kw) ||
        (item.description || '').toLowerCase().includes(kw)
      );
    });
  }, [items, scopeFilter, employeeDept, searchText]);

  const stats = useMemo(() => {
    const distinctIssues = new Set(items.map((i) => i.issueContext.trim().toLowerCase())).size;
    const activeCount = items.filter((i) => i.isActive).length;
    const totalPicked = items.reduce((sum, i) => sum + (i.pickedCount || 0), 0);
    return { distinctIssues, activeCount, totalPicked };
  }, [items]);

  const openBatchCreateModal = () => {
    setIssueContext('');
    setTargetDeptId(role === 'HR' ? 'COMPANY' : (employeeDept?.id ?? 'COMPANY'));
    setBatchRows([
      makeEmptyRow(defaultDueForActivePeriod),
      makeEmptyRow(defaultDueForActivePeriod),
    ]);
    setCreateModalOpen(true);
  };

  const handleSaveBatch = async () => {
    const targetPid = activePeriod?.id ?? selectedPeriodId;
    if (!targetPid) {
      message.error('Vui lòng chọn kỳ đánh giá!');
      return;
    }
    if (!issueContext.trim()) {
      message.error('Vui lòng nhập vấn đề tồn đọng / khó khăn sau cuộc họp!');
      return;
    }
    if (batchRows.length === 0) {
      message.error('Cần ít nhất 1 công việc mục tiêu KPI!');
      return;
    }

    for (let i = 0; i < batchRows.length; i += 1) {
      const r = batchRows[i];
      if (!r.title.trim()) {
        message.error(`Công việc #${i + 1}: Vui lòng nhập tên mục tiêu KPI!`);
        return;
      }
      if (!r.expectedOutput.trim()) {
        message.error(`Công việc #${i + 1}: Vui lòng nhập chỉ tiêu / kết quả đầu ra cần đạt!`);
        return;
      }
      if (!Number.isFinite(r.suggestedWeight) || r.suggestedWeight <= 0 || r.suggestedWeight > 100) {
        message.error(`Công việc #${i + 1}: Tỷ trọng gợi ý phải lớn hơn 0% và tối đa 100%!`);
        return;
      }
      if (!r.defaultDueDate) {
        message.error(`Công việc #${i + 1}: Vui lòng chọn hạn hoàn thành!`);
        return;
      }
    }

    setSavingBatch(true);
    try {
      const payload: Record<string, unknown> = {
        periodId: targetPid,
        issueContext: issueContext.trim(),
        items: batchRows.map((r) => ({
          title: r.title.trim(),
          expectedOutput: r.expectedOutput.trim(),
          description: r.description.trim(),
          suggestedWeight: Number(r.suggestedWeight),
          defaultDueDate: r.defaultDueDate,
        })),
      };

      if (role === 'HR') {
        payload.departmentId = targetDeptId === 'COMPANY' ? null : Number(targetDeptId);
      } else if (employeeDept?.id) {
        payload.departmentId = employeeDept.id;
      }

      const res = await fetch('/api/goals/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setCreateModalOpen(false);
        await loadCatalog();
      } else {
        message.error(data.error || 'Không thể lưu bảng KPI có sẵn');
      }
    } catch {
      message.error('Lỗi kết nối khi lưu bảng KPI có sẵn');
    } finally {
      setSavingBatch(false);
    }
  };

  const canModifyItem = (item: GoalCatalogItem) => {
    if (lockState.isClosed) return false;
    if (role === 'HR') return true;
    return item.departmentId !== null && item.departmentId === employeeDept?.id;
  };

  const openEditModal = (item: GoalCatalogItem) => {
    setEditingItem(item);
    setEditDraft({
      issueContext: item.issueContext,
      title: item.title,
      expectedOutput: item.expectedOutput,
      description: item.description || '',
      suggestedWeight: item.suggestedWeight,
      defaultDueDate: formatDateInputVN(item.defaultDueDate),
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    if (!editDraft.issueContext.trim() || !editDraft.title.trim() || !editDraft.expectedOutput.trim()) {
      message.error('Vui lòng điền đầy đủ vấn đề tồn đọng, tên KPI và kết quả đầu ra!');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/goals/catalog/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueContext: editDraft.issueContext.trim(),
          title: editDraft.title.trim(),
          expectedOutput: editDraft.expectedOutput.trim(),
          description: editDraft.description.trim(),
          suggestedWeight: Number(editDraft.suggestedWeight),
          defaultDueDate: editDraft.defaultDueDate,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setEditingItem(null);
        await loadCatalog();
      } else {
        message.error(data.error || 'Không thể cập nhật mục tiêu KPI');
      }
    } catch {
      message.error('Lỗi kết nối khi cập nhật mục tiêu KPI');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (item: GoalCatalogItem, nextVal: boolean) => {
    try {
      const res = await fetch(`/api/goals/catalog/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextVal }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await loadCatalog();
      } else {
        message.error(data.error || 'Không thể thay đổi trạng thái hiển thị');
      }
    } catch {
      message.error('Lỗi kết nối khi thay đổi trạng thái');
    }
  };

  const handleDeleteCatalog = async (catalogId: number) => {
    try {
      const res = await fetch(`/api/goals/catalog/${catalogId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setSelectedRowKeys((prev) => prev.filter((k) => k !== catalogId));
        await loadCatalog();
      } else {
        message.error(data.error || 'Không thể xóa mục tiêu bảng KPI có sẵn');
      }
    } catch {
      message.error('Lỗi kết nối khi xóa mục tiêu bảng KPI có sẵn');
    }
  };

  const openAssignModal = (targets: GoalCatalogItem[]) => {
    if (targets.length === 0) return;
    setAssignTargets(targets);
    setAssignEmployeeIds([]);
    setAssignSearchText('');
    setAssignModalOpen(true);
  };

  const filteredAssignMembers = useMemo(() => {
    const kw = assignSearchText.trim().toLowerCase();
    if (!kw) return teamMembers;
    return teamMembers.filter(
      (m) =>
        m.employee.fullName.toLowerCase().includes(kw) ||
        m.employee.code.toLowerCase().includes(kw) ||
        (m.employee.position?.name || '').toLowerCase().includes(kw)
    );
  }, [teamMembers, assignSearchText]);

  const handleConfirmAssign = async () => {
    const targetPid = activePeriod?.id ?? selectedPeriodId;
    if (!targetPid || assignTargets.length === 0 || assignEmployeeIds.length === 0) {
      message.error('Vui lòng chọn ít nhất 1 nhân sự để giao KPI!');
      return;
    }

    setAssigning(true);
    try {
      const res = await fetch('/api/goals/catalog/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: targetPid,
          catalogIds: assignTargets.map((t) => t.id),
          employeeIds: assignEmployeeIds,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setAssignModalOpen(false);
        setSelectedRowKeys([]);
        await loadCatalog();
        await onAssigned?.();
      } else {
        message.error(data.error || 'Không thể giao KPI cho nhân sự');
      }
    } catch {
      message.error('Lỗi kết nối khi giao KPI cho nhân sự');
    } finally {
      setAssigning(false);
    }
  };

  const columns: ColumnsType<GoalCatalogItem> = [
    {
      title: 'STT',
      key: 'idx',
      width: 52,
      align: 'center',
      render: (_: unknown, __: GoalCatalogItem, idx: number) => (
        <span className="font-semibold text-slate-600 tabular-nums">{idx + 1}</span>
      ),
    },
    {
      title: 'Vấn đề tồn đọng & Phạm vi',
      key: 'issueContext',
      width: 245,
      render: (_: unknown, record: GoalCatalogItem) => (
        <div className="space-y-1.5 text-left">
          <div className="flex flex-wrap items-center gap-1">
            {record.department ? (
              <Tag color="blue" className="m-0 text-[11px] font-semibold">
                {record.department.name}
              </Tag>
            ) : (
              <Tag color="purple" className="m-0 text-[11px] font-semibold">
                Toàn công ty
              </Tag>
            )}
          </div>
          <div className="text-xs font-semibold text-rose-800 bg-rose-50/70 border border-rose-200/70 rounded-lg px-2 py-1 leading-snug">
            {record.issueContext}
          </div>
          {record.createdBy && (
            <div className="text-[11px] text-slate-500">
              Lập bởi: {record.createdBy.fullName}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Mục tiêu công việc & Đầu ra cần đạt',
      key: 'title',
      render: (_: unknown, record: GoalCatalogItem) => (
        <div className="space-y-1 text-left">
          <div className="font-bold text-slate-900 text-xs">{record.title}</div>
          <div className="text-xs text-slate-700 text-justify [text-align-last:left]">
            <strong>Đầu ra:</strong> {record.expectedOutput}
          </div>
          {record.description && (
            <div className="text-xs text-slate-500 text-justify [text-align-last:left]">
              {record.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Tỷ trọng gợi ý',
      dataIndex: 'suggestedWeight',
      key: 'suggestedWeight',
      width: 105,
      align: 'center',
      render: (w: number) => (
        <span className="font-bold text-indigo-700 tabular-nums">{w}%</span>
      ),
    },
    {
      title: 'Hạn dự kiến',
      dataIndex: 'defaultDueDate',
      key: 'defaultDueDate',
      width: 108,
      align: 'center',
      render: (val: string) => (
        <span className="text-xs text-slate-700 tabular-nums">
          {formatDateVN(val)}
        </span>
      ),
    },
    {
      title: 'Đã chọn / Giao',
      key: 'pickedCount',
      width: 112,
      align: 'center',
      render: (_: unknown, record: GoalCatalogItem) => (
        <Tag
          color={(record.pickedCount || 0) > 0 ? 'green' : 'default'}
          className="m-0 font-semibold tabular-nums"
        >
          {record.pickedCount || 0} lượt
        </Tag>
      ),
    },
    {
      title: 'Hiển thị',
      key: 'isActive',
      width: 96,
      align: 'center',
      render: (_: unknown, record: GoalCatalogItem) =>
        canModifyItem(record) ? (
          <Switch
            size="small"
            checked={record.isActive}
            onChange={(checked) => handleToggleActive(record, checked)}
          />
        ) : (
          <Tag color={record.isActive ? 'green' : 'default'} className="m-0 text-[11px]">
            {record.isActive ? 'Đang mở' : 'Đang ẩn'}
          </Tag>
        ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: role === 'MANAGER' && teamMembers.length > 0 ? 185 : 100,
      align: 'center',
      render: (_: unknown, record: GoalCatalogItem) => {
        const modifiable = canModifyItem(record);
        return (
          <Space size={4}>
            {role === 'MANAGER' && teamMembers.length > 0 && !lockState.isGoalLocked && record.isActive && (
              <Tooltip title="Giao thẳng KPI này xuống nhân sự trực thuộc">
                <Button
                  size="small"
                  type="primary"
                  icon={<Send className="w-3 h-3" />}
                  onClick={() => openAssignModal([record])}
                  className="rounded-lg bg-indigo-600 text-xs font-semibold"
                >
                  Giao NV
                </Button>
              </Tooltip>
            )}
            {modifiable ? (
              <>
                <Tooltip title="Chỉnh sửa mục tiêu mẫu">
                  <Button
                    size="small"
                    type="text"
                    icon={<Edit3 className="w-3.5 h-3.5 text-blue-600" />}
                    onClick={() => openEditModal(record)}
                  />
                </Tooltip>
                <Popconfirm
                  title="Xóa mục tiêu này khỏi bảng KPI có sẵn?"
                  description="Các mục tiêu nhân viên đã nhận trước đó vẫn được giữ nguyên."
                  okText="Xóa"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => handleDeleteCatalog(record.id)}
                >
                  <Tooltip title="Xóa khỏi bảng KPI có sẵn">
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                    />
                  </Tooltip>
                </Popconfirm>
              </>
            ) : (
              role === 'MANAGER' && (
                <Tooltip title="KPI định hướng cấp công ty do HR ban hành (chỉ đọc)">
                  <span className="text-[11px] text-slate-500">Cấp công ty</span>
                </Tooltip>
              )
            )}
          </Space>
        );
      },
    },
  ];

  const selectedCatalogItems = useMemo(
    () => items.filter((i) => selectedRowKeys.includes(i.id) && i.isActive),
    [items, selectedRowKeys]
  );

  const batchTotalWeight = useMemo(
    () => Math.round(batchRows.reduce((s, r) => s + (Number(r.suggestedWeight) || 0), 0) * 100) / 100,
    [batchRows]
  );

  return (
    <div className="space-y-4">
      {/* Header + Toolbar (Single clean horizontal row) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
            <BookOpenCheck className="w-5 h-5 text-indigo-600 shrink-0" />
            Bảng KPI có sẵn (thiết lập từ vấn đề tồn đọng sau họp)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 m-0">
            Tổng hợp các vấn đề khó khăn của công ty / bộ phận cần khắc phục, tạo loạt công việc mục tiêu sẵn để nhân sự vào chọn hoặc giao trực tiếp xuống đội ngũ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'MANAGER' && teamMembers.length > 0 && selectedCatalogItems.length > 0 && !lockState.isGoalLocked && (
            <Button
              size="middle"
              type="default"
              icon={<Send className="w-3.5 h-3.5 text-indigo-600" />}
              onClick={() => openAssignModal(selectedCatalogItems)}
              className="rounded-xl border-indigo-300 text-indigo-700 bg-indigo-50 font-semibold"
            >
              Giao {selectedCatalogItems.length} KPI đã chọn
            </Button>
          )}
          {!lockState.isClosed && (
            <Button
              size="middle"
              type="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={openBatchCreateModal}
              className="rounded-xl bg-indigo-600 font-semibold shadow-xs"
            >
              Thiết lập KPI từ vấn đề sau họp
            </Button>
          )}
        </div>
      </div>

      {/* Filter Toolbar (1 row, 32px AntD middle controls) */}
      <div className="flex flex-wrap items-center gap-2.5 bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
        <div className="flex-1 min-w-[200px]">
          <Input
            size="middle"
            allowClear
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            placeholder="Tìm theo vấn đề tồn đọng, tên KPI, chỉ tiêu..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="rounded-lg"
          />
        </div>

        <Select
          size="middle"
          value={selectedPeriodId ?? undefined}
          onChange={onSelectPeriod}
          popupMatchSelectWidth={false}
          placeholder="Chọn kỳ đánh giá"
          className="w-[260px]"
          options={periods.map((p) => ({
            value: p.id,
            label: `${p.name} (${p.status})`,
          }))}
        />

        <Select
          size="middle"
          value={scopeFilter}
          onChange={setScopeFilter}
          className="w-[200px]"
          options={
            role === 'HR'
              ? [
                  { value: 'ALL', label: 'Tất cả phạm vi' },
                  { value: 'COMPANY', label: 'Toàn công ty' },
                  ...departments.map((d) => ({ value: String(d.id), label: d.name })),
                ]
              : [
                  { value: 'ALL', label: 'Tất cả (công ty & Phòng)' },
                  { value: 'MINE', label: employeeDept?.name || 'Phòng ban của tôi' },
                  { value: 'COMPANY', label: 'Toàn công ty' },
                ]
          }
        />

        <Button
          size="middle"
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          loading={loading}
          onClick={loadCatalog}
          className="rounded-lg"
        >
          Làm mới
        </Button>
      </div>

      {/* Compact Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-rose-800">Vấn đề tồn đọng sau họp</div>
            <div className="text-xl font-black text-rose-900 tabular-nums">{stats.distinctIssues}</div>
          </div>
          <AlertCircle className="w-5 h-5 text-rose-500" />
        </div>
        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-indigo-800">Mục tiêu KPI có sẵn (đang mở)</div>
            <div className="text-xl font-black text-indigo-900 tabular-nums">
              {stats.activeCount} / {items.length}
            </div>
          </div>
          <ClipboardList className="w-5 h-5 text-indigo-600" />
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-emerald-800">Lượt nhân sự đã nhận KPI</div>
            <div className="text-xl font-black text-emerald-900 tabular-nums">{stats.totalPicked}</div>
          </div>
          <Users className="w-5 h-5 text-emerald-600" />
        </div>
      </div>

      {/* Catalog Table */}
      <Table
        bordered
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={filteredItems}
        rowSelection={
          role === 'MANAGER' && teamMembers.length > 0 && !lockState.isGoalLocked
            ? {
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
                getCheckboxProps: (record) => ({
                  disabled: !record.isActive,
                }),
              }
            : undefined
        }
        pagination={{ pageSize: 8, showSizeChanger: false }}
        size="middle"
        scroll={{ x: 980 }}
        locale={{
          emptyText:
            'Chưa có mục tiêu nào trong bảng KPI có sẵn cho kỳ này. Hãy bấm "Thiết lập KPI từ vấn đề sau họp" để khởi tạo.',
        }}
      />

      {/* MODAL 1: Thiết lập hàng loạt công việc mục tiêu từ Vấn đề tồn đọng */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <BookOpenCheck className="w-5 h-5 text-indigo-600" />
            Thiết lập bảng KPI có sẵn từ vấn đề tồn đọng sau họp
          </div>
        }
        open={createModalOpen}
        onOk={handleSaveBatch}
        onCancel={() => setCreateModalOpen(false)}
        confirmLoading={savingBatch}
        okText={`Lưu vào bảng KPI (${batchRows.length} mục tiêu)`}
        cancelText="Hủy"
        width={860}
        destroyOnHidden
      >
        <div className="space-y-4 mt-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-bold text-slate-700 mb-1">Kỳ đánh giá áp dụng</div>
                <Input
                  disabled
                  value={activePeriod?.name || 'Kỳ hiện tại'}
                  className="rounded-lg font-semibold text-slate-800"
                />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-700 mb-1">Phạm vi áp dụng</div>
                {role === 'HR' ? (
                  <Select
                    value={targetDeptId}
                    onChange={(val) => setTargetDeptId(val)}
                    className="w-full"
                    options={[
                      { value: 'COMPANY', label: 'Toàn công ty (mọi phòng ban đều thấy)' },
                      ...departments.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                ) : (
                  <div className="h-8 px-3 rounded-lg bg-blue-50 border border-blue-200 flex items-center gap-2 text-xs font-semibold text-blue-800">
                    <Building2 className="w-3.5 h-3.5" />
                    {employeeDept?.name || 'Phòng ban trực thuộc'}
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-rose-800 mb-1">
                Vấn đề tồn đọng / Khó khăn sau cuộc họp cần khắc phục (*)
              </div>
              <Input
                value={issueContext}
                onChange={(e) => setIssueContext(e.target.value)}
                maxLength={255}
                placeholder="VD: Họp giao ban tháng: Tỷ lệ lỗi regression production cao và phản hồi ticket chậm SLA"
                className="rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">
                Danh sách công việc & Mục tiêu KPI giải quyết vấn đề ({batchRows.length})
              </div>
              <div className="flex items-center gap-2">
                <Tag color="indigo" className="m-0 text-xs font-semibold tabular-nums">
                  Tổng tỷ trọng gợi ý: {batchTotalWeight}%
                </Tag>
                <Button
                  size="small"
                  type="dashed"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() =>
                    setBatchRows((prev) => [...prev, makeEmptyRow(defaultDueForActivePeriod)])
                  }
                  className="rounded-lg font-semibold text-indigo-700 border-indigo-300"
                >
                  Thêm công việc KPI
                </Button>
              </div>
            </div>

            {batchRows.map((row, idx) => (
              <div
                key={row.key}
                className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-700">
                    Công việc mục tiêu #{idx + 1}
                  </span>
                  {batchRows.length > 1 && (
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() =>
                        setBatchRows((prev) => prev.filter((item) => item.key !== row.key))
                      }
                    >
                      Xóa dòng
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-6">
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Tên công việc / Mục tiêu KPI (*)
                    </div>
                    <Input
                      value={row.title}
                      maxLength={200}
                      placeholder="VD: Thiết lập bộ kiểm thử hồi quy tự động cho 10 API cốt lõi"
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchRows((prev) =>
                          prev.map((item) => (item.key === row.key ? { ...item, title: val } : item))
                        );
                      }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Tỷ trọng gợi ý (%)
                    </div>
                    <InputNumber
                      min={1}
                      max={100}
                      step={5}
                      value={row.suggestedWeight}
                      onChange={(val) =>
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.key === row.key
                              ? { ...item, suggestedWeight: typeof val === 'number' ? val : 0 }
                              : item
                          )
                        )
                      }
                      className="w-full tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Hạn hoàn thành (*)
                    </div>
                    <Input
                      type="date"
                      value={row.defaultDueDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, defaultDueDate: val } : item
                          )
                        );
                      }}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Chỉ tiêu / Kết quả đầu ra cần đạt (*)
                    </div>
                    <Input.TextArea
                      rows={2}
                      value={row.expectedOutput}
                      placeholder="VD: Độ phủ test >= 85%, giảm 50% lỗi phát sinh sau deploy..."
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, expectedOutput: val } : item
                          )
                        );
                      }}
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-600 mb-1">
                      Hướng dẫn triển khai (tùy chọn)
                    </div>
                    <Input.TextArea
                      rows={2}
                      value={row.description}
                      placeholder="Ghi chú phạm vi hoặc cách phối hợp thực hiện..."
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, description: val } : item
                          )
                        );
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* MODAL 2: Chỉnh sửa 1 mục tiêu trong Bảng KPI có sẵn */}
      <Modal
        title="Chỉnh sửa mục tiêu trong bảng KPI có sẵn"
        open={Boolean(editingItem)}
        onOk={handleSaveEdit}
        onCancel={() => setEditingItem(null)}
        confirmLoading={savingEdit}
        okText="Lưu thay đổi"
        cancelText="Hủy"
        width={620}
        destroyOnHidden
      >
        <div className="space-y-3 mt-3">
          <div>
            <div className="text-xs font-bold text-rose-800 mb-1">
              Vấn đề tồn đọng cần khắc phục (*)
            </div>
            <Input
              value={editDraft.issueContext}
              maxLength={255}
              onChange={(e) => setEditDraft((prev) => ({ ...prev, issueContext: e.target.value }))}
            />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-700 mb-1">Tên công việc / mục tiêu KPI (*)</div>
            <Input
              value={editDraft.title}
              maxLength={200}
              onChange={(e) => setEditDraft((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-700 mb-1">Kết quả đầu ra cần đạt (*)</div>
            <Input.TextArea
              rows={2}
              value={editDraft.expectedOutput}
              onChange={(e) => setEditDraft((prev) => ({ ...prev, expectedOutput: e.target.value }))}
            />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1">Mô tả chi tiết (tùy chọn)</div>
            <Input.TextArea
              rows={2}
              value={editDraft.description}
              onChange={(e) => setEditDraft((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1">Tỷ trọng gợi ý (%)</div>
              <InputNumber
                min={1}
                max={100}
                step={5}
                value={editDraft.suggestedWeight}
                onChange={(val) =>
                  setEditDraft((prev) => ({
                    ...prev,
                    suggestedWeight: typeof val === 'number' ? val : 0,
                  }))
                }
                className="w-full tabular-nums"
              />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1">Hạn dự kiến (*)</div>
              <Input
                type="date"
                value={editDraft.defaultDueDate}
                onChange={(e) => setEditDraft((prev) => ({ ...prev, defaultDueDate: e.target.value }))}
                className="tabular-nums"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL 3: Giao thẳng KPI từ Bảng có sẵn cho nhân sự trực thuộc */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Send className="w-4 h-4 text-indigo-600" />
            Giao mục tiêu KPI trực tiếp cho nhân sự trực thuộc
          </div>
        }
        open={assignModalOpen}
        onOk={handleConfirmAssign}
        onCancel={() => setAssignModalOpen(false)}
        confirmLoading={assigning}
        okText={`Giao cho ${assignEmployeeIds.length} nhân sự`}
        cancelText="Hủy"
        width={680}
        destroyOnHidden
      >
        <div className="space-y-4 mt-3">
          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
            <div className="text-xs font-bold text-indigo-900">
              Mục tiêu KPI sẽ giao ({assignTargets.length} mục):
            </div>
            <ul className="list-disc pl-5 m-0 text-xs text-indigo-950 space-y-0.5">
              {assignTargets.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong> ({item.suggestedWeight}% —{' '}
                  <span className="text-rose-700">{item.issueContext}</span>)
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Input
                size="middle"
                allowClear
                prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
                placeholder="Tìm nhân sự theo mã hoặc họ tên..."
                value={assignSearchText}
                onChange={(e) => setAssignSearchText(e.target.value)}
                className="w-64 rounded-lg"
              />
              <Button
                size="small"
                onClick={() => {
                  const allIds = filteredAssignMembers.map((m) => m.employee.id);
                  const allSelected = allIds.every((id) => assignEmployeeIds.includes(id));
                  setAssignEmployeeIds(allSelected ? [] : allIds);
                }}
              >
                {filteredAssignMembers.length > 0 &&
                filteredAssignMembers.every((m) => assignEmployeeIds.includes(m.employee.id))
                  ? 'Bỏ chọn tất cả'
                  : 'Chọn tất cả nhân sự'}
              </Button>
            </div>

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {filteredAssignMembers.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Không có nhân sự trực thuộc nào phù hợp.
                </div>
              ) : (
                filteredAssignMembers.map((member) => {
                  const empId = member.employee.id;
                  const alreadyHasAll = assignTargets.every((t) =>
                    member.goals.some((g) => g.catalogItemId === t.id)
                  );
                  return (
                    <label
                      key={empId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={assignEmployeeIds.includes(empId)}
                          disabled={alreadyHasAll}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setAssignEmployeeIds((prev) =>
                              checked ? [...prev, empId] : prev.filter((id) => id !== empId)
                            );
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900">
                            <span className="text-blue-600 tabular-nums mr-1.5">
                              {member.employee.code}
                            </span>
                            {member.employee.fullName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {member.employee.position?.name || 'Nhân viên'} • Hiện có{' '}
                            <span className="tabular-nums font-semibold">
                              {member.summary.totalCount}
                            </span>{' '}
                            KPI ({member.summary.totalWeight}%)
                          </div>
                        </div>
                      </div>
                      {alreadyHasAll && (
                        <Tag color="green" className="m-0 text-[11px]">
                          Đã có KPI này
                        </Tag>
                      )}
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
