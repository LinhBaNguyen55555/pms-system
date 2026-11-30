import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { LOCKED_SELF_FORM_STATUSES } from '@/lib/evaluation-utils';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

// POST /api/evidences — Đính kèm file thật (FormData) hoặc link minh chứng (JSON)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';

    let detailId: number;
    let fileName: string;
    let fileUrl: string;
    let description: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      detailId = parseInt(String(formData.get('detailId')), 10);
      description = formData.get('description') ? String(formData.get('description')).trim() : null;
      const file = formData.get('file') as File | null;

      if (!file || !file.name) {
        return NextResponse.json({ error: 'Vui lòng chọn tệp minh chứng để tải lên!' }, { status: 400 });
      }
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: 'Kích thước tệp không được vượt quá 10MB!' }, { status: 400 });
      }

      if (isNaN(detailId)) {
        return NextResponse.json({ error: 'Thiếu thông tin tiêu chí đánh giá!' }, { status: 400 });
      }

      // Kiểm tra quyền & khóa phiếu trước khi ghi file lên ổ đĩa
      const detail = await prisma.evaluationDetail.findUnique({
        where: { id: detailId },
        include: { form: { include: { period: true } } },
      });

      if (!detail) {
        return NextResponse.json({ error: 'Không tìm thấy chi tiết tiêu chí đánh giá!' }, { status: 404 });
      }
      if (detail.form.employeeId !== session.employeeId) {
        return NextResponse.json({ error: 'Không có quyền đính kèm minh chứng cho phiếu của người khác!' }, { status: 403 });
      }
      if (detail.form.period.status === 'CLOSED' || LOCKED_SELF_FORM_STATUSES.has(detail.form.status)) {
        return NextResponse.json(
          { error: 'Phiếu tự đánh giá đã nộp và khóa chỉnh sửa, không thể thêm minh chứng!' },
          { status: 403 }
        );
      }

      const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'evidences');
      await mkdir(uploadDir, { recursive: true });

      const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storedName = `${Date.now()}_${detailId}_${safeBase}`;
      const fullPath = path.join(uploadDir, storedName);

      const bytes = await file.arrayBuffer();
      await writeFile(fullPath, Buffer.from(bytes));

      fileName = file.name;
      fileUrl = `/uploads/evidences/${storedName}`;
    } else {
      const body = await request.json();
      detailId = parseInt(String(body.detailId), 10);
      fileName = String(body.fileName || '').trim();
      fileUrl = String(body.fileUrl || '').trim();
      description = body.description ? String(body.description).trim() : null;

      if (isNaN(detailId) || !fileName || !fileUrl) {
        return NextResponse.json(
          { error: 'Vui lòng điền tên minh chứng và đường dẫn URL hợp lệ!' },
          { status: 400 }
        );
      }

      if (!/^https?:\/\//i.test(fileUrl) && !fileUrl.startsWith('/uploads/')) {
        return NextResponse.json(
          { error: 'Link minh chứng phải bắt đầu bằng http:// hoặc https://!' },
          { status: 400 }
        );
      }

      const detail = await prisma.evaluationDetail.findUnique({
        where: { id: detailId },
        include: { form: { include: { period: true } } },
      });

      if (!detail) {
        return NextResponse.json({ error: 'Không tìm thấy chi tiết tiêu chí đánh giá!' }, { status: 404 });
      }
      if (detail.form.employeeId !== session.employeeId) {
        return NextResponse.json({ error: 'Không có quyền đính kèm minh chứng cho phiếu của người khác!' }, { status: 403 });
      }
      if (detail.form.period.status === 'CLOSED' || LOCKED_SELF_FORM_STATUSES.has(detail.form.status)) {
        return NextResponse.json(
          { error: 'Phiếu tự đánh giá đã nộp và khóa chỉnh sửa, không thể thêm minh chứng!' },
          { status: 403 }
        );
      }
    }

    const evidence = await prisma.evidence.create({
      data: {
        detailId,
        fileName,
        fileUrl,
        description,
      },
    });

    return NextResponse.json(
      { message: 'Đã đính kèm minh chứng thành công!', evidence },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error adding evidence:', error);
    return NextResponse.json({ error: 'Lỗi đính kèm minh chứng' }, { status: 500 });
  }
}
