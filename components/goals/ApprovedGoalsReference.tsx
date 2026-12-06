'use client';

import React from 'react';
import { Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Lock, Target } from 'lucide-react';
import { GOAL_SOURCE_CONFIG, type EmployeeGoalItem } from './types';

interface ApprovedGoalsReferenceProps {
  goals?: EmployeeGoalItem[];
  compactTitle?: string;
}

export default function ApprovedGoalsReference({
  goals = [],
  compactTitle = 'Mục tiêu KPI đầu kỳ đã được phê duyệt & Khóa (căn cứ đánh giá)',
}: ApprovedGoalsReferenceProps) {
  const columns: ColumnsType<EmployeeGoalItem> = [
    {
      title: 'STT',
      key: 'index',
      width: 56,
      align: 'center',
      render: (_: unknown, __: EmployeeGoalItem, idx: number) => (
        <span className="font-semibold text-slate-600 tabular-nums">{idx + 1}</span>
      ),
    },
    {
      title: 'Mục tiêu KPI & Kết quả đầu ra dự kiến',
      key: 'title',
      render: (_: unknown, record: EmployeeGoalItem) => {
        const sourceCfg =
          record.source && record.source !== 'SELF' ? GOAL_SOURCE_CONFIG[record.source] : null;
        const issueText = record.issueContext || record.catalogItem?.issueContext;
        return (
          <div className="space-y-1 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-900 text-xs">{record.title}</span>
              {sourceCfg && (
                <Tag color={sourceCfg.color} className="m-0 text-[10px] font-semibold">
                  {sourceCfg.label}
                </Tag>
              )}
            </div>
            {issueText && (
              <div className="text-[11px] font-medium text-rose-700 bg-rose-50/70 border border-rose-200/70 rounded px-1.5 py-0.5 inline-block">
                Vấn đề gốc: {issueText}
              </div>
            )}
            <div className="text-xs text-slate-600 text-justify [text-align-last:left]">
              <strong>Đầu ra:</strong> {record.expectedOutput}
            </div>
            {record.description && (
              <div className="text-xs text-slate-500 text-justify [text-align-last:left]">
                {record.description}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Tỷ trọng',
      dataIndex: 'weight',
      key: 'weight',
      width: 92,
      align: 'center',
      render: (w: number) => (
        <span className="font-bold text-indigo-700 tabular-nums">{w}%</span>
      ),
    },
    {
      title: 'Hạn hoàn thành',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 118,
      align: 'center',
      render: (val: string) => (
        <span className="text-xs text-slate-700 tabular-nums">
          {new Date(val).toLocaleDateString('vi-VN')}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 136,
      align: 'center',
      render: () => (
        <Tag color="green" className="m-0 font-semibold inline-flex items-center gap-1">
          <Lock className="w-3 h-3" />
          Đã duyệt khóa
        </Tag>
      ),
    },
  ];

  if (goals.length === 0) {
    return (
      <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 flex items-center gap-2">
        <Target className="w-4 h-4 text-slate-500 shrink-0" />
        <span>
          Nhân sự chưa có mục tiêu KPI đầu kỳ nào được trưởng bộ phận phê duyệt & Khóa trong kỳ này.
        </span>
      </div>
    );
  }

  const totalWeight = Math.round(goals.reduce((sum, g) => sum + g.weight, 0) * 100) / 100;

  return (
    <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200/80 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-emerald-950 flex items-center gap-2">
          <Target className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{compactTitle}</span>
        </div>
        <div className="flex items-center gap-2">
          <Tag color="emerald" className="m-0 font-bold tabular-nums">
            {goals.length} mục tiêu
          </Tag>
          <Tag color="blue" className="m-0 font-bold tabular-nums">
            Tổng tỷ trọng: {totalWeight}%
          </Tag>
        </div>
      </div>

      <Table
        bordered
        rowKey="id"
        columns={columns}
        dataSource={goals}
        pagination={false}
        size="small"
        scroll={{ x: 720 }}
      />
    </div>
  );
}
