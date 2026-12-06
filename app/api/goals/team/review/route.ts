import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { EMPLOYEE_GOAL_INCLUDE, executeManagerGoalReview } from '@/lib/goal-utils';

// POST: Trưởng bộ phận Phê duyệt hoặc Yêu cầu sửa lại bộ mục tiêu KPI đang chờ duyệt của 1 nhân viên (US-05)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }
    if (session.role !== 'MANAGER' && session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận mới có quyền phê duyệt KPI nhân sự!' },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }
    const employeeId = parsePositiveInt(body?.employeeId as string | number | null | undefined);
    const periodId = parsePositiveInt(body?.periodId as string | number | null | undefined);
    const action = body?.action;

    if (!employeeId || !periodId) {
      return NextResponse.json({ error: 'Thiếu mã nhân viên hoặc mã kỳ đánh giá hợp lệ' }, { status: 400 });
    }
    if (action !== 'APPROVE' && action !== 'REQUEST_REVISION') {
      return NextResponse.json({ error: 'Thao tác xử lý KPI không hợp lệ' }, { status: 400 });
    }

    const subordinate = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, managerId: true },
    });
    if (!subordinate) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ nhân viên' }, { status: 404 });
    }
    if (subordinate.managerId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn chỉ được phép phê duyệt KPI cho nhân sự trực thuộc quản lý của mình!' },
        { status: 403 }
      );
    }

    const submittedGoals = await prisma.employeeGoal.findMany({
      where: {
        employeeId,
        periodId,
        status: 'SUBMITTED',
      },
      include: EMPLOYEE_GOAL_INCLUDE,
      orderBy: { id: 'asc' },
    });

    if (submittedGoals.length === 0) {
      return NextResponse.json(
        { error: 'Nhân viên này không có mục tiêu KPI nào đang ở trạng thái chờ phê duyệt!' },
        { status: 400 }
      );
    }

    const reviewNote = typeof body?.reviewNote === 'string' ? body.reviewNote : '';
    const result = await executeManagerGoalReview({
      goals: submittedGoals,
      managerEmployeeId: session.employeeId,
      managerName: session.fullName || session.username,
      action,
      reviewNote,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      message: result.message,
      goals: result.updatedGoals,
    });
  } catch (error) {
    console.error('Error reviewing team employee goals:', error);
    return NextResponse.json({ error: 'Lỗi xử lý phê duyệt bộ KPI nhân viên' }, { status: 500 });
  }
}
