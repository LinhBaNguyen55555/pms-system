'use client';

import React, { useMemo, useState } from 'react';
import { App, Button, Input, Modal, Popconfirm, Tag } from 'antd';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  MessageSquareWarning,
  ShieldCheck,
} from 'lucide-react';
import {
  FEEDBACK_STATUS_CONFIG,
  REWARD_TYPE_CONFIG,
  resolveGradeClient,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';

interface EvaluationResultComparisonBlockProps {
  form: EvaluationFormRecord;
  gradingScales: GradingScaleItem[];
  onRefresh: () => Promise<void>;
  onFormUpdated?: (updatedForm: EvaluationFormRecord) => void;
  readOnlyActions?: boolean;
}

export default function EvaluationResultComparisonBlock({
  form,
  gradingScales,
  onRefresh,
  onFormUpdated,
  readOnlyActions = false,
}: EvaluationResultComparisonBlockProps) {
  const { message } = App.useApp();
  const [confirming, setConfirming] = useState(false);
  const [appealModalOpen, setAppealModalOpen] = useState(false);
  const [appealContent, setAppealContent] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  const showResult = form.status === 'MANAGER_REVIEWED' || form.status === 'COMPLETED';

  const effectiveScore = form.finalScore ?? form.managerTotalScore ?? null;
  const resolvedScale = useMemo(() => {
    if (form.finalGrade) {
      const matched = gradingScales.find((g) => g.grade === form.finalGrade);
      if (matched) return matched;
    }
    return effectiveScore !== null ? resolveGradeClient(effectiveScore, gradingScales) : null;
  }, [effectiveScore, form.finalGrade, gradingScales]);

  const effectiveGrade = form.finalGrade || resolvedScale?.grade || null;

  const selfVsMgrDiff = useMemo(() => {
    if (form.selfTotalScore === null || form.managerTotalScore === null) return null;
    return Math.round((form.managerTotalScore - form.selfTotalScore) * 100) / 100;
  }, [form.selfTotalScore, form.managerTotalScore]);

  const feedbacks = form.feedbacks || [];
  const hasPendingAppeal = feedbacks.some((fb) => fb.status === 'PENDING');
  const isCompleted = form.status === 'COMPLETED';

  if (!showResult) {
    return null;
  }

  const handleConfirmResult = async () => {
    setConfirming(true);
    try {
      const res = await fetch(`/api/evaluations/${form.id}/confirm`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã xác nhận đồng thuận kết quả đánh giá!');
        if (onFormUpdated && data.form) {
          onFormUpdated({
            ...data.form,
            approvedGoals: data.form.approvedGoals ?? form.approvedGoals,
          });
        } else {
          await onRefresh();
        }
      } else {
        message.error(data.error || 'Không thể xác nhận kết quả đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối khi xác nhận kết quả đánh giá');
    } finally {
      setConfirming(false);
    }
  };

  const handleSubmitAppeal = async () => {
    const trimmed = appealContent.trim();
    if (trimmed.length < 10) {
      message.warning('Vui lòng nhập lý do phản hồi hoặc khiếu nại cụ thể (tối thiểu 10 ký tự)!');
      return;
    }

    setSubmittingAppeal(true);
    try {
      const res = await fetch(`/api/evaluations/${form.id}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: trimmed }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(
          data.message || 'Đã gửi khiếu nại và thông báo mở phiên phúc khảo tới trưởng bộ phận cùng hội đồng nhân sự!'
        );
        setAppealModalOpen(false);
        setAppealContent('');
        if (onFormUpdated && data.feedback) {
          onFormUpdated({
            ...form,
            feedbacks: [data.feedback, ...(form.feedbacks || [])],
          });
        } else {
          await onRefresh();
        }
      } else {
        message.error(data.error || 'Không thể gửi yêu cầu phản hồi / khiếu nại');
      }
    } catch {
      message.error('Lỗi kết nối khi gửi phản hồi / khiếu nại');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-blue-50/50 border border-emerald-200 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
          <Award className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Kết quả đối chiếu đánh giá từ trưởng bộ phận & Hội đồng nhân sự</span>
        </div>

        <Tag
          color={isCompleted ? 'green' : 'cyan'}
          className="m-0 font-bold rounded-full px-3 py-0.5 text-xs"
        >
          {isCompleted ? 'Kết quả chính thức' : 'Chờ hội đồng duyệt chốt'}
        </Tag>
      </div>

      {/* 4-column comparison grid (7.1) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl bg-white border border-slate-200 text-center">
          <div className="text-[11px] font-semibold text-slate-500">Điểm tự chấm</div>
          <div className="text-lg font-black text-slate-800 tabular-nums mt-0.5">
            {form.selfTotalScore !== null ? `${form.selfTotalScore} / 100` : '—'}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white border border-blue-200 text-center">
          <div className="text-[11px] font-semibold text-blue-700">Điểm QL / HĐ chấm</div>
          <div className="text-lg font-black text-blue-800 tabular-nums mt-0.5">
            {form.managerTotalScore !== null ? `${form.managerTotalScore} / 100` : '—'}
          </div>
          {selfVsMgrDiff !== null && (
            <div className="text-[11px] font-medium text-slate-600 tabular-nums mt-0.5">
              {selfVsMgrDiff === 0
                ? 'Khớp điểm tự chấm'
                : selfVsMgrDiff > 0
                ? `Chênh lệch +${selfVsMgrDiff}đ`
                : `Chênh lệch ${selfVsMgrDiff}đ`}
            </div>
          )}
        </div>

        <div className="p-3 rounded-xl bg-white border border-emerald-200 text-center">
          <div className="text-[11px] font-semibold text-emerald-700">
            {isCompleted ? 'Điểm chung cuộc' : 'Điểm dự kiến'}
          </div>
          <div className="text-lg font-black text-emerald-800 tabular-nums mt-0.5">
            {effectiveScore !== null ? `${effectiveScore} / 100` : '—'}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 text-center">
          <div className="text-[11px] font-semibold text-indigo-700">
            {isCompleted ? 'Xếp loại chính thức' : 'Xếp loại dự kiến'}
          </div>
          <div className="text-lg font-black text-indigo-900 mt-0.5">
            {effectiveGrade ? `Hạng ${effectiveGrade}` : 'Chưa xếp hạng'}
          </div>
          {resolvedScale?.description && (
            <div className="text-[11px] text-indigo-700/90 mt-0.5 line-clamp-1">
              {resolvedScale.description}
            </div>
          )}
        </div>
      </div>

      {/* Supervisor & Council comments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {form.managerNote && (
          <div className="p-3 rounded-xl bg-white/95 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            <div className="font-bold text-slate-900 mb-1">Nhận xét của trưởng bộ phận:</div>
            <div className="whitespace-pre-line">{form.managerNote}</div>
          </div>
        )}

        {form.councilNote && (
          <div className="p-3 rounded-xl bg-white/95 border border-indigo-200 text-xs text-slate-700 leading-relaxed">
            <div className="font-bold text-indigo-900 mb-1">Ghi chú của hội đồng nhân sự:</div>
            <div className="whitespace-pre-line">{form.councilNote}</div>
          </div>
        )}
      </div>

      {/* Reward proposals */}
      {form.rewardProposals && form.rewardProposals.length > 0 && (
        <div className="p-3 rounded-xl bg-white/95 border border-slate-200 space-y-1.5">
          <div className="text-xs font-bold text-slate-900">Đề xuất chế độ đãi ngộ:</div>
          <div className="flex flex-wrap gap-2">
            {form.rewardProposals.map((rp) => {
              const cfg = REWARD_TYPE_CONFIG[rp.type as RewardType];
              const approvalTag =
                rp.status === 'APPROVED'
                  ? 'Đã duyệt'
                  : rp.status === 'REJECTED'
                  ? 'Không duyệt'
                  : 'Chờ hội đồng';
              return (
                <div
                  key={rp.id}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <span className="font-bold text-slate-800">{cfg?.label || rp.type}</span>
                  {' • '}
                  <span className="font-semibold text-indigo-700">{approvalTag}</span>
                  {rp.reason && <span className="text-slate-600"> — {rp.reason}</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirm & Feedback / Appeal Actions (7.3) */}
      {isCompleted && !readOnlyActions && (
        <div className="pt-2 border-t border-emerald-200/80 space-y-3">
          {form.confirmedAt ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Bạn đã xác nhận đồng thuận kết quả đánh giá chính thức lúc{' '}
                  <span className="tabular-nums font-bold">
                    {new Date(form.confirmedAt).toLocaleString('vi-VN')}
                  </span>
                  .
                </span>
              </div>
              <Tag color="green" className="m-0 font-bold rounded-full">
                Đã xác nhận kết quả
              </Tag>
            </div>
          ) : hasPendingAppeal ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Phiếu đang có yêu cầu phúc khảo ở trạng thái <strong>Chờ phúc khảo</strong>. Trưởng bộ phận và hội đồng nhân sự đã nhận được thông báo để xem xét giải quyết.
              </span>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  Phản hồi kết quả xếp loại chính thức
                </div>
                <div className="text-slate-600 mt-0.5">
                  Nếu đồng thuận với kết quả đối chiếu, bạn nhấn <strong>Xác nhận kết quả</strong>; nếu có điểm chưa hợp lý, hãy gửi yêu cầu phúc khảo.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  icon={<MessageSquareWarning className="w-4 h-4" />}
                  onClick={() => {
                    setAppealContent('');
                    setAppealModalOpen(true);
                  }}
                  className="rounded-xl border-amber-400 text-amber-800 bg-amber-50 hover:bg-amber-100 font-semibold"
                >
                  Gửi phản hồi & Khiếu nại
                </Button>

                <Popconfirm
                  title="Xác nhận đồng thuận kết quả?"
                  description="Sau khi xác nhận kết quả chính thức, bạn sẽ hoàn tất quy trình đánh giá của kỳ này."
                  okText="Xác nhận kết quả"
                  cancelText="Kiểm tra lại"
                  onConfirm={handleConfirmResult}
                >
                  <Button
                    type="primary"
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    loading={confirming}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 font-semibold shadow-sm"
                  >
                    Xác nhận kết quả
                  </Button>
                </Popconfirm>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Feedback / Appeal History Cards */}
      {feedbacks.length > 0 && (
        <div className="pt-2 space-y-2">
          <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <MessageSquareWarning className="w-4 h-4 text-amber-600" />
            Lịch sử phản hồi & Kết luận phiên phúc khảo ({feedbacks.length})
          </div>
          <div className="space-y-2">
            {feedbacks.map((fb) => {
              const fbMeta = FEEDBACK_STATUS_CONFIG[fb.status] || {
                label: fb.status,
                tagColor: 'default',
              };
              return (
                <div
                  key={fb.id}
                  className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Tag color={fbMeta.tagColor} className="m-0 font-bold rounded-full">
                      {fbMeta.label}
                    </Tag>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Gửi lúc {new Date(fb.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <div className="text-slate-800 leading-relaxed whitespace-pre-line">
                    <strong className="text-slate-900">Nội dung khiếu nại:</strong> {fb.content}
                  </div>

                  {fb.response && (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span className="font-bold text-indigo-800">
                          Kết luận từ {fb.respondedByName || 'Hội đồng & Quản lý'}
                        </span>
                        {fb.respondedAt && (
                          <span className="tabular-nums">
                            {new Date(fb.respondedAt).toLocaleString('vi-VN')}
                          </span>
                        )}
                      </div>
                      <div className="whitespace-pre-line leading-relaxed text-slate-800">
                        {fb.response}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Gửi phản hồi & Khiếu nại (7.3) */}
      <Modal
        title="Gửi phản hồi & Yêu cầu mở phiên phúc khảo"
        open={appealModalOpen}
        onCancel={() => setAppealModalOpen(false)}
        onOk={handleSubmitAppeal}
        okText="Gửi yêu cầu phúc khảo"
        cancelText="Hủy bỏ"
        confirmLoading={submittingAppeal}
        okButtonProps={{ className: 'bg-amber-600 hover:bg-amber-700 border-amber-600' }}
        width={580}
        destroyOnHidden
      >
        <div className="space-y-3 mt-3 mb-2">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
            Khi bạn gửi khiếu nại kèm lý do cụ thể, hệ thống sẽ tự động ghi nhận vào hồ sơ đánh giá và gửi thông báo tới <strong>trưởng bộ phận trực tiếp</strong> cùng <strong>hội đồng nhân sự</strong> để mở phiên phúc khảo.
          </div>

          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs">
            <div>
              <div className="text-slate-500">Tự chấm</div>
              <div className="font-bold text-slate-800 tabular-nums">
                {form.selfTotalScore ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Điểm chung cuộc</div>
              <div className="font-bold text-emerald-700 tabular-nums">
                {effectiveScore ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Xếp loại</div>
              <div className="font-bold text-indigo-700">
                {effectiveGrade ? `Hạng ${effectiveGrade}` : '—'}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800 mb-1.5">
              Lý do phản hồi / Đề nghị phúc khảo cụ thể <span className="text-rose-600">*</span>
            </div>
            <Input.TextArea
              rows={5}
              maxLength={2000}
              showCount
              value={appealContent}
              onChange={(e) => setAppealContent(e.target.value)}
              placeholder="Ví dụ: Đề nghị xem xét lại điểm tiêu chí KPI hoàn thành dự án Q4 vì đã đính kèm biên bản nghiệm thu đầy đủ..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
