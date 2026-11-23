import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  EDITABLE_STATUSES,
  goalFieldsSchema,
  requireEmployee,
  assertGoalWindowOpen,
  assertDueDateInPeriod,
  parseIdParam,
  serializeGoal,
  readJson,
  goalErrorResponse,
} from '@/lib/goals';

/**
 * BR-03: chỉ chủ sở hữu, ở trạng thái DRAFT / REVISION_REQUESTED.
 * BR-07: APPROVED bị khóa hoàn toàn.
 * BR-01: kỳ đang mở và chưa quá hạn đăng ký.
 */
async function loadOwnEditableGoal(rawId: string, employeeId: number) {
  const goal = await prisma.employeeGoal.findUnique({
    where: { id: parseIdParam(rawId) },
    include: { period: true },
  });
  if (!goal) throw new GoalError(404, 'Không tìm thấy mục tiêu KPI');
  if (goal.employeeId !== employeeId) {
    throw new GoalError(403, 'Bạn chỉ được thao tác trên mục tiêu KPI của chính mình');
  }
  if (goal.status === 'APPROVED') {
    throw new GoalError(409, 'Mục tiêu đã được phê duyệt và bị khóa, không thể sửa hoặc xóa');
  }
  if (!EDITABLE_STATUSES.includes(goal.status)) {
    throw new GoalError(409, 'Mục tiêu đang chờ duyệt, không thể sửa hoặc xóa');
  }
  assertGoalWindowOpen(goal.period);
  return goal;
}

// PUT: Sửa mục tiêu KPI (không cho đổi kỳ). Giữ nguyên reviewNote để nhân viên còn đối chiếu lý do.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const me = await requireEmployee();
    const { id } = await params;
    const goal = await loadOwnEditableGoal(id, me.employeeId);
    const data = goalFieldsSchema.parse(await readJson(request));
    assertDueDateInPeriod(data.dueDate, goal.period); // BR-02

    // Điều kiện trạng thái đặt trong where để chống ghi đè khi trạng thái vừa bị đổi
    const { count } = await prisma.employeeGoal.updateMany({
      where: { id: goal.id, employeeId: me.employeeId, status: { in: EDITABLE_STATUSES } },
      data: {
        title: data.title,
        description: data.description || null,
        expectedOutput: data.expectedOutput,
        weight: data.weight,
        dueDate: data.dueDate,
      },
    });
    if (count === 0) throw new GoalError(409, 'Trạng thái mục tiêu vừa thay đổi, vui lòng tải lại trang');

    const updated = await prisma.employeeGoal.findUnique({ where: { id: goal.id } });
    return NextResponse.json({
      message: 'Cập nhật mục tiêu KPI thành công',
      goal: updated ? serializeGoal(updated) : null,
    });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi cập nhật mục tiêu KPI');
  }
}

// DELETE: Xóa mục tiêu KPI
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const me = await requireEmployee();
    const { id } = await params;
    const goal = await loadOwnEditableGoal(id, me.employeeId);

    const { count } = await prisma.employeeGoal.deleteMany({
      where: { id: goal.id, employeeId: me.employeeId, status: { in: EDITABLE_STATUSES } },
    });
    if (count === 0) throw new GoalError(409, 'Trạng thái mục tiêu vừa thay đổi, vui lòng tải lại trang');

    return NextResponse.json({ message: 'Đã xóa mục tiêu KPI' });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi xóa mục tiêu KPI');
  }
}
