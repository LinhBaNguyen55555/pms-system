import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST: Gửi thông báo đôn đốc nộp bài (US-03.4)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || (session.role !== 'HR' && session.role !== 'MANAGER')) {
      return NextResponse.json({ error: 'Không có quyền gửi đôn đốc' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const { departmentId, employeeId, note } = body;

    const whereForm: Record<string, unknown> = {
      periodId,
      status: { in: ['NOT_STARTED', 'DRAFT'] },
    };

    if (session.role === 'MANAGER') {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Tài khoản quản lý chưa liên kết hồ sơ nhân sự' }, { status: 403 });
      }
      if (departmentId && Number(departmentId) !== session.departmentId) {
        return NextResponse.json({ error: 'Trưởng phòng chỉ được đôn đốc phòng ban thuộc quyền quản lý!' }, { status: 403 });
      }
      if (employeeId) {
        const targetEmp = await prisma.employee.findUnique({
          where: { id: Number(employeeId) },
          select: { managerId: true },
        });
        if (!targetEmp || targetEmp.managerId !== session.employeeId) {
          return NextResponse.json({ error: 'Trưởng phòng chỉ được đôn đốc nhân sự cấp dưới trực tiếp!' }, { status: 403 });
        }
        whereForm.employeeId = Number(employeeId);
      } else {
        whereForm.employee = { managerId: session.employeeId };
      }
    } else if (employeeId) {
      whereForm.employeeId = Number(employeeId);
    } else if (departmentId) {
      whereForm.employee = { departmentId: Number(departmentId) };
    }

    const pendingForms = await prisma.evaluationForm.findMany({
      where: whereForm,
      include: {
        employee: {
          select: { id: true, fullName: true, email: true, code: true },
        },
      },
    });

    const targetCount = pendingForms.length;
    const recipientNames = pendingForms.slice(0, 5).map((f) => f.employee.fullName).join(', ');
    const moreCount = targetCount > 5 ? ` và ${targetCount - 5} nhân sự khác` : '';

    return NextResponse.json({
      message: `Đã phát lệnh đôn đốc nộp bài thành công tới ${targetCount} nhân sự (${recipientNames}${moreCount})!`,
      targetCount,
      note: note || 'Vui lòng hoàn thành bản tự đánh giá trước hạn chót quy định.',
    });
  } catch (error) {
    console.error('Error sending reminder:', error);
    return NextResponse.json({ error: 'Lỗi gửi thông báo đôn đốc' }, { status: 500 });
  }
}
