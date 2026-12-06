import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const positions = await prisma.position.findMany({
      include: {
        _count: {
          select: { employees: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    const formatted = positions.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      employeeCount: p._count.employees,
      createdAt: p.createdAt,
    }));

    return NextResponse.json(formatted);
  } catch (error) {
    console.error('Error fetching positions:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách chức danh' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền tạo chức danh' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON!' }, { status: 400 });
    }

    const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
    const cleanCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';

    if (!cleanName || !cleanCode) {
      return NextResponse.json({ error: 'Vui lòng cung cấp đầy đủ tên và mã chức danh!' }, { status: 400 });
    }

    const existing = await prisma.position.findUnique({
      where: { code: cleanCode },
    });

    if (existing) {
      return NextResponse.json({ error: `Mã chức vụ "${cleanCode}" đã tồn tại!` }, { status: 400 });
    }

    const newPos = await prisma.position.create({
      data: {
        name: cleanName,
        code: cleanCode,
      },
    });

    return NextResponse.json(newPos, { status: 201 });
  } catch (error) {
    console.error('Error creating position:', error);
    return NextResponse.json({ error: 'Lỗi tạo chức danh' }, { status: 500 });
  }
}
