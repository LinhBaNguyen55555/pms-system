import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import {
  GOAL_CATALOG_INCLUDE,
  serializeGoalCatalog,
  validateCatalogItemPayload,
} from '@/lib/goal-utils';

async function loadAuthorizedCatalogItem(
  catalogId: number,
  role: string,
  employeeId: number
) {
  const [item, currentEmployee] = await Promise.all([
    prisma.goalCatalog.findUnique({
      where: { id: catalogId },
      include: {
        period: { select: { id: true, name: true, status: true } },
      },
    }),
    prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, departmentId: true },
    }),
  ]);

  if (!item) {
    return { error: 'Không tìm thấy mục tiêu trong bảng KPI có sẵn', status: 404 as const, item: null };
  }
  if (!currentEmployee) {
    return { error: 'Không tìm thấy hồ sơ nhân sự', status: 404 as const, item: null };
  }
  if (role !== 'HR' && role !== 'MANAGER') {
    return {
      error: 'Bạn không có quyền chỉnh sửa bảng KPI có sẵn!',
      status: 403 as const,
      item: null,
    };
  }
  if (role === 'MANAGER' && item.departmentId !== currentEmployee.departmentId) {
    return {
      error: 'Trưởng bộ phận chỉ được phép chỉnh sửa hoặc xóa KPI của phòng ban trực thuộc!',
      status: 403 as const,
      item: null,
    };
  }
  if (item.period.status === 'CLOSED') {
    return {
      error: 'Kỳ đánh giá đã khóa sổ (CLOSED), không thể chỉnh sửa bảng KPI có sẵn!',
      status: 403 as const,
      item: null,
    };
  }

  return { error: null, status: 200 as const, item };
}

// PUT: Cập nhật nội dung hoặc trạng thái bật/tắt của mục tiêu trong Bảng KPI có sẵn
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { id } = await params;
    const catalogId = parsePositiveInt(id);
    if (!catalogId) {
      return NextResponse.json({ error: 'Mã mục tiêu KPI mẫu không hợp lệ' }, { status: 400 });
    }

    const auth = await loadAuthorizedCatalogItem(catalogId, session.role, session.employeeId);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    // Quick toggle active status only
    if (
      typeof body?.isActive === 'boolean' &&
      body.title === undefined &&
      body.issueContext === undefined
    ) {
      const toggled = await prisma.goalCatalog.update({
        where: { id: catalogId },
        data: { isActive: body.isActive },
        include: GOAL_CATALOG_INCLUDE,
      });
      return NextResponse.json({
        message: body.isActive
          ? 'Đã mở hiển thị mục tiêu KPI cho nhân viên chọn!'
          : 'Đã tạm ẩn mục tiêu KPI khỏi danh sách chọn!',
        item: serializeGoalCatalog(toggled),
      });
    }

    const issueContext = typeof body?.issueContext === 'string' ? body.issueContext.trim() : '';
    if (!issueContext) {
      return NextResponse.json(
        { error: 'Vui lòng mô tả vấn đề tồn đọng / khó khăn cần khắc phục!' },
        { status: 400 }
      );
    }
    if (issueContext.length > 255) {
      return NextResponse.json(
        { error: 'Mô tả vấn đề tồn đọng tối đa 255 ký tự!' },
        { status: 400 }
      );
    }

    const validated = validateCatalogItemPayload((body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const updated = await prisma.goalCatalog.update({
      where: { id: catalogId },
      data: {
        issueContext,
        title: validated.data.title,
        description: validated.data.description,
        expectedOutput: validated.data.expectedOutput,
        suggestedWeight: validated.data.suggestedWeight,
        defaultDueDate: validated.data.defaultDueDate,
        ...(typeof body?.isActive === 'boolean' ? { isActive: body.isActive } : {}),
      },
      include: GOAL_CATALOG_INCLUDE,
    });

    return NextResponse.json({
      message: 'Cập nhật mục tiêu trong bảng KPI có sẵn thành công!',
      item: serializeGoalCatalog(updated),
    });
  } catch (error) {
    console.error('Error updating goal catalog item:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật bảng KPI có sẵn' }, { status: 500 });
  }
}

// DELETE: Xóa mục tiêu khỏi Bảng KPI có sẵn (các KPI nhân viên đã nhận trước đó vẫn giữ snapshot nguyên vẹn)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const { id } = await params;
    const catalogId = parsePositiveInt(id);
    if (!catalogId) {
      return NextResponse.json({ error: 'Mã mục tiêu KPI mẫu không hợp lệ' }, { status: 400 });
    }

    const auth = await loadAuthorizedCatalogItem(catalogId, session.role, session.employeeId);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    await prisma.goalCatalog.delete({ where: { id: catalogId } });

    return NextResponse.json({
      message: 'Đã xóa mục tiêu khỏi bảng KPI có sẵn!',
    });
  } catch (error) {
    console.error('Error deleting goal catalog item:', error);
    return NextResponse.json({ error: 'Lỗi xóa mục tiêu bảng KPI có sẵn' }, { status: 500 });
  }
}
