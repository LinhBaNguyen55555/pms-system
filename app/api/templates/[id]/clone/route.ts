import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// POST: Nhân bản mẫu phiếu đánh giá sang chức danh mới hoặc bản sao mới (HR)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền nhân bản mẫu phiếu' }, { status: 403 });
    }

    const { id } = await params;
    const templateId = parsePositiveInt(id);
    if (!templateId) {
      return NextResponse.json({ error: 'Mã mẫu phiếu không hợp lệ' }, { status: 400 });
    }

    const source = await prisma.appraisalTemplate.findUnique({
      where: { id: templateId },
      include: { items: true },
    });

    if (!source) {
      return NextResponse.json({ error: 'Không tìm thấy mẫu phiếu nguồn' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const targetName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim()
        : `${source.name} (Bản sao)`;
    const targetPositionId =
      body.positionId !== undefined ? parsePositiveInt(body.positionId) : source.positionId;
    if (!targetPositionId) {
      return NextResponse.json({ error: 'Mã chức danh áp dụng không hợp lệ' }, { status: 400 });
    }
    const targetPosExists = await prisma.position.findUnique({
      where: { id: targetPositionId },
      select: { id: true },
    });
    if (!targetPosExists) {
      return NextResponse.json({ error: 'Không tìm thấy vị trí chức danh đích' }, { status: 404 });
    }
    const targetDescription =
      typeof body.description === 'string' ? body.description.trim() || null : source.description;

    const cloned = await prisma.appraisalTemplate.create({
      data: {
        name: targetName,
        positionId: targetPositionId,
        description: targetDescription,
        totalWeight: source.totalWeight,
        items: {
          create: source.items.map((it) => ({
            criterionId: it.criterionId,
            weight: it.weight,
          })),
        },
      },
      include: {
        position: true,
        items: {
          include: { criterion: true },
        },
        _count: {
          select: { evaluationForms: true },
        },
      },
    });

    return NextResponse.json(
      {
        message: `Đã nhân bản thành công mẫu phiếu "${cloned.name}"!`,
        template: cloned,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error cloning template:', error);
    return NextResponse.json({ error: 'Lỗi nhân bản mẫu phiếu đánh giá' }, { status: 500 });
  }
}
