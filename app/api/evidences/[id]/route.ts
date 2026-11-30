import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { LOCKED_SELF_FORM_STATUSES } from '@/lib/evaluation-utils';
import { unlink } from 'fs/promises';
import path from 'path';

// DELETE /api/evidences/[id] — Xóa minh chứng khi phiếu chưa nộp/chưa khóa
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
    const evidenceId = parseInt(id, 10);
    if (isNaN(evidenceId)) {
      return NextResponse.json({ error: 'ID minh chứng không hợp lệ' }, { status: 400 });
    }

    const evidence = await prisma.evidence.findUnique({
      where: { id: evidenceId },
      include: {
        detail: {
          include: {
            form: { include: { period: true } },
          },
        },
      },
    });

    if (!evidence) {
      return NextResponse.json({ error: 'Không tìm thấy minh chứng' }, { status: 404 });
    }

    if (evidence.detail.form.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Không có quyền xóa minh chứng của người khác!' }, { status: 403 });
    }

    if (
      evidence.detail.form.period.status === 'CLOSED' ||
      LOCKED_SELF_FORM_STATUSES.has(evidence.detail.form.status)
    ) {
      return NextResponse.json(
        { error: 'Phiếu tự đánh giá đã nộp và khóa chỉnh sửa, không thể xóa minh chứng!' },
        { status: 403 }
      );
    }

    await prisma.evidence.delete({ where: { id: evidenceId } });

    // Nếu là file đã upload trong thư mục public/uploads/evidences, xóa file vật lý an toàn
    if (evidence.fileUrl.startsWith('/uploads/evidences/')) {
      const safeRel = path.basename(evidence.fileUrl);
      const targetPath = path.join(process.cwd(), 'public', 'uploads', 'evidences', safeRel);
      await unlink(targetPath).catch(() => {});
    }

    return NextResponse.json({ message: 'Đã xóa minh chứng!' });
  } catch (error) {
    console.error('Error deleting evidence:', error);
    return NextResponse.json({ error: 'Lỗi xóa minh chứng' }, { status: 500 });
  }
}
