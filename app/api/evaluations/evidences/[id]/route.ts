import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { getPeriodLocks, parsePositiveInt } from '@/lib/evaluation-utils';

// DELETE: Xóa minh chứng đã đính kèm khi phiếu chưa nộp/chưa khóa (US-07)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const evidenceId = parsePositiveInt(id);
    if (!evidenceId) {
      return NextResponse.json({ error: 'Mã minh chứng không hợp lệ' }, { status: 400 });
    }

    const evidence = await prisma.evidence.findUnique({
      where: { id: evidenceId },
      select: {
        id: true,
        detail: {
          select: {
            form: {
              select: {
                employeeId: true,
                status: true,
                period: true,
              },
            },
          },
        },
      },
    });

    if (!evidence) {
      return NextResponse.json({ error: 'Không tìm thấy minh chứng' }, { status: 404 });
    }

    if (evidence.detail.form.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Không có quyền xóa minh chứng của người khác' }, { status: 403 });
    }

    const locks = getPeriodLocks(evidence.detail.form.period, evidence.detail.form.status);
    if (locks.isSelfReviewLocked) {
      return NextResponse.json(
        { error: 'Phiếu tự đánh giá đã bị khóa, không thể xóa minh chứng' },
        { status: 403 }
      );
    }

    await prisma.evidence.delete({ where: { id: evidenceId } });

    return NextResponse.json({ message: 'Đã xóa minh chứng thành công!' });
  } catch (error) {
    console.error('Error deleting evidence:', error);
    return NextResponse.json({ error: 'Lỗi xóa minh chứng' }, { status: 500 });
  }
}
