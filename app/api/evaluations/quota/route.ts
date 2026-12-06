import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// PUT: Cập nhật Hạn mức tỷ lệ Loại A tối đa (%) cho kỳ đánh giá (HR Council - US-04 - Mục 6.3)
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền cấu hình hạn mức loại A' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodId = parsePositiveInt(body?.periodId);
    const quota = Number(body?.gradeAQuota);

    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }
    if (!Number.isFinite(quota) || quota < 1 || quota > 100) {
      return NextResponse.json(
        { error: 'Hạn mức loại A phải nằm trong khoảng 1% đến 100%!' },
        { status: 400 }
      );
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa sổ (CLOSED), không thể sửa cấu hình hạn mức!' },
        { status: 403 }
      );
    }

    const roundedQuota = Math.round(quota * 10) / 10;
    const updated = await prisma.appraisalPeriod.update({
      where: { id: periodId },
      data: { gradeAQuota: roundedQuota },
    });

    return NextResponse.json({
      message: `Đã cập nhật hạn mức loại A quy định cho "${updated.name}": tối đa ${roundedQuota}%!`,
      period: updated,
    });
  } catch (error) {
    console.error('Error updating Grade A quota:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật hạn mức loại A' }, { status: 500 });
  }
}
