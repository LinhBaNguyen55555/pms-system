'use client';

import React, { useCallback, useState } from 'react';
import { App, Button, Input, Modal, Spin, Tag, Tooltip } from 'antd';
import { Lock, MessageSquare, Send } from 'lucide-react';

export type CommentTargetType = 'GOAL' | 'EVALUATION_DETAIL' | 'EVIDENCE';

interface DiscussionCommentItem {
  id: number;
  targetType: CommentTargetType | string;
  content: string;
  createdAt: string;
  author: {
    id: number;
    code: string;
    fullName: string;
    position?: { name: string } | null;
    user?: { role?: { name: string } | null } | null;
  };
}

interface TargetInfo {
  title: string;
  periodName: string;
  ownerName: string;
  ownerCode: string;
  isReadOnly: boolean;
}

interface DirectCommentButtonProps {
  targetType: CommentTargetType;
  targetId: number;
  targetTitle?: string;
  initialCount?: number;
  readOnly?: boolean;
  compact?: boolean;
  label?: string;
  onCountChange?: (newCount: number) => void;
}

const ROLE_META: Record<string, { label: string; color: string }> = {
  HR: { label: 'Hội đồng nhân sự', color: 'purple' },
  MANAGER: { label: 'Trưởng bộ phận', color: 'blue' },
  EMPLOYEE: { label: 'Nhân viên', color: 'default' },
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function DirectCommentButton({
  targetType,
  targetId,
  targetTitle,
  initialCount = 0,
  readOnly = false,
  compact = false,
  label = 'Trao đổi',
  onCountChange,
}: DirectCommentButtonProps) {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [comments, setComments] = useState<DiscussionCommentItem[]>([]);
  const [targetInfo, setTargetInfo] = useState<TargetInfo | null>(null);
  const [fetchedCount, setFetchedCount] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const count = fetchedCount ?? initialCount;

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/comments?targetType=${encodeURIComponent(targetType)}&targetId=${targetId}`
      );
      const data = await res.json();
      if (!res.ok) {
        message.error(data.error || 'Không thể tải nội dung trao đổi');
        return;
      }
      const list: DiscussionCommentItem[] = Array.isArray(data.comments) ? data.comments : [];
      setComments(list);
      setTargetInfo(data.targetInfo || null);
      setFetchedCount(list.length);
      onCountChange?.(list.length);
    } catch {
      message.error('Lỗi kết nối khi tải nội dung trao đổi');
    } finally {
      setLoading(false);
    }
  }, [targetType, targetId, onCountChange, message]);

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(true);
    void loadComments();
  };

  const handleSubmit = async () => {
    const content = draft.trim();
    if (content.length < 2) {
      message.warning('Vui lòng nhập nội dung trao đổi hoặc giải trình (tối thiểu 2 ký tự)');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          content,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        message.error(data.error || 'Không thể gửi bình luận giải trình');
        return;
      }
      if (data.comment) {
        setComments((prev) => {
          const next = [...prev, data.comment as DiscussionCommentItem];
          setFetchedCount(next.length);
          onCountChange?.(next.length);
          return next;
        });
      }
      setDraft('');
      message.success(data.message || 'Đã gửi bình luận giải trình!');
    } catch {
      message.error('Lỗi kết nối khi gửi bình luận');
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveReadOnly = readOnly || Boolean(targetInfo?.isReadOnly);

  return (
    <>
      <Tooltip title="Trao đổi & Giải trình trực tiếp giữa trưởng bộ phận và nhân viên">
        <Button
          size="small"
          type={count > 0 ? 'default' : 'text'}
          onClick={handleOpen}
          className={`!inline-flex !items-center !gap-1 ${
            count > 0
              ? '!text-blue-700 !border-blue-200 !bg-blue-50/70 hover:!bg-blue-100/70'
              : '!text-slate-600 hover:!text-blue-600'
          }`}
          icon={<MessageSquare className="w-3.5 h-3.5" />}
        >
          {compact ? (
            <span className="tabular-nums text-xs font-medium">{count}</span>
          ) : (
            <span className="tabular-nums text-xs font-medium">
              {label}
              {count > 0 ? ` (${count})` : ''}
            </span>
          )}
        </Button>
      </Tooltip>

      <Modal
        open={open}
        onCancel={(e) => {
          e.stopPropagation();
          setOpen(false);
        }}
        title={
          <div className="flex items-center gap-2 pr-6">
            <MessageSquare className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Trao đổi &amp; Giải trình trực tiếp</span>
          </div>
        }
        footer={null}
        width={620}
        destroyOnHidden
      >
        <div className="space-y-4 pt-2" onClick={(e) => e.stopPropagation()}>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-1">
            <div className="font-semibold text-slate-800">
              {targetInfo?.title || targetTitle || 'Đối tượng trao đổi'}
            </div>
            {targetInfo && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                <span>
                  Nhân sự: <strong className="text-slate-800">{targetInfo.ownerName}</strong> (
                  <span className="tabular-nums">{targetInfo.ownerCode}</span>)
                </span>
                <span>Kỳ: {targetInfo.periodName}</span>
              </div>
            )}
          </div>

          {effectiveReadOnly && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-800">
              <Lock className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Kỳ đánh giá đã được chốt sổ và khóa chỉ đọc (Read-only). Bạn chỉ có thể xem lại lịch sử trao đổi.
              </span>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
            {loading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
                <Spin size="small" />
                <span>Đang tải luồng trao đổi...</span>
              </div>
            ) : comments.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                Chưa có trao đổi giải trình nào trên mục này.
              </div>
            ) : (
              comments.map((item) => {
                const roleName = item.author.user?.role?.name || 'EMPLOYEE';
                const roleMeta = ROLE_META[roleName] || { label: roleName, color: 'default' };
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-800">
                          {item.author.fullName}
                        </span>
                        <Tag color={roleMeta.color} className="!m-0 !text-[11px]">
                          {roleMeta.label}
                        </Tag>
                        {item.author.position?.name && (
                          <span className="text-[11px] text-slate-500">
                            • {item.author.position.name}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap m-0">
                      {item.content}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {!effectiveReadOnly && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <Input.TextArea
                rows={3}
                maxLength={1500}
                showCount
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="Nhập câu hỏi hoặc nội dung giải trình (Ctrl + Enter để gửi)..."
                disabled={submitting}
              />
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  Hệ thống sẽ gửi thông báo trực tiếp đến người liên quan.
                </span>
                <Button
                  type="primary"
                  size="small"
                  loading={submitting}
                  onClick={() => void handleSubmit()}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  Gửi bình luận
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
