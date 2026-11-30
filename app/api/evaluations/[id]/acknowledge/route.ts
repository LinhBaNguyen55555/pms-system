import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST /api/evaluations/[id]/acknowledge — Nhân sự xác nhận đồng ý kết quả đánh giá chính thức
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const formId = parseInt(id, 10);
    if (isNaN(formId)) {
      return NextResponse.json({ error: 'ID phiếu đánh giá không hợp lệ' }, { status: 400 });
    }

    const form = await prisma.evaluationForm.findUnique({ where: { id: formId } });
    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }

    if (form.employeeId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn không thể xác nhận kết quả đánh giá thay cho người khác!' },
        { status: 403 }
      );
    }

    if (form.status !== 'COMPLETED' && form.status !== 'MANAGER_REVIEWED') {
      return NextResponse.json(
        { error: 'Phiếu đánh giá chưa có kết quả xét duyệt để xác nhận!' },
        { status: 400 }
      );
    }

    const existingConfirm = await prisma.approvalLog.findFirst({
      where: { formId, action: 'EMPLOYEE_CONFIRM', actorId: session.userId },
    });

    if (existingConfirm) {
      return NextResponse.json(
        { error: 'Bạn đã xác nhận kết quả đánh giá cho kỳ này rồi!' },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const note = body.comment ? String(body.comment).trim() : 'Nhân sự đã xác nhận đồng ý với kết quả đánh giá.';

    const log = await prisma.approvalLog.create({
      data: {
        formId,
        action: 'EMPLOYEE_CONFIRM',
        actorId: session.userId,
        previousState: form.status,
        newState: form.status,
        comment: note,
      },
    });

    return NextResponse.json({
      message: 'Đã xác nhận kết quả đánh giá thành công!',
      log,
    });
  } catch (error) {
    console.error('Error acknowledging evaluation:', error);
    return NextResponse.json({ error: 'Lỗi xác nhận kết quả đánh giá' }, { status: 500 });
  }
}
