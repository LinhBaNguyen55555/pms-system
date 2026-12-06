import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Danh sách mẫu phiếu đánh giá
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const positionId = searchParams.get('positionId');

    const where: Record<string, unknown> = {};
    if (positionId && positionId !== 'all') {
      const parsedPosFilter = parsePositiveInt(positionId);
      if (!parsedPosFilter) {
        return NextResponse.json({ error: 'Mã chức danh lọc không hợp lệ' }, { status: 400 });
      }
      where.positionId = parsedPosFilter;
    }

    const templates = await prisma.appraisalTemplate.findMany({
      relationLoadStrategy: 'join',
      where,
      include: {
        position: true,
        items: {
          include: {
            criterion: true,
          },
          orderBy: {
            criterion: {
              category: 'asc',
            },
          },
        },
        _count: {
          select: { evaluationForms: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    return NextResponse.json({ templates });
  } catch (error) {
    console.error('Error fetching appraisal templates:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách mẫu phiếu' }, { status: 500 });
  }
}

// POST: Tạo mới mẫu phiếu đánh giá (Chỉ dành cho HR)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền tạo mẫu phiếu' }, { status: 403 });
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

    // Validate tên và chức danh
    if (!name) {
      return NextResponse.json({ error: 'Tên mẫu phiếu không được để trống' }, { status: 400 });
    }

    if (!posId) {
      return NextResponse.json({ error: 'Vui lòng chọn vị trí chức vụ áp dụng mẫu phiếu hợp lệ' }, { status: 400 });
    }

    // Kiểm tra danh sách tiêu chí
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

    // Cho phép dung sai làm tròn 0.01
    if (Math.abs(totalWeight - 100) > 0.01) {
      return NextResponse.json(
        {
          error: `Ràng buộc nghiệp vụ: Tổng tỷ lệ trọng số của tất cả tiêu chí phải bằng đúng 100%! Hiện tại đang là ${totalWeight.toFixed(1)}% (chênh lệch ${(100 - totalWeight).toFixed(1)}%). Vui lòng cân đối lại trước khi lưu!`,
        },
        { status: 400 }
      );
    }

    // Kiểm tra chức danh và toàn bộ tiêu chí tồn tại trong DB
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

    // Thực hiện lưu trong Transaction
    const template = await prisma.$transaction(async (tx) => {
      const created = await tx.appraisalTemplate.create({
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
        },
      });

      return created;
    });

    return NextResponse.json({
      message: 'Tạo mẫu phiếu đánh giá thành công!',
      template,
    });
  } catch (error) {
    console.error('Error creating template:', error);
    return NextResponse.json({ error: 'Lỗi tạo mẫu phiếu đánh giá' }, { status: 500 });
  }
}
