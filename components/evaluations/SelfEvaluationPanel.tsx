'use client';

import React, { useMemo, useState } from 'react';
import {
  App,
  Button,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { UploadFile } from 'antd/es/upload/interface';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Link2,
  Lock,
  Paperclip,
  Save,
  Send,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  computeWeightedScoreClient,
  formatFileSize,
  FORM_STATUS_CONFIG,
  parseRubricLevels,
  resolveGradeClient,
  REWARD_TYPE_CONFIG,
  type CriterionInfo,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';

interface SelfEvaluationPanelProps {
  form: EvaluationFormRecord | null;
  gradingScales: GradingScaleItem[];
  isSelfReviewLocked?: boolean;
  isPastSelfDeadline?: boolean;
  onRefresh: () => Promise<void>;
}

const SCORE_LEVEL_OPTIONS = [
  { value: 1, label: '1 sao — Chưa đạt (20%)' },
  { value: 2, label: '2 sao — Cần cải thiện (40%)' },
  { value: 3, label: '3 sao — Đạt chuẩn (60%)' },
  { value: 4, label: '4 sao — Tốt (80%)' },
  { value: 5, label: '5 sao — Xuất sắc (100%)' },
];

export default function SelfEvaluationPanel({
  form,
  gradingScales,
  isSelfReviewLocked = false,
  isPastSelfDeadline = false,
  onRefresh,
}: SelfEvaluationPanelProps) {
  const { message } = App.useApp();

  const [scoreDraft, setScoreDraft] = useState<Record<number, number | null>>(() => {
    if (!form) return {};
    const initial: Record<number, number | null> = {};
    for (const d of form.details) initial[d.id] = d.selfScore ?? null;
    return initial;
  });
  const [noteDraft, setNoteDraft] = useState<Record<number, string>>(() => {
    if (!form) return {};
    const initial: Record<number, string> = {};
    for (const d of form.details) initial[d.id] = d.note || '';
    return initial;
  });
  const [savingAction, setSavingAction] = useState<'DRAFT' | 'SUBMIT' | null>(null);

  // Evidence Modal State
  const [evidenceDetail, setEvidenceDetail] = useState<EvaluationDetailItem | null>(null);
  const [evidenceTab, setEvidenceTab] = useState<'FILE' | 'LINK'>('FILE');
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([]);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [evidenceDesc, setEvidenceDesc] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Rubric Guide Modal
  const [rubricCriterion, setRubricCriterion] = useState<CriterionInfo | null>(null);

  const draftWeightedTotal = useMemo(() => {
    if (!form) return null;
    return computeWeightedScoreClient(
      form.details.map((d) => ({
        score: scoreDraft[d.id] ?? null,
        weight: d.weight,
      }))
    );
  }, [form, scoreDraft]);

  const scoredCount = useMemo(() => {
    if (!form) return 0;
    return form.details.filter((d) => {
      const val = scoreDraft[d.id];
      return val !== null && val !== undefined && Number.isFinite(val);
    }).length;
  }, [form, scoreDraft]);

  const predictedScale = useMemo(
    () => resolveGradeClient(draftWeightedTotal, gradingScales),
    [draftWeightedTotal, gradingScales]
  );

  if (!form) {
    return null;
  }

  const totalCriteria = form.details.length;
  const statusMeta = FORM_STATUS_CONFIG[form.status] || {
    label: form.status,
    tagColor: 'default',
  };
  const showManagerResult = form.status === 'MANAGER_REVIEWED' || form.status === 'COMPLETED';

  const handleSaveSelfEvaluation = async (action: 'DRAFT' | 'SUBMIT') => {
    if (action === 'SUBMIT' && scoredCount < totalCriteria) {
      message.warning(`Vui lòng chấm đủ điểm cho toàn bộ ${totalCriteria} tiêu chí trước khi nộp phiếu!`);
      return;
    }

    setSavingAction(action);
    try {
      const payload = {
        action,
        details: form.details.map((d) => ({
          detailId: d.id,
          selfScore: scoreDraft[d.id] ?? null,
          note: noteDraft[d.id] ?? '',
        })),
      };

      const res = await fetch(`/api/evaluations/${form.id}/self-evaluate`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await onRefresh();
      } else {
        message.error(data.error || 'Lỗi lưu bản tự đánh giá');
      }
    } catch {
      message.error('Lỗi kết nối máy chủ khi lưu phiếu');
    } finally {
      setSavingAction(null);
    }
  };

  const handleOpenEvidenceModal = (detail: EvaluationDetailItem) => {
    setEvidenceDetail(detail);
    setEvidenceTab('FILE');
    setUploadFiles([]);
    setLinkTitle('');
    setLinkUrl('');
    setEvidenceDesc('');
  };

  const handleAddEvidence = async () => {
    if (!evidenceDetail) return;

    setUploadingEvidence(true);
    try {
      let res: Response;
      if (evidenceTab === 'FILE') {
        const rawFile = uploadFiles[0]?.originFileObj;
        if (!rawFile) {
          message.warning('Vui lòng chọn tệp tài liệu hoặc hình ảnh để tải lên!');
          setUploadingEvidence(false);
          return;
        }
        const fd = new FormData();
        fd.append('detailId', String(evidenceDetail.id));
        fd.append('file', rawFile);
        if (evidenceDesc.trim()) fd.append('description', evidenceDesc.trim());
        res = await fetch('/api/evaluations/evidences', {
          method: 'POST',
          body: fd,
        });
      } else {
        if (!linkUrl.trim()) {
          message.warning('Vui lòng nhập đường liên kết minh chứng (URL)!');
          setUploadingEvidence(false);
          return;
        }
        res = await fetch('/api/evaluations/evidences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            detailId: evidenceDetail.id,
            fileName: linkTitle.trim() || undefined,
            fileUrl: linkUrl.trim(),
            description: evidenceDesc.trim() || undefined,
          }),
        });
      }

      const data = await res.json();
      if (res.ok) {
        message.success(data.message || 'Đã đính kèm minh chứng!');
        setEvidenceDetail(null);
        await onRefresh();
      } else {
        message.error(data.error || 'Không thể đính kèm minh chứng');
      }
    } catch {
      message.error('Lỗi kết nối khi tải lên minh chứng');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleDeleteEvidence = async (evidenceId: number) => {
    try {
      const res = await fetch(`/api/evaluations/evidences/${evidenceId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok) {
        message.success('Đã xóa minh chứng');
        await onRefresh();
      } else {
        message.error(data.error || 'Không thể xóa minh chứng');
      }
    } catch {
      message.error('Lỗi kết nối khi xóa minh chứng');
    }
  };

  const columns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí đánh giá',
      key: 'criterion',
      width: 280,
      render: (_, record) => (
        <div className="space-y-1.5 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag
              color={
                record.criterion.category === 'KPI'
                  ? 'blue'
                  : record.criterion.category === 'NĂNG LỰC'
                  ? 'purple'
                  : 'gold'
              }
              className="m-0 text-[11px] font-bold"
            >
              {record.criterion.category}
            </Tag>
            <Button
              type="link"
              size="small"
              icon={<BookOpen className="w-3.5 h-3.5" />}
              onClick={() => setRubricCriterion(record.criterion)}
              className="p-0 h-auto text-xs font-medium"
            >
              Xem Rubric
            </Button>
          </div>
          <div className="font-bold text-slate-800 text-[13.5px] leading-snug">
            {record.criterion.name}
          </div>
          {record.criterion.description && (
            <div className="text-xs text-slate-600 text-justify [text-align-last:left] leading-relaxed">
              {record.criterion.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trọng số',
      dataIndex: 'weight',
      key: 'weight',
      width: 92,
      align: 'center',
      render: (w: number) => (
        <span className="tabular-nums font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
          {w}%
        </span>
      ),
    },
    {
      title: 'Tự đánh giá & Ghi chú',
      key: 'selfScore',
      width: 270,
      render: (_, record) => {
        const val = scoreDraft[record.id] ?? null;
        const weightedPts =
          val !== null ? Math.round(((val / 5) * record.weight) * 100) / 100 : null;
        return (
          <div className="space-y-2 text-left">
            <div className="flex items-center justify-between gap-2">
              <Select
                disabled={isSelfReviewLocked}
                value={val ?? undefined}
                placeholder="Chọn mức 1 - 5 sao"
                onChange={(nextVal) =>
                  setScoreDraft((prev) => ({ ...prev, [record.id]: nextVal }))
                }
                className="w-full"
                options={SCORE_LEVEL_OPTIONS}
              />
            </div>
            {weightedPts !== null && (
              <div className="text-xs text-blue-700 font-semibold tabular-nums flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                Quy đổi: {weightedPts} / {record.weight} điểm
              </div>
            )}
            <Input.TextArea
              disabled={isSelfReviewLocked}
              rows={2}
              value={noteDraft[record.id] || ''}
              onChange={(e) =>
                setNoteDraft((prev) => ({ ...prev, [record.id]: e.target.value }))
              }
              placeholder="Giải trình kết quả đạt được..."
              className="text-xs rounded-lg"
            />
          </div>
        );
      },
    },
    {
      title: 'Minh chứng công việc',
      key: 'evidences',
      width: 245,
      render: (_, record) => {
        const list = record.evidences || [];
        return (
          <div className="space-y-2 text-left min-w-0">
            {list.length === 0 ? (
              <div className="text-xs text-slate-500 italic">Chưa đính kèm minh chứng</div>
            ) : (
              <div className="space-y-1.5 min-w-0">
                {list.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 min-w-0 overflow-hidden"
                  >
                    <a
                      href={ev.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline min-w-0 flex-1 overflow-hidden"
                    >
                      {ev.fileType === 'FILE' ? (
                        <FileText className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                      ) : (
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      )}
                      <span className="truncate">{ev.fileName}</span>
                      {ev.fileSize ? (
                        <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                          ({formatFileSize(ev.fileSize)})
                        </span>
                      ) : null}
                    </a>
                    {!isSelfReviewLocked && (
                      <Tooltip title="Xóa minh chứng">
                        <Button
                          type="text"
                          size="small"
                          danger
                          className="shrink-0"
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          onClick={() => handleDeleteEvidence(ev.id)}
                        />
                      </Tooltip>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!isSelfReviewLocked && (
              <Button
                size="small"
                icon={<Paperclip className="w-3.5 h-3.5 text-indigo-600" />}
                onClick={() => handleOpenEvidenceModal(record)}
                className="rounded-lg text-xs font-medium border-indigo-200 text-indigo-700 bg-indigo-50/40"
              >
                Đính kèm file / link
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  if (showManagerResult) {
    columns.push({
      title: 'Điểm QL duyệt',
      key: 'managerScore',
      width: 120,
      align: 'center',
      render: (_, record) =>
        record.managerScore !== null && record.managerScore !== undefined ? (
          <div className="space-y-0.5">
            <Tag color="cyan" className="m-0 font-bold tabular-nums">
              {record.managerScore} / 5 sao
            </Tag>
            <div className="text-[11.5px] font-semibold text-slate-600 tabular-nums">
              {Math.round(((record.managerScore / 5) * record.weight) * 100) / 100} / {record.weight}đ
            </div>
          </div>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    });
  }

  return (
    <div className="glass-card p-6 rounded-2xl border border-indigo-200/80 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 m-0">
              Phiếu tự đánh giá cuối kỳ: {form.template?.name || 'Mẫu tiêu chuẩn'}
            </h3>
            <Tag color={statusMeta.tagColor} className="m-0 font-semibold rounded-full px-2.5">
              {statusMeta.label}
            </Tag>
          </div>
          <p className="text-xs text-slate-600 mt-1 m-0">
            Chọn mức đánh giá 1–5 sao theo Rubric cho từng tiêu chí và đính kèm tệp hoặc đường dẫn minh chứng trước hạn chót.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-center">
            <div className="text-[11px] font-semibold text-blue-700 uppercase">Điểm tự chấm (quy đổi 100)</div>
            <div className="text-lg font-black text-blue-800 tabular-nums">
              {draftWeightedTotal !== null ? `${draftWeightedTotal} / 100` : 'Chưa chấm'}
            </div>
          </div>

          {predictedScale && (
            <div className="px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
              <div className="text-[11px] font-semibold text-indigo-700 uppercase">Mức tham chiếu</div>
              <div className="text-lg font-black text-indigo-800 tabular-nums">
                Hạng {predictedScale.grade}
              </div>
            </div>
          )}
        </div>
      </div>

      {isSelfReviewLocked && (
        <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-600 shrink-0" />
          <span>
            {form.status === 'NOT_STARTED' || form.status === 'DRAFT'
              ? isPastSelfDeadline
                ? 'Đã quá hạn chót tự đánh giá nên biểu mẫu đang ở chế độ chỉ đọc.'
                : 'Kỳ đánh giá đã đóng, không thể chỉnh sửa.'
              : 'Bạn đã nộp phiếu tự đánh giá chính thức. Biểu mẫu đã khóa chỉnh sửa và chuyển lên cấp duyệt.'}
          </span>
        </div>
      )}

      {/* Approved KPI Baseline Reference (Phân hệ 4) */}
      <ApprovedGoalsReference goals={form.approvedGoals} />

      {/* Criteria Scoring Table */}
      <Table
        bordered
        rowKey="id"
        columns={columns}
        dataSource={form.details}
        pagination={false}
        scroll={{ x: 960 }}
        size="middle"
      />

      {/* Action Footer */}
      {!isSelfReviewLocked && (
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200/80">
          <div className="text-xs text-slate-600 tabular-nums">
            Đã chấm điểm: <strong className="text-slate-900">{scoredCount}/{totalCriteria}</strong> tiêu chí •
            Tổng trọng số mẫu phiếu: <strong className="text-slate-900">100%</strong>
          </div>

          <Space wrap>
            <Button
              icon={<Save className="w-4 h-4" />}
              loading={savingAction === 'DRAFT'}
              disabled={savingAction === 'SUBMIT'}
              onClick={() => handleSaveSelfEvaluation('DRAFT')}
              className="h-10 rounded-xl font-semibold"
            >
              Lưu nháp
            </Button>

            <Popconfirm
              title="Xác nhận nộp phiếu tự đánh giá?"
              description="Sau khi nộp, phiếu sẽ bị khóa chỉnh sửa và gửi cho Trưởng bộ phận chấm đối chiếu."
              okText="Xác nhận nộp"
              cancelText="Kiểm tra lại"
              onConfirm={() => handleSaveSelfEvaluation('SUBMIT')}
            >
              <Button
                type="primary"
                icon={<Send className="w-4 h-4" />}
                loading={savingAction === 'SUBMIT'}
                disabled={savingAction === 'DRAFT'}
                className="h-10 rounded-xl font-semibold bg-blue-600 shadow-sm"
              >
                Nộp phiếu chính thức
              </Button>
            </Popconfirm>
          </Space>
        </div>
      )}

      {/* Manager & Council Result Block */}
      {showManagerResult && (
        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/60 to-blue-50/40 border border-emerald-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Award className="w-5 h-5 text-emerald-600" />
              Kết quả đánh giá từ Trưởng bộ phận & Hội đồng Nhân sự
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {form.managerTotalScore !== null && (
                <Tag color="blue" className="m-0 font-bold tabular-nums px-3 py-0.5 text-xs">
                  Điểm QL chấm: {form.managerTotalScore}/100
                </Tag>
              )}
              {form.finalScore !== null && (
                <Tag color="emerald" className="m-0 font-bold tabular-nums px-3 py-0.5 text-xs">
                  {form.status === 'COMPLETED' ? 'Điểm chung cuộc:' : 'Điểm dự kiến:'} {form.finalScore}/100
                </Tag>
              )}
              {form.finalGrade && (
                <Tag color="purple" className="m-0 font-black px-3 py-0.5 text-xs">
                  Xếp loại {form.status === 'COMPLETED' ? 'chính thức' : 'dự kiến'}: Hạng {form.finalGrade}
                </Tag>
              )}
            </div>
          </div>

          {form.managerNote && (
            <div className="p-3 rounded-xl bg-white/90 border border-slate-200 text-xs text-slate-700 leading-relaxed">
              <div className="font-bold text-slate-900 mb-1">Nhận xét của Trưởng bộ phận:</div>
              <div className="whitespace-pre-line">{form.managerNote}</div>
            </div>
          )}

          {form.councilNote && (
            <div className="p-3 rounded-xl bg-white/90 border border-indigo-200 text-xs text-slate-700 leading-relaxed">
              <div className="font-bold text-indigo-900 mb-1">Ghi chú của Hội đồng Nhân sự:</div>
              <div className="whitespace-pre-line">{form.councilNote}</div>
            </div>
          )}

          {form.rewardProposals && form.rewardProposals.length > 0 && (
            <div className="p-3 rounded-xl bg-white/90 border border-slate-200 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">Đề xuất chế độ đãi ngộ:</div>
              <div className="flex flex-wrap gap-2">
                {form.rewardProposals.map((rp) => {
                  const cfg = REWARD_TYPE_CONFIG[rp.type as RewardType];
                  const approvalTag =
                    rp.status === 'APPROVED'
                      ? 'Đã duyệt'
                      : rp.status === 'REJECTED'
                      ? 'Không duyệt'
                      : 'Chờ Hội đồng';
                  return (
                    <div key={rp.id} className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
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
        </div>
      )}

      {/* Approval Audit Trail */}
      {form.approvalLogs && form.approvalLogs.length > 0 && (
        <div className="pt-2 space-y-2">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-500" />
            Lịch sử phê duyệt phiếu
          </div>
          <div className="space-y-1.5">
            {form.approvalLogs.map((log) => (
              <div
                key={log.id}
                className="text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="text-slate-700">
                  <strong className="text-slate-900">
                    {log.actor?.employee?.fullName || log.actor?.username || 'Hệ thống'}
                  </strong>
                  {log.comment ? ` — ${log.comment}` : ` (${log.action})`}
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {new Date(log.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Attach Evidence */}
      <Modal
        title={
          evidenceDetail
            ? `Đính kèm minh chứng: ${evidenceDetail.criterion.name}`
            : 'Đính kèm minh chứng'
        }
        open={Boolean(evidenceDetail)}
        onCancel={() => setEvidenceDetail(null)}
        onOk={handleAddEvidence}
        okText="Đính kèm"
        cancelText="Hủy"
        confirmLoading={uploadingEvidence}
        width={560}
      >
        <div className="space-y-4 mt-3">
          <Tabs
            activeKey={evidenceTab}
            onChange={(key) => setEvidenceTab(key as 'FILE' | 'LINK')}
            items={[
              {
                key: 'FILE',
                label: (
                  <span className="flex items-center gap-1.5">
                    <UploadCloud className="w-4 h-4" />
                    Tải tệp (.pdf, .docx, hình ảnh)
                  </span>
                ),
                children: (
                  <div className="space-y-3">
                    <Upload.Dragger
                      maxCount={1}
                      fileList={uploadFiles}
                      beforeUpload={() => false}
                      accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
                      onChange={({ fileList }) => setUploadFiles(fileList.slice(-1))}
                    >
                      <p className="ant-upload-drag-icon flex justify-center">
                        <UploadCloud className="w-8 h-8 text-blue-600" />
                      </p>
                      <p className="text-sm font-semibold text-slate-800">
                        Nhấp hoặc kéo thả tệp minh chứng vào đây
                      </p>
                      <p className="text-xs text-slate-500">
                        Hỗ trợ .pdf, .docx, .png, .jpg, .webp (tối đa 5 MB)
                      </p>
                    </Upload.Dragger>
                  </div>
                ),
              },
              {
                key: 'LINK',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Link2 className="w-4 h-4" />
                    Gắn liên kết URL
                  </span>
                ),
                children: (
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1">
                        Tên hiển thị tài liệu (tùy chọn)
                      </div>
                      <Input
                        value={linkTitle}
                        onChange={(e) => setLinkTitle(e.target.value)}
                        placeholder="Ví dụ: Báo cáo KPI Quý 4 trên Google Drive"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1">
                        Đường liên kết URL (*)
                      </div>
                      <Input
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                      />
                    </div>
                  </div>
                ),
              },
            ]}
          />

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1">
              Mô tả ngắn minh chứng (tùy chọn)
            </div>
            <Input
              value={evidenceDesc}
              onChange={(e) => setEvidenceDesc(e.target.value)}
              placeholder="Ghi chú bối cảnh hoặc kết quả liên quan trong minh chứng..."
            />
          </div>
        </div>
      </Modal>

      {/* Modal Rubric Quick Reference */}
      <Modal
        title={rubricCriterion ? `Hướng dẫn chấm điểm: ${rubricCriterion.name}` : 'Hướng dẫn Rubric'}
        open={Boolean(rubricCriterion)}
        onCancel={() => setRubricCriterion(null)}
        footer={
          <Button type="primary" onClick={() => setRubricCriterion(null)}>
            Đã hiểu
          </Button>
        }
        width={620}
      >
        {rubricCriterion && (
          <div className="space-y-2.5 mt-3">
            {parseRubricLevels(rubricCriterion.behaviorGuide).map((lvl) => (
              <div
                key={lvl.level}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                  <span>{lvl.label}</span>
                  <span className="tabular-nums text-blue-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {lvl.level} / 5 ({lvl.level * 20}%)
                  </span>
                </div>
                <div className="text-xs text-slate-700 leading-relaxed">{lvl.desc}</div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
