import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt, REWARD_PROPOSAL_LABELS, type RewardProposalType } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

// PUT: Duyệt hoặc từ chối hàng loạt danh sách Đề xuất Đãi ngộ (RewardProposals - US-04 - Mục 6.4)
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền phê duyệt danh sách đãi ngộ' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodId = parsePositiveInt(body?.periodId);
    const rawDecisions = Array.isArray(body?.decisions) ? body.decisions : [];

    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }
    if (rawDecisions.length === 0) {
      return NextResponse.json({ error: 'Vui lòng chọn ít nhất 1 đề xuất đãi ngộ để xử lý' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa sổ (CLOSED), không thể thay đổi quyết định đãi ngộ!' },
        { status: 403 }
      );
    }

    const parsedDecisions: Array<{ id: number; status: 'APPROVED' | 'REJECTED' }> = [];
    const seenProposalIds = new Set<number>();
    for (const item of rawDecisions) {
      const rpId = parsePositiveInt(item?.id);
      const nextStatus =
        item?.status === 'APPROVED' || item?.status === 'REJECTED' ? item.status : null;
      if (!rpId || !nextStatus) {
        return NextResponse.json({ error: 'Dữ liệu quyết định đề xuất đãi ngộ không hợp lệ' }, { status: 400 });
      }
      if (seenProposalIds.has(rpId)) {
        return NextResponse.json({ error: `Danh sách quyết định đãi ngộ bị trùng lặp mã #${rpId}` }, { status: 400 });
      }
      seenProposalIds.add(rpId);
      parsedDecisions.push({ id: rpId, status: nextStatus });
    }

    const ids = parsedDecisions.map((d) => d.id);
    const existingProposals = await prisma.rewardProposal.findMany({
      where: { id: { in: ids } },
      include: {
        form: { select: { id: true, periodId: true, status: true } },
      },
    });

    if (existingProposals.length !== ids.length) {
      return NextResponse.json({ error: 'Có đề xuất đãi ngộ không tồn tại trong hệ thống' }, { status: 404 });
    }
    if (existingProposals.some((p) => p.form.periodId !== periodId)) {
      return NextResponse.json(
        { error: 'Có đề xuất đãi ngộ không thuộc kỳ đánh giá đang chọn!' },
        { status: 400 }
      );
    }

    const proposalById = new Map(existingProposals.map((p) => [p.id, p]));
    const formLogsMap = new Map<
      number,
      { formStatus: string; changes: Array<{ label: string; before: string; after: string }> }
    >();

    for (const dec of parsedDecisions) {
      const existing = proposalById.get(dec.id);
      if (!existing) continue;
      const label = `Đề xuất ${REWARD_PROPOSAL_LABELS[existing.type as RewardProposalType] || existing.type}`;
      const entry = formLogsMap.get(existing.formId) || {
        formStatus: existing.form.status,
        changes: [],
      };
      entry.changes.push({
        label,
        before: existing.status,
        after: dec.status,
      });
      formLogsMap.set(existing.formId, entry);
    }

    const txOps: Prisma.PrismaPromise<unknown>[] = [
      ...parsedDecisions.map((dec) =>
        prisma.rewardProposal.update({
          where: { id: dec.id },
          data: { status: dec.status },
        })
      ),
      ...Array.from(formLogsMap.entries()).map(([formId, info]) =>
        prisma.approvalLog.create({
          data: {
            formId,
            periodId,
            action: 'REWARD_DECISION',
            actorId: session.userId,
            previousState: info.formStatus,
            newState: info.formStatus,
            comment: `Hội đồng HR xét duyệt đãi ngộ: ${info.changes.map((c) => `${c.label} (${c.before} → ${c.after})`).join('; ')}`,
            changes: info.changes as unknown as Prisma.InputJsonValue,
          },
        })
      ),
    ];

    await prisma.$transaction(txOps);

    const approvedCount = parsedDecisions.filter((d) => d.status === 'APPROVED').length;
    const rejectedCount = parsedDecisions.length - approvedCount;

    return NextResponse.json({
      message: `Đã xử lý ${parsedDecisions.length} đề xuất đãi ngộ (${approvedCount} chấp thuận, ${rejectedCount} từ chối)!`,
      approvedCount,
      rejectedCount,
    });
  } catch (error) {
    console.error('Error batch deciding reward proposals:', error);
    return NextResponse.json({ error: 'Lỗi duyệt danh sách đề xuất đãi ngộ' }, { status: 500 });
  }
}
