import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Xem hoặc tải xuống tệp minh chứng có kiểm soát quyền RBAC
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
    const evidenceId = parsePositiveInt(id);
    if (!evidenceId) {
      return NextResponse.json({ error: 'Mã minh chứng không hợp lệ' }, { status: 400 });
    }

    const evidence = await prisma.evidence.findUnique({
      where: { id: evidenceId },
      select: {
        id: true,
        fileName: true,
        fileUrl: true,
        fileType: true,
        mimeType: true,
        fileData: true,
        detail: {
          select: {
            form: {
              select: {
                employeeId: true,
                employee: {
                  select: {
                    managerId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!evidence) {
      return NextResponse.json({ error: 'Không tìm thấy tệp minh chứng' }, { status: 404 });
    }

    const formOwnerId = evidence.detail.form.employeeId;
    const directManagerId = evidence.detail.form.employee.managerId;
    const canView =
      session.role === 'HR' ||
      session.employeeId === formOwnerId ||
      (session.employeeId !== undefined && session.employeeId === directManagerId);

    if (!canView) {
      return NextResponse.json({ error: 'Bạn không có quyền truy cập tệp minh chứng này' }, { status: 403 });
    }

    if (evidence.fileType === 'LINK') {
      try {
        const parsed = new URL(evidence.fileUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return NextResponse.json({ error: 'Liên kết minh chứng không hợp lệ' }, { status: 400 });
        }
        return NextResponse.redirect(parsed.toString());
      } catch {
        return NextResponse.json({ error: 'Liên kết minh chứng không hợp lệ' }, { status: 400 });
      }
    }

    if (!evidence.fileData) {
      return NextResponse.json({ error: 'Nội dung tệp minh chứng không tồn tại' }, { status: 404 });
    }

    const mime = evidence.mimeType || 'application/octet-stream';
    const canPreviewInline = mime === 'application/pdf' || mime.startsWith('image/');
    const disposition = canPreviewInline ? 'inline' : 'attachment';
    const encodedName = encodeURIComponent(evidence.fileName);

    return new NextResponse(Buffer.from(evidence.fileData), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Disposition': `${disposition}; filename*=UTF-8''${encodedName}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error downloading evidence:', error);
    return NextResponse.json({ error: 'Lỗi tải xuống tệp minh chứng' }, { status: 500 });
  }
}
