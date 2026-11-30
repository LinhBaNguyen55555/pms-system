'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Table,
  Button,
  Tag,
  Drawer,
  Modal,
  Input,
  Radio,
  Popconfirm,
  message,
  Empty,
} from 'antd';
import {
  Award,
  History,
  CheckCircle2,
  MessageSquare,
  Eye,
} from 'lucide-react';
import type { EvaluationFormItem, EvaluationFeedbackItem } from '../sprint3/types';
import { FORM_STATUS_META, REWARD_TYPE_LABELS } from '../sprint3/types';

interface EvaluationHistoryAndFeedbackPanelProps {
  userRole: string;
}

export default function EvaluationHistoryAndFeedbackPanel({
  userRole,
}: EvaluationHistoryAndFeedbackPanelProps) {
  const [historyForms, setHistoryForms] = useState<EvaluationFormItem[]>([]);
  const [subFeedbacks, setSubFeedbacks] = useState<EvaluationFeedbackItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Drawer xem chi tiết kết quả & lịch sử phê duyệt
  const [detailForm, setDetailForm] = useState<EvaluationFormItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Modal nhân viên gửi phản hồi
  const [appealFormId, setAppealFormId] = useState<number | null>(null);
  const [appealModalOpen, setAppealModalOpen] = useState(false);
  const [appealContent, setAppealContent] = useState('');
  const [sendingAppeal, setSendingAppeal] = useState(false);

  // Modal Manager trả lời phản hồi của cấp dưới
  const [replyFb, setReplyFb] = useState<EvaluationFeedbackItem | null>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyStatus, setReplyStatus] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [replyText, setReplyText] = useState('');
  const [savingReply, setSavingReply] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Promise<Response>[] = [fetch('/api/evaluations/history')];
      if (userRole === 'MANAGER') {
        requests.push(fetch('/api/feedbacks'));
      }
      const responses = await Promise.all(requests);
      const histData = await responses[0].json();
      if (responses[0].ok) {
        setHistoryForms(histData.forms || []);
      }
      if (responses[1]) {
        const fbData = await responses[1].json();
        if (responses[1].ok) {
          setSubFeedbacks(fbData.feedbacks || []);
        }
      }
    } catch {
      message.error('Lỗi tải lịch sử đánh giá & phản hồi');
    } finally {
      setLoading(false);
    }
  }, [userRole]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAcknowledge = async (formId: number) => {
    try {
      const res = await fetch(`/api/evaluations/${formId}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        loadData();
      } else {
        message.error(data.error || 'Không thể xác nhận kết quả');
      }
    } catch {
      message.error('Lỗi kết nối');
    }
  };

  const handleSendAppeal = async () => {
    if (!appealFormId) return;
    if (!appealContent.trim()) {
      message.error('Vui lòng nhập nội dung phản hồi hoặc kiến nghị!');
      return;
    }
    setSendingAppeal(true);
    try {
      const res = await fetch('/api/feedbacks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId: appealFormId, content: appealContent.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setAppealModalOpen(false);
        setAppealContent('');
        loadData();
      } else {
        message.error(data.error || 'Lỗi gửi phản hồi');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setSendingAppeal(false);
    }
  };

  const handleReplySubFeedback = async () => {
    if (!replyFb) return;
    if (!replyText.trim()) {
      message.error('Vui lòng nhập nội dung giải trình phản hồi!');
      return;
    }
    setSavingReply(true);
    try {
      const res = await fetch(`/api/feedbacks/${replyFb.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: replyStatus, response: replyText.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        setReplyOpen(false);
        loadData();
      } else {
        message.error(data.error || 'Lỗi xử lý phản hồi');
      }
    } catch {
      message.error('Lỗi kết nối');
    } finally {
      setSavingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Kết quả chính thức & Lịch sử đánh giá qua các kỳ */}
      <div className="glass-card p-6 rounded-2xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-600" />
            Kết quả chính thức, Lịch sử đánh giá & Xác nhận / Phản hồi của tôi
          </h3>
          <p className="text-xs text-slate-500">
            Tra cứu điểm số và xếp loại chính thức qua tất cả các kỳ đánh giá, xác nhận đồng ý hoặc gửi kiến nghị phản hồi.
          </p>
        </div>

        <Table
          size="small"
          loading={loading}
          pagination={false}
          locale={{ emptyText: <Empty description="Chưa có lịch sử phiếu đánh giá nào." /> }}
          dataSource={historyForms.map((f) => ({ ...f, key: f.id }))}
          columns={[
            {
              title: 'Kỳ đánh giá',
              key: 'period',
              render: (_: unknown, f: EvaluationFormItem) => (
                <div>
                  <div className="font-bold text-slate-900 text-xs">{f.period.name}</div>
                  <div className="text-[11px] text-slate-400">{f.template.name}</div>
                </div>
              ),
            },
            {
              title: 'Tự chấm',
              dataIndex: 'selfTotalScore',
              align: 'center' as const,
              render: (s: number | null) =>
                s !== null && s !== undefined ? <span className="font-mono text-xs">{s.toFixed(1)}</span> : '—',
            },
            {
              title: 'QL/HĐ chấm',
              dataIndex: 'managerTotalScore',
              align: 'center' as const,
              render: (s: number | null) =>
                s !== null && s !== undefined ? <span className="font-mono text-xs">{s.toFixed(1)}</span> : '—',
            },
            {
              title: 'Điểm chốt',
              dataIndex: 'finalScore',
              align: 'center' as const,
              render: (s: number | null) =>
                s !== null && s !== undefined ? (
                  <span className="font-mono font-bold text-indigo-700 text-xs">{s.toFixed(1)}</span>
                ) : (
                  '—'
                ),
            },
            {
              title: 'Xếp loại',
              dataIndex: 'finalGrade',
              align: 'center' as const,
              render: (g: string | null) =>
                g ? <Tag color={g === 'A' ? 'success' : g === 'B' ? 'blue' : 'warning'}>Hạng {g}</Tag> : '—',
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
              title: 'Thao tác',
              key: 'act',
              render: (_: unknown, f: EvaluationFormItem) => {
                const hasResult = f.status === 'COMPLETED' || f.status === 'MANAGER_REVIEWED';
                const alreadyConfirmed = f.approvalLogs?.some((l) => l.action === 'EMPLOYEE_CONFIRM');
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="small"
                      icon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setDetailForm(f);
                        setDetailOpen(true);
                      }}
                      className="rounded-lg text-xs"
                    >
                      Chi tiết
                    </Button>

                    {hasResult && !alreadyConfirmed && (
                      <Popconfirm
                        title="Xác nhận đồng ý với kết quả đánh giá này?"
                        okText="Xác nhận"
                        cancelText="Hủy"
                        onConfirm={() => handleAcknowledge(f.id)}
                      >
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          className="bg-emerald-600 rounded-lg text-xs"
                        >
                          Xác nhận
                        </Button>
                      </Popconfirm>
                    )}

                    {alreadyConfirmed && <Tag color="success">Đã xác nhận</Tag>}

                    {hasResult && (
                      <Button
                        size="small"
                        danger
                        icon={<MessageSquare className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setAppealFormId(f.id);
                          setAppealContent('');
                          setAppealModalOpen(true);
                        }}
                        className="rounded-lg text-xs"
                      >
                        Phản hồi
                      </Button>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
      </div>

      {/* Khu vực dành riêng cho Trưởng bộ phận tiếp nhận & xử lý phản hồi cấp dưới */}
      {userRole === 'MANAGER' && (
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-purple-600" />
              Phản hồi & Kiến nghị của nhân viên trực thuộc
            </h3>
            <p className="text-xs text-slate-500">
              Tiếp nhận và giải trình các ý kiến phản hồi của nhân viên thuộc quyền quản lý.
            </p>
          </div>

          <Table
            size="small"
            loading={loading}
            locale={{ emptyText: <Empty description="Không có phản hồi nào từ nhân viên trực thuộc." /> }}
            dataSource={subFeedbacks.map((fb) => ({ ...fb, key: fb.id }))}
            columns={[
              {
                title: 'Nhân viên',
                key: 'emp',
                render: (_: unknown, fb: EvaluationFeedbackItem) => (
                  <span className="font-semibold text-xs">
                    {fb.employee?.code} - {fb.employee?.fullName}
                  </span>
                ),
              },
              { title: 'Kỳ', render: (_: unknown, fb: EvaluationFeedbackItem) => fb.form?.period?.name || '—' },
              { title: 'Nội dung phản hồi', dataIndex: 'content' },
              { title: 'Giải trình trả lời', dataIndex: 'response', render: (r: string | null) => r || '—' },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (st: string) => (
                  <Tag color={st === 'RESOLVED' ? 'success' : st === 'REJECTED' ? 'error' : 'processing'}>
                    {st}
                  </Tag>
                ),
              },
              {
                title: 'Xử lý',
                key: 'act',
                render: (_: unknown, fb: EvaluationFeedbackItem) => (
                  <Button
                    size="small"
                    type="primary"
                    className="bg-purple-600 rounded-lg text-xs"
                    onClick={() => {
                      setReplyFb(fb);
                      setReplyStatus('RESOLVED');
                      setReplyText(fb.response || '');
                      setReplyOpen(true);
                    }}
                  >
                    Trả lời
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Drawer xem chi tiết từng kỳ + Phản hồi + Nhật ký phê duyệt */}
      <Drawer
        title={detailForm ? `Chi tiết kết quả: ${detailForm.period.name}` : 'Chi tiết đánh giá'}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        size="large"
        styles={{ wrapper: { width: 780 } }}
      >
        {detailForm && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-[11px] font-bold text-blue-600">Tự chấm</div>
                <div className="text-xl font-black text-blue-900">
                  {detailForm.selfTotalScore ?? '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                <div className="text-[11px] font-bold text-indigo-600">Điểm chính thức</div>
                <div className="text-xl font-black text-indigo-900">
                  {detailForm.finalScore ?? detailForm.managerTotalScore ?? '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] font-bold text-emerald-600">Xếp loại</div>
                <div className="text-xl font-black text-emerald-900">
                  {detailForm.finalGrade ? `Hạng ${detailForm.finalGrade}` : '—'}
                </div>
              </div>
            </div>

            {detailForm.managerNote && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <strong>Nhận xét Quản lý / Hội đồng:</strong> {detailForm.managerNote}
              </div>
            )}

            {detailForm.rewardProposals && detailForm.rewardProposals.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <strong>Đề xuất đãi ngộ:</strong>{' '}
                {REWARD_TYPE_LABELS[detailForm.rewardProposals[0].type] ||
                  detailForm.rewardProposals[0].type}{' '}
                ({detailForm.rewardProposals[0].status})
                {detailForm.rewardProposals[0].reason && ` — ${detailForm.rewardProposals[0].reason}`}
              </div>
            )}

            {/* Bảng tiêu chí */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">Chi tiết điểm từng tiêu chí:</div>
              {detailForm.details.map((d, i) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl border border-slate-200 bg-white flex justify-between items-center text-xs"
                >
                  <div>
                    <strong>#{i + 1}. {d.criterion.name}</strong>{' '}
                    <span className="text-indigo-600 font-mono">({d.weight}%)</span>
                  </div>
                  <div className="font-mono space-x-3 shrink-0">
                    <span>NV: {d.selfScore ?? '—'}/5</span>
                    <span className="font-bold text-purple-700">
                      QL/HĐ: {d.managerScore ?? '—'}/5
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Danh sách phản hồi đã gửi */}
            {detailForm.feedbacks && detailForm.feedbacks.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-purple-800">Phản hồi / Kiến nghị đã gửi:</div>
                {detailForm.feedbacks.map((fb) => (
                  <div key={fb.id} className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 text-xs space-y-1">
                    <div className="flex justify-between">
                      <strong>Nội dung: {fb.content}</strong>
                      <Tag color={fb.status === 'RESOLVED' ? 'success' : fb.status === 'REJECTED' ? 'error' : 'processing'}>
                        {fb.status}
                      </Tag>
                    </div>
                    {fb.response && <div className="text-emerald-800">Giải trình trả lời: {fb.response}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Approval Logs */}
            {detailForm.approvalLogs && detailForm.approvalLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-600" />
                  Lịch sử phê duyệt (Approval Logs)
                </div>
                {detailForm.approvalLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between gap-2"
                  >
                    <div>
                      <Tag color="blue">{log.action}</Tag>
                      <span className="font-semibold">
                        {log.actor?.employee?.fullName || log.actor?.username}
                      </span>{' '}
                      • {log.comment}
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal gửi phản hồi / kiến nghị */}
      <Modal
        title="Gửi phản hồi / Kiến nghị kết quả đánh giá"
        open={appealModalOpen}
        onOk={handleSendAppeal}
        onCancel={() => setAppealModalOpen(false)}
        confirmLoading={sendingAppeal}
        okText="Gửi phản hồi"
        cancelText="Hủy"
      >
        <div className="space-y-3 mt-3">
          <div className="text-xs text-slate-600">
            Nếu có thắc mắc hoặc cần bổ sung giải trình về kết quả đánh giá, hãy gửi phản hồi tới Quản lý trực tiếp & Hội đồng Nhân sự:
          </div>
          <Input.TextArea
            rows={4}
            placeholder="Nhập nội dung kiến nghị, dẫn chứng cụ thể..."
            value={appealContent}
            onChange={(e) => setAppealContent(e.target.value)}
          />
        </div>
      </Modal>

      {/* Modal Manager trả lời phản hồi */}
      <Modal
        title="Tiếp nhận & Trả lời phản hồi nhân viên"
        open={replyOpen}
        onOk={handleReplySubFeedback}
        onCancel={() => setReplyOpen(false)}
        confirmLoading={savingReply}
        okText="Gửi phản hồi"
        cancelText="Hủy"
      >
        {replyFb && (
          <div className="space-y-3 mt-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <strong>Nhân viên:</strong> {replyFb.employee?.fullName}
              <br />
              <strong>Nội dung:</strong> {replyFb.content}
            </div>
            <Radio.Group value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}>
              <Radio value="RESOLVED">Đã giải quyết (RESOLVED)</Radio>
              <Radio value="REJECTED">Từ chối kiến nghị (REJECTED)</Radio>
            </Radio.Group>
            <Input.TextArea
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Nhập giải trình trả lời nhân viên..."
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
