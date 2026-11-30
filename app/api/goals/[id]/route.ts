import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// PUT /api/goals/[id] — Cập nhật mục tiêu KPI (chỉ khi DRAFT hoặc REVISION_REQUESTED)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const goalId = parseInt(id, 10);
    if (isNaN(goalId)) {
      return NextResponse.json({ error: 'ID mục tiêu không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.employeeGoal.findUnique({
      where: { id: goalId },
      include: { period: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy mục tiêu KPI' }, { status: 404 });
    }

    if (existing.employeeId !== session.employeeId) {
      return NextResponse.json(
        { error: 'Bạn không có quyền chỉnh sửa mục tiêu KPI của người khác!' },
        { status: 403 }
      );
    }

    if (existing.period.status === 'CLOSED') {
      return NextResponse.json({ error: 'Kỳ đánh giá đã đóng, không thể chỉnh sửa!' }, { status: 403 });
    }

    if (existing.status !== 'DRAFT' && existing.status !== 'REVISION_REQUESTED') {
      return NextResponse.json(
        { error: 'Mục tiêu đã gửi duyệt hoặc đã phê duyệt, không thể chỉnh sửa!' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { title, description, expectedOutput, weight, dueDate } = body;

    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: 'Tên mục tiêu KPI không được để trống!' }, { status: 400 });
    }
    if (!expectedOutput || !String(expectedOutput).trim()) {
      return NextResponse.json({ error: 'Kết quả đầu ra kỳ vọng không được để trống!' }, { status: 400 });
    }

    const parsedWeight = parseFloat(String(weight));
    if (isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > 100) {
      return NextResponse.json({ error: 'Trọng số KPI phải lớn hơn 0% và <= 100%!' }, { status: 400 });
    }

    const siblingGoals = await prisma.employeeGoal.findMany({
      where: {
        employeeId: session.employeeId,
        periodId: existing.periodId,
        NOT: { id: goalId },
      },
      select: { weight: true },
    });
    const otherWeight = siblingGoals.reduce((sum, g) => sum + Number(g.weight), 0);
    if (otherWeight + parsedWeight > 100.01) {
      return NextResponse.json(
        {
          error: `Tổng trọng số KPI trong kỳ vượt quá 100%! Các mục tiêu khác đã chiếm ${otherWeight.toFixed(1)}%.`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.employeeGoal.update({
      where: { id: goalId },
      data: {
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        expectedOutput: String(expectedOutput).trim(),
        weight: parsedWeight,
        dueDate: dueDate ? new Date(dueDate) : existing.dueDate,
      },
      include: {
        period: true,
        reviewedBy: { select: { id: true, code: true, fullName: true } },
      },
    });

    return NextResponse.json({
      message: 'Cập nhật mục tiêu KPI thành công!',
      goal: { ...updated, weight: Number(updated.weight) },
    });
  } catch (error) {
    console.error('Error updating goal:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật mục tiêu KPI' }, { status: 500 });
  }
}

// DELETE /api/goals/[id] — Xóa mục tiêu KPI (chỉ khi DRAFT hoặc REVISION_REQUESTED)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const goalId = parseInt(id, 10);
    if (isNaN(goalId)) {
      return NextResponse.json({ error: 'ID mục tiêu không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.employeeGoal.findUnique({ where: { id: goalId } });
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy mục tiêu KPI' }, { status: 404 });
    }

    if (existing.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Không có quyền xóa mục tiêu của người khác!' }, { status: 403 });
    }

    if (existing.status !== 'DRAFT' && existing.status !== 'REVISION_REQUESTED') {
      return NextResponse.json(
        { error: 'Chỉ có thể xóa mục tiêu ở trạng thái Nháp hoặc Yêu cầu sửa!' },
        { status: 403 }
      );
    }

    await prisma.employeeGoal.delete({ where: { id: goalId } });

    return NextResponse.json({ message: 'Đã xóa mục tiêu KPI!' });
  } catch (error) {
    console.error('Error deleting goal:', error);
    return NextResponse.json({ error: 'Lỗi xóa mục tiêu KPI' }, { status: 500 });
  }
}
