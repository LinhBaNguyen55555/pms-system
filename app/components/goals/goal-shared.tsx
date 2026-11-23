'use client';

import React from 'react';
import { Tag } from 'antd';
import dayjs from 'dayjs';

// ==========================================
// PHÂN HỆ 4 - Kiểu dữ liệu & tiện ích dùng chung cho UI mục tiêu KPI
// ==========================================

export type GoalStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REVISION_REQUESTED';

export interface GoalPeriodOption {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  goalDeadline: string;
  isGoalOpen: boolean;
}

export interface Goal {
  id: number;
  employeeId: number;
  periodId: number;
  title: string;
  description?: string | null;
  expectedOutput: string;
  weight: number;
  dueDate: string;
  status: GoalStatus;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  submittedAt?: string | null;
  reviewedBy?: { id: number; fullName: string; code?: string } | null;
  createdAt: string;
  updatedAt: string;
}

export const STATUS_META: Record<GoalStatus, { color: string; label: string }> = {
  DRAFT: { color: 'default', label: 'Nháp' },
  SUBMITTED: { color: 'processing', label: 'Chờ duyệt' },
  APPROVED: { color: 'success', label: 'Đã duyệt' },
  REVISION_REQUESTED: { color: 'warning', label: 'Cần sửa' },
};

export function GoalStatusTag({ status }: { status: GoalStatus }) {
  const meta = STATUS_META[status] ?? { color: 'default', label: status };
  return (
    <Tag color={meta.color} className="font-semibold">
      {meta.label}
    </Tag>
  );
}

export const fmtDate = (d?: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : '—');
export const fmtDateTime = (d?: string | null) => (d ? dayjs(d).format('DD/MM/YYYY HH:mm') : '—');

/** Số ngày còn lại (làm tròn lên) tới mốc thời gian, âm nếu đã qua */
export function daysUntil(d: string): number {
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);
}

export class ApiError extends Error {
  constructor(message: string, public data: Record<string, unknown>) {
    super(message);
  }
}

/** fetch JSON, ném ApiError kèm message tiếng Việt từ server nếu không thành công */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
  } catch {
    throw new ApiError('Lỗi kết nối máy chủ', {});
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError((data.error as string) || 'Có lỗi xảy ra, vui lòng thử lại', data);
  }
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra, vui lòng thử lại');
