import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  fetchFullEvaluationForm,
  getPeriodLocks,
  parsePositiveInt,
} from '@/lib/evaluation-utils';
import { attachApprovedGoalsToForms } from '@/lib/goal-utils';

// POST: Nhân sự xác nhận đồng thuận kết quả đánh giá chính thức (US-08 - Mục 7.3)
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json(
        { error: 'Chưa đăng nhập hoặc tài khoản chưa gắn hồ sơ nhân sự' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const formId = parsePositiveInt(id);
    if (!formId) {
      return NextResponse.json({ error: 'Mã phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const txError = await prisma.$transaction(async (tx) => {
      // Khóa dòng EvaluationForm để tuần tự hóa đồng thời giữa confirm và gửi phúc khảo (Issue 10)
      const locked = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "EvaluationForm" WHERE id = ${formId} FOR UPDATE
      `;
      if (locked.length === 0) {
        return { status: 404 as const, error: 'Không tìm thấy phiếu đánh giá' };
      }

      const form = await tx.evaluationForm.findUnique({
        relationLoadStrategy: 'join',
        where: { id: formId },
        include: {
          period: true,
          feedbacks: { where: { status: 'PENDING' }, select: { id: true, status: true } },
        },
      });

      if (!form) {
        return { status: 404 as const, error: 'Không tìm thấy phiếu đánh giá' };
      }

      if (form.employeeId !== session.employeeId) {
        return {
          status: 403 as const,
          error: 'Bạn chỉ có quyền xác nhận kết quả phiếu đánh giá của chính mình!',
        };
      }

      if (form.status !== 'COMPLETED') {
        return {
          status: 400 as const,
          error:
            'Chỉ có thể xác nhận đồng thuận sau khi hội đồng nhân sự đã phê duyệt kết quả chính thức!',
        };
      }

      if (form.feedbacks.length > 0) {
        return {
          status: 400 as const,
          error:
            'Phiếu đang có khiếu nại chờ xử lý phúc khảo, chưa thể xác nhận đồng thuận kết quả!',
        };
      }

      if (form.confirmedAt) {
        return {
          status: 400 as const,
          error: 'Bạn đã xác nhận đồng thuận kết quả kỳ đánh giá này trước đó rồi!',
        };
      }

      const confirmedTime = new Date();
      await tx.evaluationForm.update({
        where: { id: formId },
        data: { confirmedAt: confirmedTime },
      });

      await tx.approvalLog.create({
        data: {
          formId,
          periodId: form.periodId,
          action: 'EMPLOYEE_CONFIRM',
          actorId: session.userId,
          previousState: form.status,
          newState: form.status,
          comment: 'Nhân sự đã xác nhận đồng thuận kết quả đánh giá và xếp loại chung cuộc',
          changes: [{ label: 'Xác nhận kết quả', before: 'Chưa xác nhận', after: 'Đã đồng thuận' }],
        },
      });

      return { ok: true as const, employeeId: form.employeeId, periodId: form.periodId };
    });

    if ('error' in txError) {
      return NextResponse.json({ error: txError.error }, { status: txError.status });
    }

    const [updated, goalsStub] = await Promise.all([
      fetchFullEvaluationForm(formId),
      attachApprovedGoalsToForms([{ employeeId: txError.employeeId, periodId: txError.periodId }]),
    ]);

    if (!updated) {
      return NextResponse.json({ error: 'Không thể tải lại phiếu sau khi xác nhận' }, { status: 500 });
    }

    return NextResponse.json({
      message: 'Đã xác nhận đồng thuận kết quả đánh giá chính thức!',
      form: {
        ...updated,
        approvedGoals: goalsStub[0]?.approvedGoals || [],
        ...getPeriodLocks(updated.period, updated.status),
      },
    });
  } catch (error) {
    console.error('Error confirming evaluation result:', error);
    return NextResponse.json(
      { error: 'Lỗi khi xác nhận kết quả đánh giá' },
      { status: 500 }
    );
  }
}
