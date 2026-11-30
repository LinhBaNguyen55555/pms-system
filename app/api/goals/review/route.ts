import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST /api/goals/review — Trưởng bộ phận phê duyệt hoặc yêu cầu sửa KPI kèm lý do
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || (session.role !== 'MANAGER' && session.role !== 'HR')) {
      return NextResponse.json(
        { error: 'Chỉ Trưởng bộ phận hoặc Hội đồng Nhân sự mới có quyền phê duyệt KPI!' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { goalId, goalIds, employeeId, periodId, decision, reviewNote } = body;

    if (decision !== 'APPROVE' && decision !== 'REVISION_REQUESTED') {
      return NextResponse.json({ error: 'Quyết định duyệt KPI không hợp lệ!' }, { status: 400 });
    }

    if (decision === 'REVISION_REQUESTED' && (!reviewNote || !String(reviewNote).trim())) {
      return NextResponse.json(
        { error: 'Vui lòng nhập lý do yêu cầu nhân viên chỉnh sửa KPI!' },
        { status: 400 }
      );
    }

    type GoalWithEmp = { id: number; employeeId: number; employee: { id: number; managerId: number | null } };
    let targetGoals: GoalWithEmp[] = [];

    if (goalId) {
      const g = await prisma.employeeGoal.findUnique({
        where: { id: parseInt(String(goalId), 10) },
        select: { id: true, employeeId: true, employee: { select: { id: true, managerId: true } } },
      });
      if (g) targetGoals.push(g);
    } else if (Array.isArray(goalIds) && goalIds.length > 0) {
      targetGoals = await prisma.employeeGoal.findMany({
        where: { id: { in: goalIds.map((x: number) => Number(x)) } },
        select: { id: true, employeeId: true, employee: { select: { id: true, managerId: true } } },
      });
    } else if (employeeId && periodId) {
      targetGoals = await prisma.employeeGoal.findMany({
        where: {
          employeeId: parseInt(String(employeeId), 10),
          periodId: parseInt(String(periodId), 10),
          status: 'SUBMITTED',
        },
        select: { id: true, employeeId: true, employee: { select: { id: true, managerId: true } } },
      });
    }

    if (targetGoals.length === 0) {
      return NextResponse.json({ error: 'Không tìm thấy mục tiêu KPI cần xét duyệt!' }, { status: 404 });
    }

    // Kiểm tra phân quyền Trưởng bộ phận: chỉ duyệt cấp dưới có managerId === session.employeeId
    if (session.role === 'MANAGER') {
      const unauthorized = targetGoals.some(
        (g) => g.employeeId === session.employeeId || g.employee.managerId !== session.employeeId
      );
      if (unauthorized) {
        return NextResponse.json(
          { error: 'Bạn không có quyền phê duyệt KPI cho nhân viên không thuộc quản lý trực tiếp!' },
          { status: 403 }
        );
      }
    }

    const newStatus = decision === 'APPROVE' ? 'APPROVED' : 'REVISION_REQUESTED';

    await prisma.employeeGoal.updateMany({
      where: { id: { in: targetGoals.map((g) => g.id) } },
      data: {
        status: newStatus,
        reviewNote: reviewNote ? String(reviewNote).trim() : null,
        reviewedById: session.employeeId || null,
        reviewedAt: new Date(),
      },
    });

    return NextResponse.json({
      message:
        decision === 'APPROVE'
          ? `Đã phê duyệt ${targetGoals.length} mục tiêu KPI!`
          : `Đã gửi yêu cầu chỉnh sửa ${targetGoals.length} mục tiêu KPI kèm lý do!`,
      updatedCount: targetGoals.length,
      status: newStatus,
    });
  } catch (error) {
    console.error('Error reviewing goals:', error);
    return NextResponse.json({ error: 'Lỗi xét duyệt mục tiêu KPI' }, { status: 500 });
  }
}
