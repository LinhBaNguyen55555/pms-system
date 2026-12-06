'use client';

import React, { useState } from 'react';
import { Button, Tag, Empty } from 'antd';
import { Bell, CheckCheck, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import type { NotificationItem } from './types';

interface NotificationPanelProps {
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (id?: number) => Promise<void>;
}

const NOTIF_TYPE_META: Record<string, { label: string; color: string }> = {
  REMINDER: { label: 'Đôn đốc nộp bài', color: 'gold' },
  SELF_SUBMITTED: { label: 'NV đã tự chấm', color: 'blue' },
  MANAGER_REVIEWED: { label: 'QL đã chấm đối chiếu', color: 'cyan' },
  COMPLETED: { label: 'Hội đồng đã chốt', color: 'green' },
  GOAL_SUBMITTED: { label: 'NV gửi KPI đầu kỳ', color: 'geekblue' },
  GOAL_APPROVED: { label: 'Đã duyệt KPI', color: 'green' },
  GOAL_REVISION_REQUESTED: { label: 'Cần sửa KPI', color: 'orange' },
  GOAL_ASSIGNED: { label: 'QL giao KPI mới', color: 'purple' },
  APPEAL: { label: 'Khiếu nại & Phúc khảo', color: 'volcano' },
  APPEAL_RESOLVED: { label: 'Kết quả phúc khảo', color: 'purple' },
  COMMENT: { label: 'Trao đổi & Giải trình', color: 'geekblue' },
};

export default function NotificationPanel({
  notifications,
  unreadCount,
  onMarkRead,
}: NotificationPanelProps) {
  const [expanded, setExpanded] = useState(unreadCount > 0);
  const [marking, setMarking] = useState(false);

  if (notifications.length === 0) {
    return null;
  }

  const handleMarkAll = async () => {
    setMarking(true);
    try {
      await onMarkRead(undefined);
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/60 via-white to-blue-50/40 overflow-hidden">
      <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              unreadCount > 0
                ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              Hộp thư thông báo & Nhắc việc đánh giá
              {unreadCount > 0 ? (
                <Tag color="red" className="m-0 font-bold tabular-nums rounded-full px-2">
                  {unreadCount} chưa đọc
                </Tag>
              ) : (
                <Tag color="default" className="m-0 font-medium rounded-full px-2">
                  Đã đọc tất cả ({notifications.length})
                </Tag>
              )}
            </div>
            <div className="text-xs text-slate-600">
              {notifications[0]?.title} — {new Date(notifications[0]?.createdAt).toLocaleString('vi-VN')}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <Button
              size="small"
              icon={<CheckCheck className="w-3.5 h-3.5" />}
              loading={marking}
              onClick={handleMarkAll}
              className="rounded-lg text-xs font-semibold"
            >
              Đánh dấu đọc tất cả
            </Button>
          )}
          <Button
            size="small"
            type="text"
            icon={expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-lg text-xs text-slate-600"
          >
            {expanded ? 'Thu gọn' : 'Xem chi tiết'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-4 pt-1 border-t border-slate-200/70 space-y-2 max-h-64 overflow-y-auto">
          {notifications.length === 0 ? (
            <Empty description="Chưa có thông báo nào" />
          ) : (
            notifications.map((n) => {
              const meta = NOTIF_TYPE_META[n.type] || { label: 'Thông báo', color: 'default' };
              return (
                <div
                  key={n.id}
                  className={`p-3 rounded-xl border flex flex-wrap items-start justify-between gap-3 transition-colors ${
                    n.isRead
                      ? 'bg-white/70 border-slate-200/80 text-slate-600'
                      : 'bg-amber-50/70 border-amber-300 text-slate-900 shadow-2xs'
                  }`}
                >
                  <div className="space-y-1 flex-1 min-w-60">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag color={meta.color} className="m-0 text-[11px] font-semibold">
                        {meta.label}
                      </Tag>
                      <span className="font-bold text-[13px] text-slate-900">{n.title}</span>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed m-0">{n.message}</p>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {new Date(n.createdAt).toLocaleString('vi-VN')}
                      {n.senderName && <span>• Từ: <strong>{n.senderName}</strong></span>}
                    </div>
                  </div>
                  {!n.isRead && (
                    <Button
                      size="small"
                      type="link"
                      onClick={() => onMarkRead(n.id)}
                      className="text-xs font-semibold px-2"
                    >
                      Đã đọc
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
