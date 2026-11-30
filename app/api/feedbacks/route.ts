import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// GET /api/feedbacks?periodId=...&status=...
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const statusParam = searchParams.get('status');

    const where: Record<string, unknown> = {};
    if (statusParam && statusParam !== 'ALL') {
      where.status = statusParam;
    }

    if (periodIdParam && periodIdParam !== 'all') {
      const pid = parseInt(periodIdParam, 10);
      if (!isNaN(pid)) {
        where.form = { periodId: pid };
      }
    }

    if (session.role === 'EMPLOYEE') {
      where.employeeId = session.employeeId;
    } else if (session.role === 'MANAGER') {
      where.OR = [
        { employeeId: session.employeeId },
        { employee: { managerId: session.employeeId } },
      ];
    }

    const feedbacks = await prisma.evaluationFeedback.findMany({
      where,
      include: {
        employee: {
          include: {
            department: true,
            position: true,
          },
        },
        form: {
          include: {
            period: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ feedbacks });
  } catch (error) {
    console.error('Error fetching evaluation feedbacks:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phản hồi' }, { status: 500 });
  }
}

// POST /api/feedbacks — Nhân viên gửi phản hồi / kiến nghị kết quả đánh giá
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const body = await request.json();
    const formId = parseInt(String(body.formId), 10);
    const content = String(body.content || '').trim();

    if (isNaN(formId)) {
      return NextResponse.json({ error: 'ID phiếu đánh giá không hợp lệ' }, { status: 400 });
    }
    if (!content) {
      return NextResponse.json({ error: 'Vui lòng nhập nội dung phản hồi hoặc kiến nghị!' }, { status: 400 });
    }

    const form = await prisma.evaluationForm.findUnique({ where: { id: formId } });
    if (!form) {
      return NextResponse.json({ error: 'Không tìm thấy phiếu đánh giá' }, { status: 404 });
    }
    if (form.employeeId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn không thể gửi phản hồi cho phiếu đánh giá của người khác!' },
        { status: 403 }
      );
    }
    if (form.status !== 'COMPLETED' && form.status !== 'MANAGER_REVIEWED') {
      return NextResponse.json(
        { error: 'Chỉ có thể gửi phản hồi sau khi có kết quả chấm điểm từ Quản lý hoặc Hội đồng!' },
        { status: 400 }
      );
    }

    const feedback = await prisma.$transaction(async (tx) => {
      const created = await tx.evaluationFeedback.create({
        data: {
          formId,
          employeeId: session.employeeId!,
          content,
          status: 'PENDING',
        },
        include: {
          employee: { include: { department: true, position: true } },
          form: { include: { period: true } },
        },
      });

      await tx.approvalLog.create({
        data: {
          formId,
          action: 'APPEAL',
          actorId: session.userId,
          previousState: form.status,
          newState: form.status,
          comment: `Nhân sự gửi phản hồi kết quả: "${content}"`,
        },
      });

      return created;
    });

    return NextResponse.json(
      { message: 'Đã gửi phản hồi kết quả lên Hội đồng & Quản lý!', feedback },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating evaluation feedback:', error);
    return NextResponse.json({ error: 'Lỗi gửi phản hồi kết quả' }, { status: 500 });
  }
}
