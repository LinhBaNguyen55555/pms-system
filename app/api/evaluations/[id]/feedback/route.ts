import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// POST: Nhân sự gửi ý kiến phản hồi hoặc khiếu nại (EvaluationFeedbacks) & thông báo mở phiên phúc khảo (US-08 - Mục 7.3)
export async function POST(
  request: NextRequest,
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

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (content.length < 10) {
      return NextResponse.json(
        { error: 'Vui lòng nhập lý do phản hồi hoặc khiếu nại cụ thể (tối thiểu 10 ký tự)!' },
        { status: 400 }
      );
    }
    if (content.length > 2000) {
      return NextResponse.json(
        { error: 'Nội dung phản hồi / khiếu nại không được vượt quá 2000 ký tự!' },
        { status: 400 }
      );
    }

    const hrEmployees = await prisma.employee.findMany({
      where: {
        isActive: true,
        id: { not: session.employeeId },
        user: { role: { name: 'HR' } },
      },
      select: { id: true },
    });

    const txResult = await prisma.$transaction(async (tx) => {
      // Khóa dòng EvaluationForm để tuần tự hóa đồng thời giữa confirm và gửi feedback (Issues 08 & 10)
      const locked = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "EvaluationForm" WHERE id = ${formId} FOR UPDATE
      `;
      if (locked.length === 0) {
        return { status: 404 as const, payload: { error: 'Không tìm thấy phiếu đánh giá' } };
      }

      const form = await tx.evaluationForm.findUnique({
        relationLoadStrategy: 'join',
        where: { id: formId },
        include: {
          period: true,
          feedbacks: { where: { status: 'PENDING' }, select: { id: true, status: true } },
          employee: {
            select: {
              id: true,
              code: true,
              fullName: true,
              managerId: true,
              department: { select: { name: true } },
            },
          },
        },
      });

      if (!form) {
        return { status: 404 as const, payload: { error: 'Không tìm thấy phiếu đánh giá' } };
      }

      if (form.employeeId !== session.employeeId) {
        return {
          status: 403 as const,
          payload: { error: 'Bạn chỉ có quyền gửi phản hồi hoặc khiếu nại cho phiếu đánh giá của chính mình!' },
        };
      }

      if (form.status !== 'COMPLETED') {
        return {
          status: 400 as const,
          payload: {
            error:
              'Chỉ có thể gửi phản hồi hoặc yêu cầu phúc khảo sau khi hội đồng nhân sự đã chốt kết quả chính thức!',
          },
        };
      }

      if (form.confirmedAt) {
        return {
          status: 400 as const,
          payload: {
            error: 'Bạn đã xác nhận đồng thuận kết quả kỳ đánh giá này nên không thể gửi khiếu nại mới!',
          },
        };
      }

      if (form.feedbacks.length > 0) {
        return {
          status: 400 as const,
          payload: {
            error:
              'Phiếu đánh giá này đang có yêu cầu phúc khảo chờ giải quyết, vui lòng theo dõi phản hồi trước khi gửi tiếp!',
          },
        };
      }

      const recipientIds = new Set<number>();
      if (form.employee.managerId && form.employee.managerId !== session.employeeId) {
        recipientIds.add(form.employee.managerId);
      }
      for (const hr of hrEmployees) {
        recipientIds.add(hr.id);
      }

      const excerpt = content.length > 220 ? `${content.slice(0, 220)}...` : content;
      const deptText = form.employee.department?.name ? ` - ${form.employee.department.name}` : '';

      const feedback = await tx.evaluationFeedback.create({
        data: {
          formId,
          employeeId: session.employeeId!,
          content,
          status: 'PENDING',
        },
      });

      await tx.approvalLog.create({
        data: {
          formId,
          periodId: form.periodId,
          action: 'APPEAL',
          actorId: session.userId,
          previousState: form.status,
          newState: form.status,
          comment: `Gửi ý kiến phản hồi / yêu cầu phúc khảo: ${content.length > 150 ? `${content.slice(0, 150)}...` : content}`,
          changes: [{ label: 'Phiên phúc khảo', before: 'Không có', after: 'PENDING' }],
        },
      });

      if (recipientIds.size > 0) {
        await tx.notification.createMany({
          data: Array.from(recipientIds).map((empId) => ({
            employeeId: empId,
            periodId: form.periodId,
            title: `Yêu cầu phúc khảo: ${form.employee.fullName} (${form.period.name})`,
            message: `${form.employee.fullName} (${form.employee.code}${deptText}) vừa gửi phản hồi / khiếu nại và đề nghị mở phiên phúc khảo kết quả đánh giá. Lý do: "${excerpt}"`,
            type: 'APPEAL',
            senderName: form.employee.fullName,
          })),
        });
      }

      return {
        status: 201 as const,
        payload: {
          message:
            'Đã ghi nhận phản hồi / khiếu nại và gửi thông báo mở phiên phúc khảo tới trưởng bộ phận cùng hội đồng nhân sự!',
          feedback,
          notifiedCount: recipientIds.size,
        },
      };
    });

    return NextResponse.json(txResult.payload, { status: txResult.status });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        {
          error:
            'Phiếu đánh giá này đang có yêu cầu phúc khảo chờ giải quyết, vui lòng theo dõi phản hồi trước khi gửi tiếp!',
        },
        { status: 409 }
      );
    }
    console.error('Error submitting evaluation feedback:', error);
    return NextResponse.json(
      { error: 'Lỗi khi gửi phản hồi hoặc yêu cầu phúc khảo' },
      { status: 500 }
    );
  }
}
