import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Chi tiết mẫu phiếu đánh giá
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const templateId = parsePositiveInt(id);
    if (!templateId) {
      return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
    }

    const template = await prisma.appraisalTemplate.findUnique({
      where: { id: templateId },
      include: {
        position: true,
        items: {
          include: { criterion: true },
          orderBy: { criterion: { category: 'asc' } },
        },
        _count: {
          select: { evaluationForms: true },
        },
      },
    });

    if (!template) {
      return NextResponse.json({ error: 'Không tìm thấy mẫu phiếu' }, { status: 404 });
    }

    return NextResponse.json({ template });
  } catch (error) {
    console.error('Error fetching template detail:', error);
    return NextResponse.json({ error: 'Lỗi tải chi tiết mẫu phiếu' }, { status: 500 });
  }
}

// PUT: Cập nhật mẫu phiếu đánh giá (Chỉ dành cho HR)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền sửa mẫu phiếu' }, { status: 403 });
    }

    const { id } = await params;
    const templateId = parsePositiveInt(id);
    if (!templateId) {
      return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
    }

    const existingTemplate = await prisma.appraisalTemplate.findUnique({
      where: { id: templateId },
      include: {
        items: true,
        _count: { select: { evaluationForms: true } },
      },
    });
    if (!existingTemplate) {
      return NextResponse.json({ error: 'Mẫu phiếu không tồn tại' }, { status: 404 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const posId = parsePositiveInt(body.positionId as string | number | null | undefined);
    const description = typeof body.description === 'string' ? body.description.trim() || null : null;
    const items = Array.isArray(body.items) ? body.items : null;

    if (!name) {
      return NextResponse.json({ error: 'Tên mẫu phiếu không được để trống' }, { status: 400 });
    }

    if (!posId) {
      return NextResponse.json({ error: 'Vui lòng chọn chức vụ áp dụng hợp lệ' }, { status: 400 });
    }

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'Mẫu phiếu phải có ít nhất một tiêu chí đánh giá' }, { status: 400 });
    }

    const parsedItems: Array<{ criterionId: number; weight: number }> = [];
    const seenCriteria = new Set<number>();
    let totalWeight = 0;

    for (const rawItem of items) {
      const item = (rawItem || {}) as Record<string, unknown>;
      const critId = parsePositiveInt(item.criterionId as string | number | null | undefined);
      if (!critId) {
        return NextResponse.json({ error: 'Tồn tại mã tiêu chí không hợp lệ trong mẫu phiếu' }, { status: 400 });
      }
      if (seenCriteria.has(critId)) {
        return NextResponse.json({ error: 'Không được chọn trùng lặp tiêu chí trong cùng một mẫu phiếu' }, { status: 400 });
      }
      seenCriteria.add(critId);

      const w = Number(item.weight);
      if (!Number.isFinite(w) || w <= 0 || w > 100) {
        return NextResponse.json({ error: 'Trọng số của mỗi tiêu chí phải lớn hơn 0% và không vượt quá 100%' }, { status: 400 });
      }
      totalWeight += w;
      parsedItems.push({ criterionId: critId, weight: Math.round(w * 100) / 100 });
    }

    if (Math.abs(totalWeight - 100) > 0.01) {
      return NextResponse.json(
        {
          error: `Ràng buộc nghiệp vụ: Tổng tỷ lệ trọng số của tất cả tiêu chí phải bằng đúng 100%! Hiện tại đang là ${totalWeight.toFixed(1)}% (chênh lệch ${(100 - totalWeight).toFixed(1)}%). Vui lòng cân đối lại trước khi lưu!`,
        },
        { status: 400 }
      );
    }

    if (existingTemplate._count.evaluationForms > 0) {
      const samePosition = existingTemplate.positionId === posId;
      const oldMap = new Map(existingTemplate.items.map((it) => [it.criterionId, it.weight]));
      const sameStructure =
        samePosition &&
        parsedItems.length === existingTemplate.items.length &&
        parsedItems.every((it) => {
          const prevW = oldMap.get(it.criterionId);
          return prevW !== undefined && Math.abs(prevW - it.weight) <= 0.01;
        });

      if (!sameStructure) {
        return NextResponse.json(
          {
            error: `Mẫu phiếu đã được phát hành cho ${existingTemplate._count.evaluationForms} phiếu đánh giá thực tế! Vui lòng dùng tính năng nhân bản để tạo mẫu mới thay vì sửa cấu trúc tiêu chí hoặc chức danh.`,
          },
          { status: 400 }
        );
      }
    }

    const [posExists, dbCriteria] = await Promise.all([
      prisma.position.findUnique({ where: { id: posId }, select: { id: true } }),
      prisma.criterion.findMany({
        where: { id: { in: Array.from(seenCriteria) } },
        select: { id: true },
      }),
    ]);

    if (!posExists) {
      return NextResponse.json({ error: 'Vị trí chức danh đã chọn không tồn tại!' }, { status: 404 });
    }
    if (dbCriteria.length !== seenCriteria.size) {
      return NextResponse.json({ error: 'Có tiêu chí đánh giá không tồn tại trong kho!' }, { status: 404 });
    }

    // Thực hiện cập nhật trong Transaction
    const updated = await prisma.$transaction(async (tx) => {
      if (existingTemplate._count.evaluationForms > 0) {
        return tx.appraisalTemplate.update({
          where: { id: templateId },
          data: {
            name,
            description,
          },
          include: {
            position: true,
            items: {
              include: { criterion: true },
            },
            _count: { select: { evaluationForms: true } },
          },
        });
      }

      await tx.templateItem.deleteMany({
        where: { templateId },
      });

      const res = await tx.appraisalTemplate.update({
        where: { id: templateId },
        data: {
          name,
          positionId: posId,
          description,
          totalWeight: 100.0,
          items: {
            create: parsedItems,
          },
        },
        include: {
          position: true,
          items: {
            include: { criterion: true },
          },
          _count: { select: { evaluationForms: true } },
        },
      });

      return res;
    });

    return NextResponse.json({
      message: 'Cập nhật mẫu phiếu đánh giá thành công!',
      template: updated,
    });
  } catch (error) {
    console.error('Error updating template:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật mẫu phiếu' }, { status: 500 });
  }
}

// DELETE: Xóa mẫu phiếu đánh giá (Chỉ dành cho HR)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền xóa mẫu phiếu' }, { status: 403 });
    }

    const { id } = await params;
    const templateId = parsePositiveInt(id);
    if (!templateId) {
      return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
    }

    const usage = await prisma.appraisalTemplate.findUnique({
      where: { id: templateId },
      include: {
        _count: {
          select: { evaluationForms: true },
        },
      },
    });

    if (!usage) {
      return NextResponse.json({ error: 'Mẫu phiếu không tồn tại' }, { status: 404 });
    }

    if (usage._count.evaluationForms > 0) {
      return NextResponse.json(
        {
          error: `Không thể xóa mẫu phiếu này vì đã được phát hành và áp dụng cho ${usage._count.evaluationForms} phiếu đánh giá thực tế!`,
        },
        { status: 400 }
      );
    }

    await prisma.appraisalTemplate.delete({
      where: { id: templateId },
    });

    return NextResponse.json({
      message: 'Đã xóa mẫu phiếu thành công!',
    });
  } catch (error) {
    console.error('Error deleting template:', error);
    return NextResponse.json({ error: 'Lỗi xóa mẫu phiếu' }, { status: 500 });
  }
}
