import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// PUT: Cập nhật một thang điểm cụ thể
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
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền chỉnh sửa thang điểm' }, { status: 403 });
    }

    const { id } = await params;
    const scaleId = parsePositiveInt(id);
    if (!scaleId) {
      return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.gradingScale.findUnique({ where: { id: scaleId } });
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy thang điểm xếp loại' }, { status: 404 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const min = Number(body.minScore);
    const max = Number(body.maxScore);
    const description = typeof body.description === 'string' ? body.description.trim() || null : null;

    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max > 100 || min > max) {
      return NextResponse.json({ error: 'Khoảng điểm không hợp lệ (phải từ 0 đến 100 và Min <= Max)' }, { status: 400 });
    }

    const roundedMin = Math.round(min * 100) / 100;
    const roundedMax = Math.round(max * 100) / 100;

    const others = await prisma.gradingScale.findMany({
      where: { NOT: { id: scaleId } },
    });

    for (const other of others) {
      if (roundedMin <= other.maxScore && other.minScore <= roundedMax) {
        return NextResponse.json(
          {
            error: `Khoảng điểm mới (${roundedMin}-${roundedMax}) bị chồng lấn với hạng ${other.grade} (${other.minScore}-${other.maxScore})!`,
          },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.gradingScale.update({
      where: { id: scaleId },
      data: {
        minScore: roundedMin,
        maxScore: roundedMax,
        description,
      },
    });

    return NextResponse.json({
      message: `Cập nhật thang điểm hạng ${updated.grade} thành công!`,
      gradingScale: updated,
    });
  } catch (error) {
    console.error('Error updating single grading scale:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật thang điểm' }, { status: 500 });
  }
}
