'use client';

import React, { useMemo, useState } from 'react';
import {
  App,
  Button,
  Checkbox,
  Drawer,
  Input,
  InputNumber,
  Rate,
  Select,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Info,
  Save,
  ShieldCheck,
} from 'lucide-react';
import ApprovedGoalsReference from '@/components/goals/ApprovedGoalsReference';
import {
  computeWeightedScoreClient,
  formatFileSize,
  FORM_STATUS_CONFIG,
  parseRubricLevels,
  resolveGradeClient,
  REWARD_TYPE_CONFIG,
  type EvaluationDetailItem,
  type EvaluationFormRecord,
  type GradingScaleItem,
  type RewardType,
} from './types';

interface CouncilHeadEvaluationDrawerProps {
  form: EvaluationFormRecord | null;
  gradingScales: GradingScaleItem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const ALL_REWARD_TYPES: RewardType[] = ['KHEN_THUONG', 'TANG_LUONG', 'DAO_TAO_LAI'];

function HeadDrawerBody({
  form,
  gradingScales,
  onClose,
  onSaved,
}: {
  form: EvaluationFormRecord;
  gradingScales: GradingScaleItem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { message } = App.useApp();

  const [detailScores, setDetailScores] = useState<Record<number, number | null>>(() => {
    const scoreMap: Record<number, number | null> = {};
    for (const d of form.details) {
      scoreMap[d.id] = d.managerScore ?? null;
    }
    return scoreMap;
  });
  const [councilNote, setCouncilNote] = useState(() => form.councilNote || form.managerNote || '');
  const [finalScoreOverride, setFinalScoreOverride] = useState<number | null>(
    () => form.finalScore ?? form.managerTotalScore ?? null
  );
  const [finalGradeOverride, setFinalGradeOverride] = useState<string>(
    () => form.finalGrade || ''
  );
  const [selectedRewards, setSelectedRewards] = useState<Partial<Record<RewardType, string>>>(() => {
    const rpMap: Partial<Record<RewardType, string>> = {};
    for (const rp of form.rewardProposals || []) {
      if (ALL_REWARD_TYPES.includes(rp.type as RewardType)) {
        rpMap[rp.type as RewardType] = rp.reason || '';
      }
    }
    return rpMap;
  });
  const [saving, setSaving] = useState<'DRAFT' | 'COMPLETE' | null>(null);

  const computedScore = useMemo(
    () =>
      computeWeightedScoreClient(
        form.details.map((d) => ({
          score: detailScores[d.id] ?? null,
          weight: d.weight,
        }))
      ),
    [form.details, detailScores]
  );

  const effectiveFinalScore = finalScoreOverride ?? computedScore;
  const predictedScale = useMemo(
    () => resolveGradeClient(effectiveFinalScore, gradingScales),
    [effectiveFinalScore, gradingScales]
  );

  const isPeriodClosed = form.period.status === 'CLOSED' || form.period.status === 'DRAFT';
  const missingCriterionCount = form.details.filter(
    (d) => detailScores[d.id] === null || detailScores[d.id] === undefined
  ).length;

  const handleCriterionScoreChange = (detailId: number, val: number) => {
    const nextScores = { ...detailScores, [detailId]: val > 0 ? val : null };
    setDetailScores(nextScores);
    const nextWeighted = computeWeightedScoreClient(
      form.details.map((d) => ({ score: nextScores[d.id] ?? null, weight: d.weight }))
    );
    setFinalScoreOverride(nextWeighted);
    const nextGrade = resolveGradeClient(nextWeighted, gradingScales);
    if (nextGrade) setFinalGradeOverride(nextGrade.grade);
  };

  const handleSubmit = async (action: 'DRAFT' | 'COMPLETE') => {
    if (action === 'COMPLETE') {
      if (missingCriterionCount > 0) {
        message.warning(
          `Vui lòng chấm đủ điểm cho tất cả tiêu chí (còn ${missingCriterionCount} tiêu chí)!`
        );
        return;
      }
      if (!councilNote.trim()) {
        message.warning('Vui lòng nhập nhận xét của hội đồng nhân sự cho trưởng bộ phận!');
        return;
      }
      for (const [rType, rReason] of Object.entries(selectedRewards)) {
        if (rReason !== undefined && !rReason.trim()) {
          message.warning(
            `Vui lòng nhập lý do cho đề xuất "${REWARD_TYPE_CONFIG[rType as RewardType].label}"!`
          );
          return;
        }
      }
    }

    setSaving(action);
    try {
      const rewardProposals = ALL_REWARD_TYPES.filter(
        (t) => selectedRewards[t] !== undefined
      ).map((t) => ({
        type: t,
        reason: (selectedRewards[t] || '').trim(),
      }));

      const res = await fetch(`/api/evaluations/${form.id}/council-evaluate`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          details: form.details.map((d) => ({
            detailId: d.id,
            score: detailScores[d.id] ?? null,
          })),
          managerNote: councilNote.trim(),
          councilNote: councilNote.trim(),
          finalScore: effectiveFinalScore,
          finalGrade: finalGradeOverride || predictedScale?.grade || undefined,
          rewardProposals,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        message.success(data.message);
        await onSaved();
        onClose();
      } else {
        message.error(data.error || 'Không thể lưu phiếu chấm điểm trưởng bộ phận');
      }
    } catch {
      message.error('Lỗi kết nối khi chấm điểm trưởng bộ phận');
    } finally {
      setSaving(null);
    }
  };

  const detailColumns: ColumnsType<EvaluationDetailItem> = [
    {
      title: 'Tiêu chí Rubric & Trọng số',
      key: 'criterion',
      width: 280,
      render: (_: unknown, d) => {
        const levels = parseRubricLevels(d.criterion.behaviorGuide);
        return (
          <div className="space-y-1 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-900 text-xs">{d.criterion.name}</span>
              <Tag color="geekblue" className="m-0 text-[10px] font-semibold">
                {d.criterion.category}
              </Tag>
              <Tag color="indigo" className="m-0 text-[10px] font-bold tabular-nums">
                {d.weight}%
              </Tag>
            </div>
            {d.criterion.description && (
              <div className="text-[11.5px] text-slate-600 text-justify [text-align-last:left]">
                {d.criterion.description}
              </div>
            )}
            <Tooltip
              title={
                <div className="space-y-1 text-xs">
                  {levels.map((lv) => (
                    <div key={lv.level}>
                      <strong>{lv.label}:</strong> {lv.desc}
                    </div>
                  ))}
                </div>
              }
            >
              <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 cursor-help">
                <Info className="w-3 h-3" />
                Xem thang đo 5 mức độ
              </span>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: 'Trưởng BP tự chấm',
      key: 'self',
      width: 190,
      align: 'center',
      render: (_: unknown, d) => (
        <div className="space-y-1">
          <div className="font-bold text-blue-700 text-xs tabular-nums">
            {d.selfScore !== null ? `${d.selfScore}/5 sao` : 'Chưa tự chấm'}
          </div>
          {d.note && (
            <div className="text-[11px] text-slate-600 text-left bg-slate-50 rounded p-1.5 border border-slate-200">
              {d.note}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Minh chứng',
      key: 'evidences',
      width: 170,
      render: (_: unknown, d) => {
        const list = d.evidences || [];
        if (list.length === 0) return <span className="text-xs text-slate-500">Không có</span>;
        return (
          <div className="space-y-1 text-left">
            {list.map((ev) => (
              <a
                key={ev.id}
                href={ev.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-blue-700 hover:underline truncate"
              >
                {ev.fileType === 'FILE' ? (
                  <FileText className="w-3 h-3 shrink-0" />
                ) : (
                  <ExternalLink className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">{ev.fileName}</span>
                {ev.fileSize ? (
                  <span className="text-[10px] text-slate-500">({formatFileSize(ev.fileSize)})</span>
                ) : null}
              </a>
            ))}
          </div>
        );
      },
    },
    {
      title: 'Hội đồng nhân sự chấm (1 - 5 sao)',
      key: 'councilScore',
      width: 225,
      align: 'center',
      render: (_: unknown, d) => {
        const currentScore = detailScores[d.id] ?? 0;
        return (
          <div className="flex flex-col items-center gap-1">
            <Rate
              disabled={isPeriodClosed}
              value={currentScore}
              onChange={(val) => handleCriterionScoreChange(d.id, val)}
            />
            <span className="text-xs font-bold text-indigo-700 tabular-nums">
              {currentScore > 0 ? `${currentScore}/5 sao` : 'Chưa chấm'}
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <ApprovedGoalsReference goals={form.approvedGoals} />

      <Table
        bordered
        rowKey="id"
        columns={detailColumns}
        dataSource={form.details}
        pagination={false}
        size="small"
        scroll={{ x: 860 }}
      />

      <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-indigo-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            Tổng hợp điểm số & Xếp loại trưởng bộ phận
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>
              Tự chấm:{' '}
              <strong className="tabular-nums text-blue-700">
                {form.selfTotalScore !== null ? `${form.selfTotalScore}/100` : '—'}
              </strong>
            </span>
            <span>
              Điểm quy đổi hội đồng:{' '}
              <strong className="tabular-nums text-indigo-700">
                {computedScore !== null ? `${computedScore}/100` : '—'}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1">
              Điểm chung cuộc (0 - 100)
            </div>
            <InputNumber
              disabled={isPeriodClosed}
              min={0}
              max={100}
              step={0.5}
              value={effectiveFinalScore ?? undefined}
              onChange={(val) => {
                const num = typeof val === 'number' && Number.isFinite(val) ? val : null;
                setFinalScoreOverride(num);
                const g = resolveGradeClient(num, gradingScales);
                if (g) setFinalGradeOverride(g.grade);
              }}
              className="w-full tabular-nums font-bold"
            />
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1">
              Xếp loại chính thức
            </div>
            <Select
              disabled={isPeriodClosed}
              value={finalGradeOverride || predictedScale?.grade || undefined}
              onChange={setFinalGradeOverride}
              placeholder="Chọn xếp loại"
              className="w-full"
              options={gradingScales.map((g) => ({
                value: g.grade,
                label: `Hạng ${g.grade} (${g.minScore} - ${g.maxScore})`,
              }))}
            />
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 mb-1">
            Nhận xét & Định hướng của hội đồng nhân sự (*)
          </div>
          <Input.TextArea
            disabled={isPeriodClosed}
            rows={3}
            value={councilNote}
            onChange={(e) => setCouncilNote(e.target.value)}
            placeholder="Nhận xét về năng lực điều hành phòng ban, kết quả KPI và định hướng kỳ tiếp theo..."
          />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-600" />
          Đề xuất chế độ đãi ngộ cho trưởng bộ phận (tùy chọn)
        </div>
        <div className="space-y-2.5">
          {ALL_REWARD_TYPES.map((rType) => {
            const cfg = REWARD_TYPE_CONFIG[rType];
            const checked = selectedRewards[rType] !== undefined;
            return (
              <div
                key={rType}
                className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
              >
                <Checkbox
                  disabled={isPeriodClosed}
                  checked={checked}
                  onChange={(e) => {
                    const isOn = e.target.checked;
                    setSelectedRewards((prev) => {
                      const next = { ...prev };
                      if (isOn) next[rType] = next[rType] ?? '';
                      else delete next[rType];
                      return next;
                    });
                  }}
                >
                  <span className="font-bold text-xs text-slate-900">{cfg.label}</span>
                  <span className="text-xs text-slate-500 ml-2">({cfg.hint})</span>
                </Checkbox>
                {checked && (
                  <Input
                    disabled={isPeriodClosed}
                    value={selectedRewards[rType] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedRewards((prev) => ({ ...prev, [rType]: val }));
                    }}
                    placeholder={`Nhập lý do đề xuất ${cfg.label.toLowerCase()}...`}
                    className="rounded-lg text-xs"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
        <Button size="middle" onClick={onClose} className="rounded-xl">
          Đóng
        </Button>
        {!isPeriodClosed && (
          <>
            <Button
              size="middle"
              icon={<Save className="w-4 h-4" />}
              loading={saving === 'DRAFT'}
              disabled={saving === 'COMPLETE'}
              onClick={() => handleSubmit('DRAFT')}
              className="rounded-xl font-semibold"
            >
              Lưu nháp bảng điểm
            </Button>
            <Button
              size="middle"
              type="primary"
              icon={<CheckCircle2 className="w-4 h-4" />}
              loading={saving === 'COMPLETE'}
              disabled={saving === 'DRAFT'}
              onClick={() => handleSubmit('COMPLETE')}
              className="rounded-xl bg-indigo-600 font-semibold"
            >
              Hoàn tất & Chốt xếp loại trưởng bộ phận
            </Button>
          </>
        )}
      </div>

      {form.approvalLogs && form.approvalLogs.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-500" />
            Nhật ký luân chuyển & Phê duyệt
          </div>
          <div className="space-y-1.5">
            {form.approvalLogs.map((log) => (
              <div
                key={log.id}
                className="text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2"
              >
                <span>
                  <strong>{log.actor?.employee?.fullName || log.actor?.username}</strong> —{' '}
                  {log.comment || log.action}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {new Date(log.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CouncilHeadEvaluationDrawer({
  form,
  gradingScales,
  onClose,
  onSaved,
}: CouncilHeadEvaluationDrawerProps) {
  const statusMeta = form
    ? FORM_STATUS_CONFIG[form.status] || { label: form.status, tagColor: 'default' }
    : null;

  return (
    <Drawer
      title={
        form ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
            <div>
              <div className="text-sm font-bold text-slate-900">
                Hội đồng chấm điểm trưởng bộ phận: {form.employee.fullName} ({form.employee.code})
              </div>
              <div className="text-xs font-normal text-slate-600">
                {form.employee.department?.name} • {form.employee.position?.name} • {form.period.name}
              </div>
            </div>
            {statusMeta && (
              <Tag color={statusMeta.tagColor} className="m-0 font-semibold rounded-full px-3">
                {statusMeta.label}
              </Tag>
            )}
          </div>
        ) : (
          'Chấm điểm cấp trưởng bộ phận'
        )
      }
      placement="right"
      size={1040}
      open={Boolean(form)}
      onClose={onClose}
    >
      {form && (
        <HeadDrawerBody
          key={`${form.id}-${form.updatedAt}`}
          form={form}
          gradingScales={gradingScales}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Drawer>
  );
}
