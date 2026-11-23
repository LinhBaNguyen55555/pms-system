import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  GoalError,
  createGoalSchema,
  periodIdSchema,
  requireEmployee,
  findPeriodOrThrow,
  assertGoalWindowOpen,
  assertDueDateInPeriod,
  getGoalDeadline,
  isGoalWindowOpen,
  sumWeights,
  serializeGoal,
  readJson,
  goalErrorResponse,
} from '@/lib/goals';

// GET: Danh sách mục tiêu KPI của tôi trong kỳ + tổng trọng số + hạn đăng ký
export async function GET(request: NextRequest) {
  try {
    const me = await requireEmployee();
    const rawPeriodId = new URL(request.url).searchParams.get('periodId');
    if (!rawPeriodId) throw new GoalError(400, 'Vui lòng chọn kỳ đánh giá (periodId)');
    const periodId = periodIdSchema.parse(rawPeriodId);
    const period = await findPeriodOrThrow(periodId);

    const [goals, employee] = await Promise.all([
      prisma.employeeGoal.findMany({
        where: { employeeId: me.employeeId, periodId },
        include: { reviewedBy: { select: { id: true, fullName: true, code: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.employee.findUnique({
        where: { id: me.employeeId },
        select: { manager: { select: { id: true, fullName: true, code: true } } },
      }),
    ]);

    return NextResponse.json({
      goals: goals.map(serializeGoal),
      totalWeight: sumWeights(goals),
      period: {
        id: period.id,
        name: period.name,
        startDate: period.startDate,
        endDate: period.endDate,
        status: period.status,
      },
      goalDeadline: getGoalDeadline(period),
      isOpen: isGoalWindowOpen(period),
      // BR-05: người duyệt là quản lý trực tiếp, không có thì Hội đồng Nhân sự
      approver: employee?.manager
        ? { type: 'MANAGER', ...employee.manager }
        : { type: 'HR', fullName: 'Hội đồng Nhân sự & Đánh giá' },
    });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi tải danh sách mục tiêu KPI');
  }
}

// POST: Tạo mục tiêu KPI mới (trạng thái DRAFT)
export async function POST(request: NextRequest) {
  try {
    const me = await requireEmployee();
    const data = createGoalSchema.parse(await readJson(request));

    const period = await findPeriodOrThrow(data.periodId);
    assertGoalWindowOpen(period); // BR-01
    assertDueDateInPeriod(data.dueDate, period); // BR-02

    const goal = await prisma.employeeGoal.create({
      data: {
        employeeId: me.employeeId,
        periodId: data.periodId,
        title: data.title,
        description: data.description || null,
        expectedOutput: data.expectedOutput,
        weight: data.weight,
        dueDate: data.dueDate,
        status: 'DRAFT',
      },
    });

    return NextResponse.json({ message: 'Đã thêm mục tiêu KPI (bản nháp)', goal: serializeGoal(goal) });
  } catch (error) {
    return goalErrorResponse(error, 'Lỗi tạo mục tiêu KPI');
  }
}
