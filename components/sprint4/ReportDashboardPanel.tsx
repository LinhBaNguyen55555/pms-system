'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Table, Button, Select, Tag, InputNumber, Alert, message, Empty } from 'antd';
import {
  BarChart3,
  Download,
  AlertTriangle,
  Award,
  TrendingUp,
  Users,
  CheckCircle2,
  RotateCcw,
  Filter,
} from 'lucide-react';
import type { AppraisalPeriod, EvaluationFormItem } from '../sprint3/types';
import { FORM_STATUS_META, REWARD_TYPE_LABELS } from '../sprint3/types';

interface DepartmentOption {
  id: number;
  name: string;
  code: string;
}

interface GradeDistItem {
  grade: 'A' | 'B' | 'C' | 'D';
  count: number;
  percentage: number;
}

interface DeptStatItem {
  departmentId: number;
  code: string;
  name: string;
  totalForms: number;
  gradedCount: number;
  completedCount: number;
  avgScore: number;
  A: number;
  B: number;
  C: number;
  D: number;
  rateA: number;
  exceedsQuotaA: boolean;
}

interface ReportSummaryData {
  period: AppraisalPeriod;
  overview: {
    totalForms: number;
    notStartedCount: number;
    draftCount: number;
    selfSubmittedCount: number;
    managerReviewedCount: number;
    completedCount: number;
    gradedCount: number;
    avgSelfScore: number;
    avgManagerScore: number;
    avgFinalScore: number;
  };
  gradeDistribution: GradeDistItem[];
  departmentStats: DeptStatItem[];
  quotaAlert: {
    quotaA: number;
    overallRateA: number;
    countA: number;
    gradedCount: number;
    isOverallExceeded: boolean;
    exceededDepartments: DeptStatItem[];
  };
  records: EvaluationFormItem[];
}

interface ReportDashboardPanelProps {
  periods: AppraisalPeriod[];
  departments: DepartmentOption[];
  userRole: string;
}

const GRADE_COLORS: Record<'A' | 'B' | 'C' | 'D', { bg: string; bar: string; hex: string; label: string }> = {
  A: { bg: 'bg-emerald-50 border-emerald-200 text-emerald-800', bar: 'bg-emerald-500', hex: '#10b981', label: 'Hạng A (Xuất sắc)' },
  B: { bg: 'bg-blue-50 border-blue-200 text-blue-800', bar: 'bg-blue-500', hex: '#3b82f6', label: 'Hạng B (Tốt)' },
  C: { bg: 'bg-amber-50 border-amber-200 text-amber-800', bar: 'bg-amber-500', hex: '#f59e0b', label: 'Hạng C (Hoàn thành)' },
  D: { bg: 'bg-rose-50 border-rose-200 text-rose-800', bar: 'bg-rose-500', hex: '#f43f5e', label: 'Hạng D (Chưa đạt)' },
};

export default function ReportDashboardPanel({
  periods,
  departments,
  userRole,
}: ReportDashboardPanelProps) {
  const defaultPeriodId = useMemo(() => {
    const open = periods.find((p) => p.status === 'OPEN' || p.status === 'REVIEWING');
    return open?.id || periods[0]?.id || null;
  }, [periods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(defaultPeriodId);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [quotaA, setQuotaA] = useState<number>(20);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportSummaryData | null>(null);

  useEffect(() => {
    if (!selectedPeriodId && defaultPeriodId) {
      setSelectedPeriodId(defaultPeriodId);
    }
  }, [defaultPeriodId, selectedPeriodId]);

  const fetchReport = useCallback(async () => {
    if (!selectedPeriodId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        periodId: String(selectedPeriodId),
        departmentId: selectedDeptId,
        grade: selectedGrade,
        status: selectedStatus,
        quotaA: String(quotaA),
      });
      const res = await fetch(`/api/reports/summary?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setReport(data);
      } else {
        message.error(data.error || 'Không tải được báo cáo thống kê');
      }
    } catch {
      message.error('Lỗi kết nối khi tải báo cáo');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId, selectedDeptId, selectedGrade, selectedStatus, quotaA]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = () => {
    if (!selectedPeriodId) return;
    const qs = new URLSearchParams({
      periodId: String(selectedPeriodId),
      departmentId: selectedDeptId,
      grade: selectedGrade,
      status: selectedStatus,
      quotaA: String(quotaA),
    });
    window.open(`/api/reports/export?${qs.toString()}`, '_blank');
  };

  // Tính SVG Donut segments
  const donutSegments = useMemo(() => {
    if (!report || report.overview.gradedCount === 0) return [];
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return report.gradeDistribution.map((item) => {
      const fraction = item.count / report.overview.gradedCount;
      const dashArray = `${fraction * circumference} ${circumference}`;
      const seg = {
        ...item,
        dashArray,
        dashOffset: -offset,
        color: GRADE_COLORS[item.grade].hex,
      };
      offset += fraction * circumference;
      return seg;
    });
  }, [report]);

  return (
    <div className="space-y-6">
      {/* Bộ lọc & Nút xuất Excel */}
      <div className="glass-card p-5 rounded-2xl border border-slate-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              Dashboard Thống kê Kết quả & Xuất Báo cáo (Sprint 4)
            </h3>
            <p className="text-xs text-slate-500">
              Tổng hợp điểm đánh giá, biểu đồ phân bổ xếp loại A/B/C/D, cảnh báo vượt hạn mức loại A và xuất file Excel báo cáo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              icon={<RotateCcw className="w-4 h-4" />}
              onClick={fetchReport}
              loading={loading}
              className="rounded-xl"
            >
              Làm mới
            </Button>
            <Button
              type="primary"
              icon={<Download className="w-4 h-4" />}
              onClick={handleExportExcel}
              disabled={!selectedPeriodId}
              className="rounded-xl bg-emerald-600 font-semibold shadow-sm"
            >
              Xuất báo cáo Excel (.xlsx)
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Kỳ đánh giá
            </div>
            <Select
              value={selectedPeriodId ?? undefined}
              onChange={setSelectedPeriodId}
              className="w-full"
              options={periods.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.status})`,
              }))}
            />
          </div>

          {userRole === 'HR' && (
            <div>
              <div className="text-[11px] font-bold text-slate-500 mb-1">Phòng ban</div>
              <Select
                value={selectedDeptId}
                onChange={setSelectedDeptId}
                className="w-full"
                options={[
                  { value: 'all', label: 'Tất cả 14 phòng ban' },
                  ...departments.map((d) => ({
                    value: String(d.id),
                    label: `${d.code} - ${d.name}`,
                  })),
                ]}
              />
            </div>
          )}

          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1">Mức xếp loại</div>
            <Select
              value={selectedGrade}
              onChange={setSelectedGrade}
              className="w-full"
              options={[
                { value: 'ALL', label: 'Tất cả xếp loại (A/B/C/D)' },
                { value: 'A', label: 'Hạng A (Xuất sắc)' },
                { value: 'B', label: 'Hạng B (Tốt)' },
                { value: 'C', label: 'Hạng C (Hoàn thành)' },
                { value: 'D', label: 'Hạng D (Chưa đạt)' },
              ]}
            />
          </div>

          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1">Trạng thái phiếu</div>
            <Select
              value={selectedStatus}
              onChange={setSelectedStatus}
              className="w-full"
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'COMPLETED', label: 'Đã chốt chính thức' },
                { value: 'MANAGER_REVIEWED', label: 'Chờ Hội đồng chốt' },
                { value: 'SELF_SUBMITTED', label: 'Chờ Quản lý chấm' },
                { value: 'NOT_STARTED', label: 'Chưa tự đánh giá' },
              ]}
            />
          </div>

          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1">
              Hạn mức tối đa Loại A (%)
            </div>
            <InputNumber
              min={5}
              max={100}
              value={quotaA}
              onChange={(v) => setQuotaA(Number(v) || 20)}
              suffix="%"
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Cảnh báo vượt hạn mức loại A */}
      {report &&
        (report.quotaAlert.isOverallExceeded ||
          report.quotaAlert.exceededDepartments.length > 0) && (
          <Alert
            type="warning"
            showIcon
            icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
            title={
              <span className="font-bold text-amber-900">
                Cảnh báo vượt hạn mức xếp loại A (Ngưỡng quy định: ≤ {report.quotaAlert.quotaA}%)
              </span>
            }
            description={
              <div className="text-xs text-amber-800 space-y-1 mt-1">
                {report.quotaAlert.isOverallExceeded && (
                  <div>
                    • <strong>Toàn phạm vi đang lọc:</strong> Có{' '}
                    <strong>
                      {report.quotaAlert.countA}/{report.quotaAlert.gradedCount}
                    </strong>{' '}
                    nhân sự đạt hạng A (chiếm{' '}
                    <strong className="text-rose-700">{report.quotaAlert.overallRateA}%</strong>, vượt
                    ngưỡng {report.quotaAlert.quotaA}%). Hội đồng nên rà soát lại trước khi chốt công bố!
                  </div>
                )}
                {report.quotaAlert.exceededDepartments.length > 0 && (
                  <div>
                    • <strong>Các phòng ban vượt hạn mức loại A:</strong>{' '}
                    {report.quotaAlert.exceededDepartments
                      .map((d) => `${d.code} (${d.A}/${d.gradedCount} = ${d.rateA}%)`)
                      .join(', ')}
                  </div>
                )}
              </div>
            }
          />
        )}

      {report && (
        <>
          {/* 4 Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-5 rounded-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-400 uppercase">Tiến độ hoàn thành</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {report.overview.gradedCount}
                    <span className="text-sm font-medium text-slate-400">
                      {' '}
                      / {report.overview.totalForms} phiếu
                    </span>
                  </div>
                  <div className="text-xs text-emerald-600 font-semibold mt-1">
                    Đã chốt chính thức: {report.overview.completedCount}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-400 uppercase">Điểm TB Tự chấm</div>
                  <div className="text-2xl font-black text-indigo-700 mt-1">
                    {report.overview.avgSelfScore.toFixed(2)}
                    <span className="text-xs font-normal text-slate-400 ml-1">/ 100</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Trên các phiếu đã chấm</div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-400 uppercase">Điểm TB Chính thức</div>
                  <div className="text-2xl font-black text-purple-700 mt-1">
                    {report.overview.avgFinalScore.toFixed(2)}
                    <span className="text-xs font-normal text-slate-400 ml-1">/ 100</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Điểm TB Quản lý: {report.overview.avgManagerScore.toFixed(2)}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-400 uppercase">Tỷ lệ Xếp loại A</div>
                  <div
                    className={`text-2xl font-black mt-1 ${
                      report.quotaAlert.isOverallExceeded ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {report.quotaAlert.overallRateA}%
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {report.quotaAlert.countA} hạng A (Giới hạn: ≤ {report.quotaAlert.quotaA}%)
                  </div>
                </div>
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                    report.quotaAlert.isOverallExceeded
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-emerald-50 text-emerald-600'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>

          {/* Charts: Phân bố A/B/C/D (Donut + Bar) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Bar Breakdown */}
            <div className="lg:col-span-7 glass-card p-6 rounded-2xl space-y-4">
              <div className="font-bold text-slate-900 text-sm">
                Biểu đồ phân bố xếp loại A / B / C / D (Số lượng & Tỷ lệ %)
              </div>
              {report.overview.gradedCount === 0 ? (
                <Empty description="Chưa có phiếu nào được chấm điểm/xếp loại trong phạm vi lọc này" />
              ) : (
                <div className="space-y-4 pt-2">
                  {report.gradeDistribution.map((item) => {
                    const meta = GRADE_COLORS[item.grade];
                    return (
                      <div key={item.grade} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800">{meta.label}</span>
                          <span className="font-mono font-bold text-slate-700">
                            {item.count} nhân sự ({item.percentage}%)
                          </span>
                        </div>
                        <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${meta.bar} rounded-full transition-all duration-500`}
                            style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.percentage)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SVG Donut Chart */}
            <div className="lg:col-span-5 glass-card p-6 rounded-2xl flex flex-col items-center justify-center space-y-4">
              <div className="font-bold text-slate-900 text-sm self-start">
                Tỷ trọng xếp loại hiệu suất
              </div>
              {report.overview.gradedCount === 0 ? (
                <Empty description="Chưa có dữ liệu xếp loại" />
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-6">
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                      <circle
                        cx="70"
                        cy="70"
                        r="54"
                        fill="transparent"
                        stroke="#f1f5f9"
                        strokeWidth="20"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.grade}
                          cx="70"
                          cy="70"
                          r="54"
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="20"
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute text-center">
                      <div className="text-xl font-black text-slate-900">
                        {report.overview.gradedCount}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-400 uppercase">
                        Đã xếp loại
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    {report.gradeDistribution.map((item) => (
                      <div key={item.grade} className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm inline-block"
                          style={{ backgroundColor: GRADE_COLORS[item.grade].hex }}
                        />
                        <span className="font-bold text-slate-800 w-14">Hạng {item.grade}</span>
                        <span className="font-mono text-slate-600">
                          {item.count} ({item.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bảng thống kê theo phòng ban */}
          <div className="glass-card p-6 rounded-2xl space-y-3">
            <div className="font-bold text-slate-900 text-sm">
              Thống kê chi tiết theo Phòng ban & Kiểm soát hạn mức loại A
            </div>
            <Table
              size="small"
              loading={loading}
              pagination={{ pageSize: 10 }}
              dataSource={report.departmentStats.map((d) => ({ ...d, key: d.departmentId }))}
              columns={[
                {
                  title: 'Phòng ban',
                  key: 'dept',
                  render: (_: unknown, d: DeptStatItem) => (
                    <div>
                      <span className="font-mono text-xs font-bold text-indigo-600 mr-1.5">
                        {d.code}
                      </span>
                      <span className="font-semibold text-slate-800 text-xs">{d.name}</span>
                    </div>
                  ),
                },
                { title: 'Tổng NV', dataIndex: 'totalForms', align: 'center' as const, width: 80 },
                { title: 'Đã xếp loại', dataIndex: 'gradedCount', align: 'center' as const, width: 95 },
                {
                  title: 'Điểm TB',
                  dataIndex: 'avgScore',
                  align: 'center' as const,
                  width: 85,
                  render: (s: number) => <span className="font-mono font-bold">{s.toFixed(1)}</span>,
                },
                { title: 'A', dataIndex: 'A', align: 'center' as const, width: 55 },
                { title: 'B', dataIndex: 'B', align: 'center' as const, width: 55 },
                { title: 'C', dataIndex: 'C', align: 'center' as const, width: 55 },
                { title: 'D', dataIndex: 'D', align: 'center' as const, width: 55 },
                {
                  title: 'Tỷ lệ A (%)',
                  dataIndex: 'rateA',
                  align: 'center' as const,
                  width: 95,
                  render: (r: number, d: DeptStatItem) => (
                    <span
                      className={`font-mono font-bold ${
                        d.exceedsQuotaA ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {r}%
                    </span>
                  ),
                },
                {
                  title: 'Cảnh báo hạn mức',
                  key: 'alert',
                  align: 'center' as const,
                  width: 145,
                  render: (_: unknown, d: DeptStatItem) =>
                    d.gradedCount === 0 ? (
                      <span className="text-xs text-slate-400">—</span>
                    ) : d.exceedsQuotaA ? (
                      <Tag color="error">Vượt ngưỡng {quotaA}%</Tag>
                    ) : (
                      <Tag color="success">Đạt chuẩn</Tag>
                    ),
                },
              ]}
            />
          </div>

          {/* Danh sách kết quả chi tiết khớp bộ lọc */}
          <div className="glass-card p-6 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-slate-900 text-sm">
                Danh sách kết quả đánh giá chi tiết ({report.records.length} nhân sự)
              </div>
            </div>
            <Table
              size="small"
              loading={loading}
              pagination={{ pageSize: 10 }}
              dataSource={report.records.map((r) => ({ ...r, key: r.id }))}
              columns={[
                {
                  title: 'Nhân viên',
                  key: 'emp',
                  render: (_: unknown, f: EvaluationFormItem) => (
                    <div>
                      <span className="font-mono text-xs font-bold text-blue-600 mr-1.5">
                        {f.employee.code}
                      </span>
                      <span className="font-semibold text-slate-900 text-xs">
                        {f.employee.fullName}
                      </span>
                      <div className="text-[11px] text-slate-400">
                        {f.employee.department?.code} • {f.employee.position?.name}
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Tự chấm',
                  dataIndex: 'selfTotalScore',
                  align: 'center' as const,
                  width: 85,
                  render: (v: number | null) =>
                    v !== null && v !== undefined ? (
                      <span className="font-mono text-xs">{v.toFixed(1)}</span>
                    ) : (
                      '—'
                    ),
                },
                {
                  title: 'QL/HĐ chấm',
                  dataIndex: 'managerTotalScore',
                  align: 'center' as const,
                  width: 95,
                  render: (v: number | null) =>
                    v !== null && v !== undefined ? (
                      <span className="font-mono text-xs">{v.toFixed(1)}</span>
                    ) : (
                      '—'
                    ),
                },
                {
                  title: 'Điểm chốt',
                  dataIndex: 'finalScore',
                  align: 'center' as const,
                  width: 90,
                  render: (v: number | null) =>
                    v !== null && v !== undefined ? (
                      <span className="font-mono font-bold text-indigo-700 text-xs">
                        {v.toFixed(1)}
                      </span>
                    ) : (
                      '—'
                    ),
                },
                {
                  title: 'Xếp loại',
                  dataIndex: 'finalGrade',
                  align: 'center' as const,
                  width: 85,
                  render: (g: string | null) =>
                    g ? (
                      <Tag
                        color={
                          g === 'A' ? 'success' : g === 'B' ? 'blue' : g === 'C' ? 'warning' : 'error'
                        }
                      >
                        Hạng {g}
                      </Tag>
                    ) : (
                      '—'
                    ),
                },
                {
                  title: 'Đề xuất đãi ngộ',
                  key: 'reward',
                  render: (_: unknown, f: EvaluationFormItem) =>
                    f.rewardProposals && f.rewardProposals.length > 0 ? (
                      <Tag color="magenta">
                        {REWARD_TYPE_LABELS[f.rewardProposals[0].type] || f.rewardProposals[0].type}{' '}
                        ({f.rewardProposals[0].status})
                      </Tag>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    ),
                },
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  width: 170,
                  render: (st: string) => {
                    const meta = FORM_STATUS_META[st] || { label: st, color: 'default' };
                    return <Tag color={meta.color}>{meta.label}</Tag>;
                  },
                },
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}
