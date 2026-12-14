'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { App, Button, Input, Select, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { AuditChangeItem } from './types';

interface AuditPeriodOption {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  _count?: {
    evaluationForms: number;
    goals?: number;
  };
}

interface AuditLogRecord {
  id: number;
  formId?: number | null;
  periodId?: number | null;
  action: string;
  actorId: number;
  previousState?: string | null;
  newState: string;
  comment?: string | null;
  changes?: AuditChangeItem[] | null;
  createdAt: string;
  actor: {
    id: number;
    username: string;
    role?: { name: string } | null;
    employee?: {
      id: number;
      code: string;
      fullName: string;
    } | null;
  };
  period?: {
    id: number;
    name: string;
    status: string;
  } | null;
  form?: {
    id: number;
    status: string;
    finalScore: number | null;
    finalGrade: string | null;
    periodId: number;
    period: {
      id: number;
      name: string;
      status: string;
    };
    employee: {
      id: number;
      code: string;
      fullName: string;
      department?: { name: string } | null;
    };
  } | null;
}

interface AuditSummary {
  total: number;
  scoreEdits: number;
  gradeChanges: number;
  appealsAndConfirms: number;
  backupsAndLocks: number;
}

interface AuditLogAndBackupWorkspaceProps {
  periods: AuditPeriodOption[];
}

const ACTION_META: Record<string, { label: string; color: string }> = {
  SELF_SCORE_EDIT: { label: 'Lưu nháp tự chấm', color: 'blue' },
  SELF_SUBMIT: { label: 'Nộp phiếu tự chấm', color: 'geekblue' },
  MANAGER_SCORE_EDIT: { label: 'Lưu nháp QL chấm', color: 'cyan' },
  MANAGER_EVALUATE: { label: 'QL chấm & Chuyển HĐ', color: 'cyan' },
  COUNCIL_SCORE_EDIT: { label: 'Lưu nháp HĐ chấm', color: 'purple' },
  COUNCIL_EVALUATE_HEAD: { label: 'Chấm trưởng bộ phận', color: 'purple' },
  COUNCIL_CALIBRATE: { label: 'Cân chỉnh phổ điểm', color: 'orange' },
  COUNCIL_APPROVE: { label: 'HĐ duyệt phiếu', color: 'green' },
  REWARD_DECISION: { label: 'Duyệt đãi ngộ', color: 'gold' },
  EMPLOYEE_CONFIRM: { label: 'NV xác nhận kết quả', color: 'green' },
  APPEAL: { label: 'Gửi khiếu nại', color: 'volcano' },
  APPEAL_RESOLVE: { label: 'Giải quyết khiếu nại', color: 'magenta' },
  FEEDBACK_RESOLVED: { label: 'Đã giải quyết phúc khảo', color: 'magenta' },
  FINALIZE_PERIOD: { label: 'Chốt kết quả toàn kỳ', color: 'green' },
  PERIOD_LOCK: { label: 'Khóa sổ chỉ đọc', color: 'red' },
  PERIOD_BACKUP: { label: 'Sao lưu dữ liệu', color: 'blue' },
};

const ROLE_META: Record<string, { label: string; color: string }> = {
  HR: { label: 'Hội đồng nhân sự', color: 'purple' },
  MANAGER: { label: 'Trưởng bộ phận', color: 'blue' },
  EMPLOYEE: { label: 'Nhân viên', color: 'default' },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTimeSplit(iso: string) {
  const d = new Date(iso);
  return {
    time: d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    date: d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
  };
}

export default function AuditLogAndBackupWorkspace({
  periods,
}: AuditLogAndBackupWorkspaceProps) {
  const { message } = App.useApp();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [summary, setSummary] = useState<AuditSummary>({
    total: 0,
    scoreEdits: 0,
    gradeChanges: 0,
    appealsAndConfirms: 0,
    backupsAndLocks: 0,
  });
  const [loading, setLoading] = useState(false);
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [backingUpPeriodId, setBackingUpPeriodId] = useState<number | null>(null);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams();
    if (periodFilter && periodFilter !== 'ALL') {
      params.set('periodId', periodFilter);
    }
    if (categoryFilter && categoryFilter !== 'ALL') {
      params.set('category', categoryFilter);
    }
    if (searchText.trim()) {
      params.set('search', searchText.trim());
    }
    return params.toString();
  }, [periodFilter, categoryFilter, searchText]);

  const fetchAuditLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryParams();
      const res = await fetch(`/api/audit-logs${qs ? `?${qs}` : ''}`);
      const data = await res.json();
      if (!res.ok) {
        message.error(data.error || 'Không thể tải nhật ký kiểm toán hệ thống');
        return;
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch {
      message.error('Lỗi kết nối khi tải nhật ký kiểm toán');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, message]);

  useEffect(() => {
    let ignore = false;
    const qs = buildQueryParams();
    fetch(`/api/audit-logs${qs ? `?${qs}` : ''}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (ok) {
          setLogs(Array.isArray(data.logs) ? data.logs : []);
          if (data.summary) {
            setSummary(data.summary);
          }
        } else {
          message.error(data.error || 'Không thể tải nhật ký kiểm toán hệ thống');
        }
      })
      .catch(() => {
        if (!ignore) {
          message.error('Lỗi kết nối khi tải nhật ký kiểm toán');
        }
      });

    return () => {
      ignore = true;
    };
  }, [buildQueryParams, message]);

  const handleDownloadBackup = async (period: AuditPeriodOption) => {
    setBackingUpPeriodId(period.id);
    try {
      const res = await fetch(`/api/periods/${period.id}/backup`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        message.error(errData.error || 'Không thể tạo bản sao lưu dữ liệu');
        return;
      }
      const checksum = res.headers.get('X-Backup-Checksum-Sha256') || '';
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const fileName = match?.[1] || `PMS_Backup_Ky_${period.id}.json`;

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      message.success(
        checksum
          ? `Đã tải bản sao lưu "${fileName}" (SHA-256: ${checksum.slice(0, 12)}...)`
          : `Đã tải bản sao lưu "${fileName}"`
      );
      void fetchAuditLogs();
    } catch {
      message.error('Lỗi kết nối khi tải bản sao lưu dữ liệu');
    } finally {
      setBackingUpPeriodId(null);
    }
  };

  const auditColumns: ColumnsType<AuditLogRecord> = [
    {
      title: 'Thời điểm ghi nhận',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 145,
      align: 'center',
      render: (value: string) => {
        const dt = formatDateTimeSplit(value);
        return (
          <div className="tabular-nums text-xs leading-snug">
            <div className="font-semibold text-slate-800">{dt.time}</div>
            <div className="text-[11px] text-slate-500">{dt.date}</div>
          </div>
        );
      },
    },
    {
      title: 'Tài khoản thao tác',
      key: 'actor',
      width: 190,
      align: 'left',
      render: (_, record) => {
        const roleName = record.actor.role?.name || 'EMPLOYEE';
        const roleMeta = ROLE_META[roleName] || { label: roleName, color: 'default' };
        return (
          <div className="space-y-0.5 text-left">
            <div className="font-semibold text-slate-900 text-xs">
              {record.actor.employee?.fullName || record.actor.username}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
              <span>@{record.actor.username}</span>
              {record.actor.employee?.code && (
                <span className="tabular-nums text-slate-500">({record.actor.employee.code})</span>
              )}
              <Tag color={roleMeta.color} className="!m-0 !text-[10px]">
                {roleMeta.label}
              </Tag>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Hành động',
      key: 'action',
      width: 165,
      align: 'center',
      render: (_, record) => {
        const meta = ACTION_META[record.action] || { label: record.action, color: 'default' };
        return (
          <div className="flex flex-col items-center gap-1">
            <Tag color={meta.color} className="!m-0 !font-semibold !text-[11px]">
              {meta.label}
            </Tag>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {record.previousState ? `${record.previousState} → ${record.newState}` : record.newState}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Phạm vi / nhân sự',
      key: 'scope',
      width: 195,
      align: 'left',
      render: (_, record) => {
        const periodName = record.period?.name || record.form?.period?.name || '—';
        const emp = record.form?.employee;
        return (
          <div className="space-y-0.5 text-left text-xs">
            <div className="font-medium text-slate-800">{periodName}</div>
            {emp ? (
              <div className="text-[11px] text-slate-600">
                <span className="font-semibold text-slate-800">{emp.fullName}</span> (
                <span className="tabular-nums">{emp.code}</span>)
                {emp.department?.name ? ` • ${emp.department.name}` : ''}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500">Toàn bộ kỳ đánh giá</div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thay đổi chi tiết',
      key: 'changes',
      width: 245,
      align: 'left',
      render: (_, record) => {
        const changes = Array.isArray(record.changes) ? record.changes : [];
        if (changes.length === 0) {
          return <span className="text-xs text-slate-500">—</span>;
        }
        return (
          <div className="flex flex-wrap gap-1 text-left">
            {changes.map((c, idx) => (
              <Tag
                key={`${record.id}-chg-${idx}`}
                color="geekblue"
                className="!m-0 !text-[11px] !whitespace-normal !leading-snug !py-0.5 tabular-nums"
              >
                <span className="font-semibold">{c.label}:</span> {c.before} → {c.after}
              </Tag>
            ))}
          </div>
        );
      },
    },
    {
      title: 'Diễn giải & Ghi chú',
      dataIndex: 'comment',
      key: 'comment',
      width: 220,
      align: 'left',
      render: (value: string | null | undefined) => (
        <div className="text-xs text-slate-700 leading-relaxed text-justify [text-align-last:left]">
          {value || '—'}
        </div>
      ),
    },
  ];

  const backupColumns: ColumnsType<AuditPeriodOption> = [
    {
      title: 'Kỳ đánh giá',
      dataIndex: 'name',
      key: 'name',
      align: 'left',
      render: (name: string, record) => (
        <div className="text-left">
          <div className="font-semibold text-slate-900 text-xs">{name}</div>
          <div className="text-[11px] text-slate-500 tabular-nums">Mã kỳ #{record.id}</div>
        </div>
      ),
    },
    {
      title: 'Thời gian hiệu lực',
      key: 'range',
      width: 195,
      align: 'center',
      render: (_, record) => (
        <span className="text-xs text-slate-700 tabular-nums">
          {formatDate(record.startDate)} – {formatDate(record.endDate)}
        </span>
      ),
    },
    {
      title: 'Số phiếu',
      key: 'formsCount',
      width: 105,
      align: 'center',
      render: (_, record) => (
        <span className="text-xs font-semibold text-slate-800 tabular-nums">
          {record._count?.evaluationForms ?? 0}
        </span>
      ),
    },
    {
      title: 'Chế độ dữ liệu',
      key: 'lockStatus',
      width: 220,
      align: 'center',
      render: (_, record) =>
        record.status === 'CLOSED' ? (
          <Tag
            color="success"
            icon={<Lock className="w-3 h-3 inline mr-1" />}
            className="!m-0 !font-semibold !inline-flex !items-center"
          >
            Đã khóa chỉ đọc (Read-only)
          </Tag>
        ) : (
          <Tag
            color="processing"
            icon={<Unlock className="w-3 h-3 inline mr-1" />}
            className="!m-0 !font-semibold !inline-flex !items-center"
          >
            Đang mở ({record.status})
          </Tag>
        ),
    },
    {
      title: 'Thao tác sao lưu',
      key: 'backupActions',
      width: 300,
      align: 'center',
      render: (_, record) => (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Tooltip title="Tải toàn bộ dữ liệu kỳ (.json) kèm chữ ký SHA-256 kiểm toàn vẹn">
            <Button
              size="small"
              type="primary"
              loading={backingUpPeriodId === record.id}
              onClick={() => void handleDownloadBackup(record)}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Tải sao lưu (.json)
            </Button>
          </Tooltip>
          <Button
            size="small"
            href={`/api/evaluations/export?periodId=${record.id}`}
            target="_blank"
            icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
          >
            Xuất Excel (.xlsx)
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="glass-card rounded-2xl p-4 2xl:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 m-0">
              <History className="w-5 h-5 text-blue-600" />
              Nhật ký kiểm toán &amp; Sao lưu dữ liệu
            </h2>
            <p className="text-xs text-slate-600 m-0">
              Theo dõi vết sửa điểm số, thay đổi xếp loại, thời điểm chốt kết quả và khóa chỉ đọc (Read-only) sau khi đóng kỳ đánh giá.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Chống sửa điểm ngoài luồng &amp; Khóa kỳ đã đóng</span>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-xs font-semibold text-slate-600">Tổng bản ghi kiểm toán</div>
            <div className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
              {summary.total}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
            <div className="text-xs font-semibold text-blue-700">Chỉnh sửa &amp; Chấm điểm</div>
            <div className="text-2xl font-black text-blue-900 tabular-nums mt-0.5">
              {summary.scoreEdits}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-center">
            <div className="text-xs font-semibold text-purple-700">Cân chỉnh &amp; Chốt xếp loại</div>
            <div className="text-2xl font-black text-purple-900 tabular-nums mt-0.5">
              {summary.gradeChanges}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
            <div className="text-xs font-semibold text-emerald-700">Sao lưu &amp; Khóa chỉ đọc</div>
            <div className="text-2xl font-black text-emerald-900 tabular-nums mt-0.5">
              {summary.backupsAndLocks}
            </div>
          </div>
        </div>

        {/* Single-row toolbar at 1440px and 1280px */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5">
          <Input
            allowClear
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            placeholder="Tìm tài khoản, mã NV, hành động, ghi chú..."
            className="w-full sm:w-64 lg:flex-1"
          />
          <Select
            value={periodFilter}
            onChange={setPeriodFilter}
            popupMatchSelectWidth={false}
            className="w-full sm:w-60"
            options={[
              { value: 'ALL', label: 'Tất cả kỳ đánh giá' },
              ...periods.map((p) => ({
                value: String(p.id),
                label: p.name,
              })),
            ]}
          />
          <Select
            value={categoryFilter}
            onChange={setCategoryFilter}
            className="w-full sm:w-52"
            options={[
              { value: 'ALL', label: 'Tất cả nhóm thao tác' },
              { value: 'SCORE_EDIT', label: 'Chỉnh sửa & Chấm điểm' },
              { value: 'GRADE_CHANGE', label: 'Xếp loại & Chốt sổ' },
              { value: 'APPEAL_CONFIRM', label: 'Xác nhận, phúc khảo & Đãi ngộ' },
              { value: 'BACKUP_LOCK', label: 'Sao lưu & Khóa chỉ đọc' },
            ]}
          />
          <Button
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => void fetchAuditLogs()}
          >
            Làm mới
          </Button>
        </div>

        <Table
          bordered
          rowKey="id"
          loading={loading}
          columns={auditColumns}
          dataSource={logs}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 1060 }}
          size="middle"
          className="[&_th]:!text-center"
        />
      </div>

      {/* Section 2: Period Lock & Backup Snapshots */}
      <div className="glass-card rounded-2xl p-4 2xl:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
              <DatabaseBackup className="w-5 h-5 text-emerald-600" />
              Sao lưu dữ liệu &amp; Trạng thái khóa chỉ đọc (Read-only)
            </h3>
            <p className="text-xs text-slate-600 m-0">
              Khi hội đồng nhân sự phê duyệt chốt kết quả và đóng kỳ, mọi dữ liệu mục tiêu KPI, điểm số, minh chứng, bình luận và cấu hình kỳ sẽ tự động khóa chỉ đọc không thể chỉnh sửa.
            </p>
          </div>
        </div>

        <Table
          bordered
          rowKey="id"
          columns={backupColumns}
          dataSource={periods}
          pagination={false}
          scroll={{ x: 860 }}
          size="middle"
          className="[&_th]:!text-center"
        />
      </div>
    </div>
  );
}
