import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import {
  EMPLOYEE_GOAL_INCLUDE,
  getGoalPeriodState,
  resolveTargetPeriod,
  serializeGoal,
  summarizeGoals,
  validateGoalPayload,
} from '@/lib/goal-utils';

// GET: Danh sách mục tiêu KPI đầu kỳ của nhân sự đang đăng nhập (US-07)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

    const [periods, resolved] = await Promise.all([
      prisma.appraisalPeriod.findMany({ orderBy: { startDate: 'desc' } }),
      resolveTargetPeriod(periodIdParam),
    ]);

    if (resolved.error) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }

    const targetPeriod = resolved.period;
    if (!targetPeriod) {
      return NextResponse.json({
        period: null,
        periods,
        goals: [],
        summary: summarizeGoals([]),
        lockState: {
          isClosed: true,
          isPastGoalDeadline: false,
          isGoalLocked: true,
          goalDeadline: null,
        },
      });
    }

    const goals = await prisma.employeeGoal.findMany({
      relationLoadStrategy: 'join',
      where: {
        employeeId: session.employeeId,
        periodId: targetPeriod.id,
      },
      include: EMPLOYEE_GOAL_INCLUDE,
      orderBy: { id: 'asc' },
    });

    const serialized = goals.map(serializeGoal);

    return NextResponse.json({
      period: targetPeriod,
      periods,
      goals: serialized,
      summary: summarizeGoals(goals),
      lockState: getGoalPeriodState(targetPeriod),
    });
  } catch (error) {
    console.error('Error fetching employee goals:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách mục tiêu KPI' }, { status: 500 });
  }
}

// POST: Tạo mới mục tiêu KPI đầu kỳ ở trạng thái DRAFT (US-07)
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

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const lockState = getGoalPeriodState(period);
    if (lockState.isGoalLocked) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá chưa mở chính thức, đã đóng hoặc hết hạn đăng ký mục tiêu KPI đầu kỳ!' },
        { status: 403 }
      );
    }

    const validated = validateGoalPayload(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const created = await prisma.employeeGoal.create({
      data: {
        employeeId: session.employeeId,
        periodId,
        title: validated.data.title,
        description: validated.data.description,
        expectedOutput: validated.data.expectedOutput,
        weight: validated.data.weight,
        dueDate: validated.data.dueDate,
        status: 'DRAFT',
      },
      include: EMPLOYEE_GOAL_INCLUDE,
    });

    return NextResponse.json(
      {
        message: 'Thêm mục tiêu KPI mới thành công!',
        goal: serializeGoal(created),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating employee goal:', error);
    return NextResponse.json({ error: 'Lỗi tạo mới mục tiêu KPI' }, { status: 500 });
  }
}
