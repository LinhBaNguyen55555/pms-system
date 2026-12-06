import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import {
  EMPLOYEE_GOAL_INCLUDE,
  getGoalPeriodState,
  parsePositiveIntArray,
  serializeGoal,
} from '@/lib/goal-utils';

// POST: Nhân viên tự chọn 1 hoặc nhiều mục tiêu từ Bảng KPI có sẵn đưa vào phiếu KPI của mình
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

    const catalogIds = parsePositiveIntArray(body?.catalogIds);

    if (catalogIds.length === 0) {
      return NextResponse.json(
        { error: 'Vui lòng chọn ít nhất 1 mục tiêu từ bảng KPI có sẵn!' },
        { status: 400 }
      );
    }

    const [employee, period] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { id: true, departmentId: true },
      }),
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
    ]);

    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ nhân sự' }, { status: 404 });
    }
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const lockState = getGoalPeriodState(period);
    if (lockState.isGoalLocked) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã đóng hoặc đã quá hạn đăng ký mục tiêu KPI đầu kỳ!' },
        { status: 403 }
      );
    }

    const catalogItems = await prisma.goalCatalog.findMany({
      where: {
        id: { in: catalogIds },
        periodId,
        isActive: true,
        OR: [{ departmentId: null }, { departmentId: employee.departmentId }],
      },
      orderBy: { id: 'asc' },
    });

    if (catalogItems.length !== catalogIds.length) {
      return NextResponse.json(
        { error: 'Có mục tiêu KPI không hợp lệ, đã tạm ẩn hoặc không thuộc phạm vi phòng ban của bạn!' },
        { status: 403 }
      );
    }

    const existing = await prisma.employeeGoal.findMany({
      where: {
        employeeId: session.employeeId,
        periodId,
        catalogItemId: { in: catalogIds },
      },
      select: { catalogItemId: true },
    });

    const existingSet = new Set(existing.map((e) => e.catalogItemId));
    const toCreate = catalogItems.filter((item) => !existingSet.has(item.id));

    if (toCreate.length === 0) {
      return NextResponse.json(
        { error: 'Tất cả các mục tiêu bạn chọn đã có sẵn trong danh sách KPI kỳ này!' },
        { status: 400 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const rows = [];
      for (const item of toCreate) {
        const goal = await tx.employeeGoal.create({
          data: {
            employeeId: session.employeeId!,
            periodId,
            title: item.title,
            description: item.description,
            expectedOutput: item.expectedOutput,
            weight: item.suggestedWeight,
            dueDate: item.defaultDueDate,
            status: 'DRAFT',
            source: 'CATALOG',
            catalogItemId: item.id,
            issueContext: item.issueContext,
          },
          include: EMPLOYEE_GOAL_INCLUDE,
        });
        rows.push(goal);
      }
      return rows;
    });

    const skippedCount = catalogItems.length - toCreate.length;
    return NextResponse.json(
      {
        message:
          skippedCount > 0
            ? `Đã thêm ${created.length} mục tiêu từ bảng KPI có sẵn (bỏ qua ${skippedCount} mục đã có). Hãy kiểm tra lại tỷ trọng 100% trước khi gửi duyệt!`
            : `Đã thêm ${created.length} mục tiêu từ bảng KPI có sẵn vào danh sách KPI của bạn!`,
        goals: created.map(serializeGoal),
        pickedCount: created.length,
        skippedCount,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error picking KPI catalog items:', error);
    return NextResponse.json({ error: 'Lỗi khi nhận mục tiêu từ bảng KPI có sẵn' }, { status: 500 });
  }
}
