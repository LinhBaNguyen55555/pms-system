import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// POST: Gửi thông báo đôn đốc nộp bài có lưu vết Notification vào CSDL (US-03.4)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json({ error: 'Không có quyền gửi đôn đốc' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({
      where: { id: periodId },
      select: { id: true, name: true, status: true, selfReviewDeadline: true },
    });

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa dữ liệu chỉ đọc (Read-only), không thể gửi thông báo đôn đốc!' },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawDeptId = body.departmentId;
    const rawEmpId = body.employeeId;
    const note = body.note;

    let departmentId: number | null = null;
    if (rawDeptId !== undefined && rawDeptId !== null && rawDeptId !== '') {
      departmentId = parsePositiveInt(rawDeptId as string | number);
      if (!departmentId) {
        return NextResponse.json({ error: 'Mã phòng ban không hợp lệ' }, { status: 400 });
      }
    }

    let employeeId: number | null = null;
    if (rawEmpId !== undefined && rawEmpId !== null && rawEmpId !== '') {
      employeeId = parsePositiveInt(rawEmpId as string | number);
      if (!employeeId) {
        return NextResponse.json({ error: 'Mã nhân sự không hợp lệ' }, { status: 400 });
      }
    }

    const employeeFilter: Record<string, unknown> = { isActive: true };

    if (session.role === 'MANAGER') {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Tài khoản quản lý chưa liên kết hồ sơ nhân sự' }, { status: 403 });
      }
      if (departmentId !== null && departmentId !== session.departmentId) {
        return NextResponse.json({ error: 'Trưởng phòng chỉ được đôn đốc phòng ban thuộc quyền quản lý!' }, { status: 403 });
      }
      if (employeeId !== null) {
        const targetEmp = await prisma.employee.findUnique({
          where: { id: employeeId },
          select: { managerId: true },
        });
        if (!targetEmp || targetEmp.managerId !== session.employeeId) {
          return NextResponse.json({ error: 'Trưởng phòng chỉ được đôn đốc nhân sự cấp dưới trực tiếp!' }, { status: 403 });
        }
      } else {
        employeeFilter.managerId = session.employeeId;
      }
    } else if (departmentId !== null) {
      employeeFilter.departmentId = departmentId;
    }

    const whereForm: Record<string, unknown> = {
      periodId,
      status: { in: ['NOT_STARTED', 'DRAFT'] },
      employee: employeeFilter,
    };

    if (employeeId !== null) {
      whereForm.employeeId = employeeId;
    }

    const pendingForms = await prisma.evaluationForm.findMany({
      where: whereForm,
      include: {
        employee: {
          select: { id: true, fullName: true, email: true, code: true },
        },
      },
    });

    const reminderNote =
      typeof note === 'string' && note.trim()
        ? note.trim()
        : `Vui lòng hoàn thành bản tự đánh giá cho kỳ "${period.name}" trước hạn ${new Date(period.selfReviewDeadline).toLocaleDateString('vi-VN')}.`;

    const targetCount = pendingForms.length;

    if (targetCount > 0) {
      await prisma.notification.createMany({
        data: pendingForms.map((f) => ({
          employeeId: f.employee.id,
          periodId: period.id,
          title: `Đôn đốc tự đánh giá: ${period.name}`,
          message: reminderNote,
          type: 'REMINDER',
          senderName: session.fullName || session.username,
        })),
      });
    }

    const recipientNames = pendingForms.slice(0, 5).map((f) => f.employee.fullName).join(', ');
    const moreCount = targetCount > 5 ? ` và ${targetCount - 5} nhân sự khác` : '';

    return NextResponse.json({
      message:
        targetCount > 0
          ? `Đã lưu và phát lệnh đôn đốc nộp bài tới ${targetCount} nhân sự (${recipientNames}${moreCount})!`
          : 'Không có nhân sự nào chưa nộp bài trong phạm vi đã chọn!',
      targetCount,
      note: reminderNote,
    });
  } catch (error) {
    console.error('Error sending reminder:', error);
    return NextResponse.json({ error: 'Lỗi gửi thông báo đôn đốc' }, { status: 500 });
  }
}
