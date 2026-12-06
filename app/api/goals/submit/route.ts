import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { EMPLOYEE_GOAL_INCLUDE, getGoalPeriodState, serializeGoal } from '@/lib/goal-utils';

// POST: Nhân viên gửi danh sách mục tiêu KPI đầu kỳ lên Trưởng bộ phận phê duyệt (US-07)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const periodId = parsePositiveInt(body?.periodId as string | number | null | undefined);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const [period, employee, goals] = await Promise.all([
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
      prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { id: true, code: true, fullName: true, managerId: true },
      }),
      prisma.employeeGoal.findMany({
        where: { employeeId: session.employeeId, periodId },
        orderBy: { id: 'asc' },
      }),
    ]);

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ nhân sự' }, { status: 404 });
    }

    const lockState = getGoalPeriodState(period);
    if (lockState.isGoalLocked) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã đóng hoặc đã hết hạn nộp mục tiêu KPI đầu kỳ!' },
        { status: 403 }
      );
    }

    if (!employee.managerId) {
      return NextResponse.json(
        { error: 'Bạn chưa được gán người quản lý trực tiếp để gửi phê duyệt mục tiêu KPI!' },
        { status: 400 }
      );
    }

    if (goals.length === 0) {
      return NextResponse.json(
        { error: 'Vui lòng tạo ít nhất 1 mục tiêu KPI trước khi gửi phê duyệt!' },
        { status: 400 }
      );
    }

    const pendingGoals = goals.filter(
      (g) => g.status === 'DRAFT' || g.status === 'REVISION_REQUESTED'
    );
    if (pendingGoals.length === 0) {
      return NextResponse.json(
        { error: 'Không có mục tiêu mới hoặc mục tiêu cần sửa để gửi phê duyệt!' },
        { status: 400 }
      );
    }

    const totalWeight =
      Math.round(goals.reduce((sum, g) => sum + Number(g.weight), 0) * 100) / 100;
    if (Math.abs(totalWeight - 100) > 0.01) {
      return NextResponse.json(
        {
          error: `Tổng tỷ trọng toàn bộ mục tiêu KPI trong kỳ phải bằng đúng 100% trước khi gửi duyệt (hiện tại: ${totalWeight}%).`,
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const pendingIds = pendingGoals.map((g) => g.id);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.employeeGoal.updateMany({
        where: { id: { in: pendingIds } },
        data: {
          status: 'SUBMITTED',
          submittedAt: now,
          reviewNote: null,
        },
      });

      await tx.notification.create({
        data: {
          employeeId: employee.managerId!,
          periodId,
          type: 'GOAL_SUBMITTED',
          title: `Nhân sự gửi đăng ký mục tiêu KPI đầu kỳ (${employee.fullName})`,
          message: `${employee.fullName} (${employee.code}) vừa gửi ${pendingIds.length} mục tiêu KPI (tổng tỷ trọng 100%) trong kỳ "${period.name}" để bạn rà soát và phê duyệt.`,
          senderName: employee.fullName,
        },
      });

      return tx.employeeGoal.findMany({
        where: { employeeId: session.employeeId!, periodId },
        include: EMPLOYEE_GOAL_INCLUDE,
        orderBy: { id: 'asc' },
      });
    });

    return NextResponse.json({
      message: `Đã gửi ${pendingIds.length} mục tiêu KPI lên trưởng bộ phận phê duyệt!`,
      goals: updated.map(serializeGoal),
    });
  } catch (error) {
    console.error('Error submitting employee goals:', error);
    return NextResponse.json({ error: 'Lỗi gửi danh sách mục tiêu KPI' }, { status: 500 });
  }
}
