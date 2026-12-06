'use client';

import React, { useState } from 'react';
import { Alert, Button, InputNumber, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  PieChart as PieChartIcon,
  Save,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type {
  CouncilAnalyticsData,
  CouncilDepartmentAnalytics,
} from './types';

interface CouncilAnalyticsDashboardProps {
  analytics: CouncilAnalyticsData;
  periodStatus?: string;
  savingQuota: boolean;
  onSaveQuota: (quota: number) => Promise<void>;
  onJumpToCalibrateDept: (deptId: number, gradeFilter?: string) => void;
}

const GRADE_COLORS: Record<'A' | 'B' | 'C' | 'D' | 'UNGRADED', { hex: string; twBg: string; label: string }> = {
  A: { hex: '#10b981', twBg: 'bg-emerald-500', label: 'Hạng A' },
  B: { hex: '#3b82f6', twBg: 'bg-blue-500', label: 'Hạng B' },
  C: { hex: '#f59e0b', twBg: 'bg-amber-500', label: 'Hạng C' },
  D: { hex: '#ef4444', twBg: 'bg-rose-500', label: 'Hạng D' },
  UNGRADED: { hex: '#cbd5e1', twBg: 'bg-slate-300', label: 'Chưa xếp loại' },
};

export default function CouncilAnalyticsDashboard({
  analytics,
  periodStatus,
  savingQuota,
  onSaveQuota,
  onJumpToCalibrateDept,
}: CouncilAnalyticsDashboardProps) {
  const [quotaDraft, setQuotaDraft] = useState<number | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hoveredBucket, setHoveredBucket] = useState<string | null>(null);

  const quotaInput = quotaDraft ?? analytics.gradeAQuota;
  const isClosed = periodStatus === 'CLOSED';

  // Build SVG Donut arcs using stroke-dasharray around circumference C = 2 * PI * R
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const totalDonutForms = Math.max(1, analytics.totalForms);

  const donutSegments = analytics.gradeDistribution.reduce<
    Array<
      CouncilAnalyticsData['gradeDistribution'][number] & {
        color: string;
        length: number;
        offset: number;
      }
    >
  >((acc, item) => {
    const length = (item.count / totalDonutForms) * donutCircumference;
    const prev = acc[acc.length - 1];
    const offset = prev ? prev.offset + prev.length : 0;
    return [
      ...acc,
      {
        ...item,
        color: GRADE_COLORS[item.grade].hex,
        length,
        offset,
      },
    ];
  }, []);

  const maxBucketValue = Math.max(
    1,
    ...analytics.scoreBuckets.map((b) => Math.max(b.count, b.bellTarget))
  );

  // Bell-curve polyline SVG coordinates (viewBox 0 0 540 200)
  const chartWidth = 540;
  const chartHeight = 195;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 34;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;
  const barStep = plotW / Math.max(1, analytics.scoreBuckets.length);

  const bellPoints = analytics.scoreBuckets
    .map((b, idx) => {
      const x = padLeft + idx * barStep + barStep / 2;
      const y = padTop + plotH - (b.bellTarget / maxBucketValue) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const deptColumns: ColumnsType<CouncilDepartmentAnalytics> = [
    {
      title: 'Mã PB',
      dataIndex: 'departmentCode',
      key: 'code',
      width: 82,
      align: 'center',
      render: (code: string) => (
        <span className="tabular-nums font-bold text-xs text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
          {code}
        </span>
      ),
    },
    {
      title: 'Phòng ban & Phân bố xếp loại',
      key: 'dept',
      width: 240,
      render: (_: unknown, row: CouncilDepartmentAnalytics) => {
        const total = Math.max(1, row.totalForms);
        const pctA = (row.gradeCounts.A / total) * 100;
        const pctB = (row.gradeCounts.B / total) * 100;
        const pctC = (row.gradeCounts.C / total) * 100;
        const pctD = (row.gradeCounts.D / total) * 100;
        return (
          <div className="space-y-1.5 text-left">
            <div className="font-bold text-xs text-slate-900">{row.departmentName}</div>
            <div className="relative h-3 w-full rounded-full bg-slate-200 overflow-hidden flex">
              {pctA > 0 && (
                <div
                  style={{ width: `${pctA}%` }}
                  className="bg-emerald-500 h-full"
                  title={`Hạng A: ${row.gradeCounts.A}`}
                />
              )}
              {pctB > 0 && (
                <div
                  style={{ width: `${pctB}%` }}
                  className="bg-blue-500 h-full"
                  title={`Hạng B: ${row.gradeCounts.B}`}
                />
              )}
              {pctC > 0 && (
                <div
                  style={{ width: `${pctC}%` }}
                  className="bg-amber-500 h-full"
                  title={`Hạng C: ${row.gradeCounts.C}`}
                />
              )}
              {pctD > 0 && (
                <div
                  style={{ width: `${pctD}%` }}
                  className="bg-rose-500 h-full"
                  title={`Hạng D: ${row.gradeCounts.D}`}
                />
              )}
              {/* Quota threshold marker */}
              <div
                style={{ left: `${Math.min(100, analytics.gradeAQuota)}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-rose-700 z-10"
                title={`Ngưỡng hạn mức loại A: ${analytics.gradeAQuota}%`}
              />
            </div>
          </div>
        );
      },
    },
    {
      title: 'Đã chấm',
      key: 'scored',
      width: 78,
      align: 'center',
      render: (_: unknown, r) => (
        <span className="tabular-nums text-xs font-semibold text-slate-700">
          {r.scoredForms}/{r.totalForms}
        </span>
      ),
    },
    {
      title: 'Điểm TB',
      dataIndex: 'avgScore',
      key: 'avgScore',
      width: 76,
      align: 'center',
      render: (val: number | null) => (
        <span className="tabular-nums font-bold text-indigo-700 text-xs">
          {val !== null ? val : '—'}
        </span>
      ),
    },
    {
      title: 'Hạng A',
      key: 'gradeA',
      width: 98,
      align: 'center',
      render: (_: unknown, r) => (
        <span
          className={`tabular-nums font-bold text-xs ${
            r.isOverQuotaA ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          {r.gradeCounts.A} ({r.gradeARate}%)
        </span>
      ),
    },
    {
      title: 'Hạng B',
      key: 'gradeB',
      width: 64,
      align: 'center',
      render: (_: unknown, r) => (
        <span className="tabular-nums font-semibold text-blue-700 text-xs">{r.gradeCounts.B}</span>
      ),
    },
    {
      title: 'Hạng C',
      key: 'gradeC',
      width: 64,
      align: 'center',
      render: (_: unknown, r) => (
        <span className="tabular-nums font-semibold text-amber-700 text-xs">{r.gradeCounts.C}</span>
      ),
    },
    {
      title: 'Hạng D',
      key: 'gradeD',
      width: 64,
      align: 'center',
      render: (_: unknown, r) => (
        <span className="tabular-nums font-semibold text-rose-700 text-xs">{r.gradeCounts.D}</span>
      ),
    },
    {
      title: 'Hạn mức A',
      key: 'quotaStatus',
      width: 146,
      align: 'center',
      render: (_: unknown, r) =>
        r.isOverQuotaA ? (
          <Tag color="red" className="m-0 font-bold tabular-nums">
            Vượt +{r.excessA} suất ({r.gradeARate}%)
          </Tag>
        ) : (
          <Tag color="green" className="m-0 font-semibold">
            Đạt chuẩn (&le; {analytics.gradeAQuota}%)
          </Tag>
        ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 108,
      align: 'center',
      render: (_: unknown, r) => (
        <Button
          size="small"
          type={r.isOverQuotaA ? 'primary' : 'default'}
          danger={r.isOverQuotaA}
          icon={<SlidersHorizontal className="w-3 h-3" />}
          onClick={() => onJumpToCalibrateDept(r.departmentId, r.isOverQuotaA ? 'A' : 'ALL')}
          className="rounded-lg text-xs font-semibold"
        >
          Cân chỉnh
        </Button>
      ),
    },
  ];

  const activeDonutHover = hoveredSlice
    ? analytics.gradeDistribution.find((g) => g.grade === hoveredSlice)
    : null;

  return (
    <div className="space-y-5">
      {/* Bell-curve Grade-A Quota Config & Over-Quota Alert Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
              Kiểm soát hạn mức loại A tối đa (Bell-curve)
            </div>
            <div className="text-[11.5px] text-slate-600 mt-0.5">
              Cảnh báo tự động khi tỷ lệ nhân sự hạng A của phòng ban vượt mức trần quy định.
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <InputNumber
              size="middle"
              min={1}
              max={100}
              step={1}
              disabled={isClosed}
              value={quotaInput}
              onChange={(val) => setQuotaDraft(typeof val === 'number' ? val : 20)}
              suffix="%"
              className="w-24 tabular-nums font-bold"
            />
            <Button
              size="middle"
              type="primary"
              icon={<Save className="w-3.5 h-3.5" />}
              disabled={isClosed}
              loading={savingQuota}
              onClick={async () => {
                await onSaveQuota(quotaInput);
                setQuotaDraft(null);
              }}
              className="rounded-lg bg-indigo-600 font-semibold"
            >
              Lưu mức
            </Button>
          </div>
        </div>

        <div className="lg:col-span-7 flex items-stretch">
          {analytics.overQuotaDepartments.length > 0 ? (
            <Alert
              type="error"
              showIcon
              icon={<AlertTriangle className="w-5 h-5" />}
              className="w-full rounded-2xl border-rose-200"
              title={
                <span className="font-bold text-rose-900 text-xs">
                  Cảnh báo lạm phát điểm số: {analytics.overQuotaDepartments.length} phòng ban vượt hạn mức loại A (&gt; {analytics.gradeAQuota}%)
                </span>
              }
              description={
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {analytics.overQuotaDepartments.map((d) => (
                    <Tooltip
                      key={d.departmentId}
                      title="Bấm để lọc danh sách nhân sự hạng A phòng này và cân chỉnh lại"
                    >
                      <Button
                        size="small"
                        danger
                        onClick={() => onJumpToCalibrateDept(d.departmentId, 'A')}
                        className="rounded-lg text-[11px] font-bold tabular-nums"
                      >
                        {d.departmentCode}: {d.gradeCounts.A}/{d.totalForms} ({d.gradeARate}%) • Vượt +{d.excessA}
                      </Button>
                    </Tooltip>
                  ))}
                </div>
              }
            />
          ) : (
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 className="w-5 h-5" />}
              className="w-full rounded-2xl border-emerald-200"
              title={
                <span className="font-bold text-emerald-900 text-xs">
                  Phân bố hạng A toàn công ty đang kiểm soát tốt (hạn mức tối đa: {analytics.gradeAQuota}%)
                </span>
              }
              description={
                <span className="text-xs text-emerald-800">
                  Chưa có phòng ban nào vượt trần tỷ lệ nhân sự đạt loại A. Toàn công ty hiện có{' '}
                  <strong className="tabular-nums">{analytics.companyGradeARate}%</strong> đạt hạng A.
                </span>
              }
            />
          )}
        </div>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs text-center">
          <div className="text-xs font-semibold text-slate-600">Phiếu đã có kết quả</div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
            {analytics.scoredForms}{' '}
            <span className="text-xs font-semibold text-slate-500">/ {analytics.totalForms}</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 shadow-2xs text-center">
          <div className="text-xs font-semibold text-indigo-800">Điểm trung bình công ty</div>
          <div className="text-2xl font-black text-indigo-700 tabular-nums mt-1">
            {analytics.companyAvgScore !== null ? `${analytics.companyAvgScore}` : '—'}
            {analytics.companyAvgScore !== null && (
              <span className="text-xs font-semibold text-indigo-500"> / 100</span>
            )}
          </div>
        </div>
        <div
          className={`p-4 rounded-2xl border shadow-2xs text-center ${
            analytics.isCompanyOverQuotaA
              ? 'bg-rose-50/70 border-rose-200'
              : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <div
            className={`text-xs font-semibold ${
              analytics.isCompanyOverQuotaA ? 'text-rose-800' : 'text-emerald-800'
            }`}
          >
            Tỷ lệ loại A toàn công ty
          </div>
          <div
            className={`text-2xl font-black tabular-nums mt-1 ${
              analytics.isCompanyOverQuotaA ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {analytics.companyGradeARate}%{' '}
            <span className="text-xs font-semibold opacity-80">
              (Trần {analytics.gradeAQuota}%)
            </span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 shadow-2xs text-center">
          <div className="text-xs font-semibold text-amber-800">Phòng vượt hạn mức A</div>
          <div
            className={`text-2xl font-black tabular-nums mt-1 ${
              analytics.overQuotaDepartments.length > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {analytics.overQuotaDepartments.length}{' '}
            <span className="text-xs font-semibold text-slate-600">
              / {analytics.departmentStats.length} phòng
            </span>
          </div>
        </div>
      </div>

      {/* Charts Row: Donut Grade Distribution + Score Histogram Bell-curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pie / Donut Chart */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-indigo-600" />
              Cơ cấu tỷ lệ xếp loại toàn công ty
            </div>
            <Tag color="blue" className="m-0 font-semibold tabular-nums">
              {analytics.totalForms} nhân sự
            </Tag>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 180 180" className="w-44 h-44 -rotate-90">
                <circle
                  cx="90"
                  cy="90"
                  r={donutRadius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="24"
                />
                {donutSegments.map(
                  (seg) =>
                    seg.length > 0 && (
                      <circle
                        key={seg.grade}
                        cx="90"
                        cy="90"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={hoveredSlice === seg.grade ? 28 : 24}
                        strokeDasharray={`${seg.length} ${donutCircumference - seg.length}`}
                        strokeDashoffset={-seg.offset}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredSlice(seg.grade)}
                        onMouseLeave={() => setHoveredSlice(null)}
                      />
                    )
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                {activeDonutHover ? (
                  <>
                    <div className="text-[11px] font-semibold text-slate-600">
                      {activeDonutHover.label}
                    </div>
                    <div className="text-lg font-black text-slate-900 tabular-nums">
                      {activeDonutHover.percentage}%
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {activeDonutHover.count} phiếu
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[11px] font-semibold text-slate-500">Đã xếp loại</div>
                    <div className="text-xl font-black text-slate-900 tabular-nums">
                      {analytics.scoredForms}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      / {analytics.totalForms} phiếu
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 w-full space-y-2">
              {analytics.gradeDistribution.map((item) => (
                <div
                  key={item.grade}
                  onMouseEnter={() => setHoveredSlice(item.grade)}
                  onMouseLeave={() => setHoveredSlice(null)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    hoveredSlice === item.grade ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${GRADE_COLORS[item.grade].twBg}`} />
                    <span className="font-semibold text-slate-800">{item.label}</span>
                  </div>
                  <div className="tabular-nums font-bold text-slate-900">
                    {item.count}{' '}
                    <span className="text-slate-500 font-medium">({item.percentage}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column Chart + Bell-curve Overlay */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              Phổ điểm toàn công ty & Đường chuẩn Bell-curve
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-indigo-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" />
                Thực tế
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700">
                <span className="w-4 border-t-2 border-dashed border-rose-500 inline-block" />
                Đường chuẩn Bell-curve
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full min-w-[440px] h-48">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH - ratio * plotH;
                const tickVal = Math.round(ratio * maxBucketValue);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px]"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {/* Histogram Bars */}
              {analytics.scoreBuckets.map((bucket, idx) => {
                const barWidth = Math.min(46, barStep * 0.56);
                const x = padLeft + idx * barStep + (barStep - barWidth) / 2;
                const h = (bucket.count / maxBucketValue) * plotH;
                const y = padTop + plotH - h;
                const isHighBracket = bucket.key === '90_100';
                const active = hoveredBucket === bucket.key;

                return (
                  <g
                    key={bucket.key}
                    onMouseEnter={() => setHoveredBucket(bucket.key)}
                    onMouseLeave={() => setHoveredBucket(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={Math.max(2, h)}
                      rx={6}
                      fill={
                        isHighBracket
                          ? active
                            ? '#059669'
                            : '#10b981'
                          : active
                          ? '#4338ca'
                          : '#6366f1'
                      }
                    />
                    <text
                      x={x + barWidth / 2}
                      y={Math.max(12, y - 5)}
                      textAnchor="middle"
                      className="fill-slate-800 text-[10.5px] font-bold"
                    >
                      {bucket.count}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      className="fill-slate-600 text-[10.5px] font-semibold"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}

              {/* Bell-curve reference line */}
              {analytics.scoredForms > 0 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.2"
                    strokeDasharray="5 4"
                    points={bellPoints}
                  />
                  {analytics.scoreBuckets.map((b, idx) => {
                    const cx = padLeft + idx * barStep + barStep / 2;
                    const cy = padTop + plotH - (b.bellTarget / maxBucketValue) * plotH;
                    return (
                      <circle
                        key={`pt-${b.key}`}
                        cx={cx}
                        cy={cy}
                        r={3.5}
                        fill="#ffffff"
                        stroke="#f43f5e"
                        strokeWidth={2}
                      />
                    );
                  })}
                </>
              )}
            </svg>
          </div>

          <div className="text-[11.5px] text-slate-600 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            {analytics.scoredForms === 0 ? (
              <span>Chưa có phiếu nào có điểm đánh giá để vẽ phổ điểm thực tế.</span>
            ) : (
              <span>
                Đường nét đứt thể hiện phân phối chuẩn Bell-curve khuyến nghị trên{' '}
                <strong className="tabular-nums">{analytics.scoredForms}</strong> phiếu đã chấm.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Per-Department Grade Distribution Table + Visual Stacked Bars */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-slate-900">
              Phân bố tỷ lệ xếp loại & Kiểm soát hạn mức loại A giữa các phòng ban
            </div>
            <div className="text-xs text-slate-600">
              Vạch dọc đỏ trên thanh biểu đồ thể hiện ngưỡng trần hạn mức loại A ({analytics.gradeAQuota}%). Bấm &ldquo;Cân chỉnh&rdquo; để rà soát thứ hạng trực tiếp phòng ban đó.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            {(['A', 'B', 'C', 'D'] as const).map((g) => (
              <span key={g} className="inline-flex items-center gap-1 text-slate-700">
                <span className={`w-2.5 h-2.5 rounded-full ${GRADE_COLORS[g].twBg}`} />
                Hạng {g}
              </span>
            ))}
          </div>
        </div>

        <Table
          bordered
          rowKey="departmentId"
          columns={deptColumns}
          dataSource={analytics.departmentStats}
          pagination={false}
          size="small"
          scroll={{ x: 900 }}
        />
      </div>
    </div>
  );
}
