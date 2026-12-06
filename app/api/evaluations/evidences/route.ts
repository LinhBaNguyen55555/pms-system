import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  EVALUATION_EVIDENCE_PUBLIC_SELECT,
  getPeriodLocks,
  parsePositiveInt,
  validateEvidenceFile,
} from '@/lib/evaluation-utils';

// POST: Đính kèm minh chứng (File .pdf/.docx/hình ảnh hoặc Link URL) cho tiêu chí tự đánh giá (US-07)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập hoặc thiếu hồ sơ nhân sự' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';

    let detailId: number | null = null;
    let description: string | null = null;
    let fileType: 'FILE' | 'LINK' = 'LINK';
    let fileName = '';
    let fileUrl = '';
    let mimeType: string | null = null;
    let fileSize: number | null = null;
    let fileBuffer: Buffer | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      detailId = parsePositiveInt(String(formData.get('detailId') ?? ''));
      const rawDesc = formData.get('description');
      description = typeof rawDesc === 'string' && rawDesc.trim() ? rawDesc.trim() : null;
      const uploaded = formData.get('file');

      if (!(uploaded instanceof File)) {
        return NextResponse.json({ error: 'Vui lòng chọn tệp minh chứng để tải lên' }, { status: 400 });
      }

      const check = validateEvidenceFile(uploaded);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }

      fileType = 'FILE';
      fileName = check.fileName;
      mimeType = check.mimeType;
      fileSize = check.fileSize;
      fileBuffer = Buffer.from(await uploaded.arrayBuffer());
    } else {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
      }
      detailId = parsePositiveInt((body as Record<string, unknown>).detailId as string | number | null | undefined);
      const rawUrl = typeof (body as Record<string, unknown>).fileUrl === 'string' ? String((body as Record<string, unknown>).fileUrl).trim() : '';
      const rawName = typeof (body as Record<string, unknown>).fileName === 'string' ? String((body as Record<string, unknown>).fileName).trim() : '';
      const rawDesc = (body as Record<string, unknown>).description;
      description = typeof rawDesc === 'string' && rawDesc.trim() ? rawDesc.trim().slice(0, 1000) : null;

      if (!rawUrl) {
        return NextResponse.json({ error: 'Vui lòng nhập đường liên kết minh chứng' }, { status: 400 });
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        return NextResponse.json({ error: 'Đường liên kết minh chứng không đúng định dạng URL' }, { status: 400 });
      }

      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return NextResponse.json({ error: 'Chỉ chấp nhận liên kết bắt đầu bằng http:// hoặc https://' }, { status: 400 });
      }

      fileType = 'LINK';
      fileUrl = parsedUrl.toString();
      fileName = (rawName || parsedUrl.hostname).slice(0, 255);
    }

    if (!detailId) {
      return NextResponse.json({ error: 'Mã chi tiết tiêu chí không hợp lệ' }, { status: 400 });
    }

    const detail = await prisma.evaluationDetail.findUnique({
      where: { id: detailId },
      include: {
        form: {
          include: {
            period: true,
          },
        },
      },
    });

    if (!detail) {
      return NextResponse.json({ error: 'Không tìm thấy dòng tiêu chí đánh giá' }, { status: 404 });
    }

    if (detail.form.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Bạn không có quyền thêm minh chứng vào phiếu của người khác' }, { status: 403 });
    }

    const locks = getPeriodLocks(detail.form.period, detail.form.status);
    if (locks.isSelfReviewLocked) {
      return NextResponse.json(
        { error: 'Phiếu tự đánh giá đã bị khóa (đã nộp hoặc hết hạn), không thể thêm minh chứng' },
        { status: 403 }
      );
    }

    const evidence = await prisma.$transaction(async (tx) => {
      const created = await tx.evidence.create({
        data: {
          detailId: detail.id,
          fileName,
          fileUrl: fileType === 'LINK' ? fileUrl : '',
          fileType,
          mimeType,
          fileSize,
          fileData: fileBuffer ? new Uint8Array(fileBuffer) : null,
          description,
        },
        select: EVALUATION_EVIDENCE_PUBLIC_SELECT,
      });

      if (fileType === 'FILE') {
        return tx.evidence.update({
          where: { id: created.id },
          data: { fileUrl: `/api/evaluations/evidences/${created.id}/download` },
          select: EVALUATION_EVIDENCE_PUBLIC_SELECT,
        });
      }

      return created;
    });

    return NextResponse.json(
      { message: 'Đã đính kèm minh chứng thành công!', evidence },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating evidence:', error);
    return NextResponse.json({ error: 'Lỗi tải lên minh chứng' }, { status: 500 });
  }
}
