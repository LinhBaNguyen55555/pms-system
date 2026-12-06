import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Danh sách thang điểm & quy tắc xếp loại
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const gradingScales = await prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

    return NextResponse.json({ gradingScales });
  } catch (error) {
    console.error('Error fetching grading scales:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách thang điểm xếp loại' }, { status: 500 });
  }
}

// PUT: Cập nhật hàng loạt quy tắc thang điểm (Chỉ dành cho HR)
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền chỉnh sửa thang điểm' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const scales = body.scales;
    if (!Array.isArray(scales) || scales.length === 0) {
      return NextResponse.json({ error: 'Dữ liệu thang điểm không hợp lệ' }, { status: 400 });
    }

    const parsedScales: Array<{ id: number; minScore: number; maxScore: number; description: string | null }> = [];
    const seenIds = new Set<number>();

    for (const raw of scales) {
      const s = (raw || {}) as Record<string, unknown>;
      const scaleId = parsePositiveInt(s.id as string | number | null | undefined);
      if (!scaleId || seenIds.has(scaleId)) {
        return NextResponse.json({ error: 'Mã thang điểm không hợp lệ hoặc bị trùng lặp' }, { status: 400 });
      }
      seenIds.add(scaleId);

      const min = Number(s.minScore);
      const max = Number(s.maxScore);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max > 100 || min > max) {
        return NextResponse.json(
          { error: 'Khoảng điểm của từng hạng phải nằm trong [0, 100] và Min <= Max' },
          { status: 400 }
        );
      }

      parsedScales.push({
        id: scaleId,
        minScore: Math.round(min * 100) / 100,
        maxScore: Math.round(max * 100) / 100,
        description: typeof s.description === 'string' ? s.description.trim() || null : null,
      });
    }

    const existingAll = await prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } });
    const existingMap = new Map(existingAll.map((e) => [e.id, e]));
    for (const p of parsedScales) {
      if (!existingMap.has(p.id)) {
        return NextResponse.json({ error: `Không tìm thấy thang điểm #${p.id}` }, { status: 404 });
      }
    }

    const patchMap = new Map(parsedScales.map((p) => [p.id, p]));
    const merged = existingAll.map((e) => {
      const p = patchMap.get(e.id);
      return p
        ? { grade: e.grade, minScore: p.minScore, maxScore: p.maxScore }
        : { grade: e.grade, minScore: e.minScore, maxScore: e.maxScore };
    });

    for (let i = 0; i < merged.length; i++) {
      for (let j = i + 1; j < merged.length; j++) {
        if (merged[i].minScore <= merged[j].maxScore && merged[j].minScore <= merged[i].maxScore) {
          return NextResponse.json(
            {
              error: `Khoảng điểm giữa hạng ${merged[i].grade} (${merged[i].minScore}-${merged[i].maxScore}) và hạng ${merged[j].grade} (${merged[j].minScore}-${merged[j].maxScore}) đang bị chồng lấn!`,
            },
            { status: 400 }
          );
        }
      }
    }

    // Cập nhật từng thang điểm trong transaction
    await prisma.$transaction(
      parsedScales.map((s) =>
        prisma.gradingScale.update({
          where: { id: s.id },
          data: {
            minScore: s.minScore,
            maxScore: s.maxScore,
            description: s.description,
          },
        })
      )
    );

    const updated = await prisma.gradingScale.findMany({
      orderBy: { minScore: 'desc' },
    });

    return NextResponse.json({
      message: 'Cập nhật thang điểm xếp loại thành công!',
      gradingScales: updated,
    });
  } catch (error) {
    console.error('Error updating grading scales:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật thang điểm xếp loại' }, { status: 500 });
  }
}
