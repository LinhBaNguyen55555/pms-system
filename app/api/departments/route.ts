import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const departments = await prisma.department.findMany({
      include: {
        _count: {
          select: { employees: true },
        },
        employees: {
          where: {
            position: {
              code: 'HEAD',
            },
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            code: true,
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    const formatted = departments.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      employeeCount: d._count.employees,
      head: d.employees[0] || null,
      createdAt: d.createdAt,
    }));

    return NextResponse.json(formatted);
  } catch (error) {
    console.error('Error fetching departments:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phòng ban' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền tạo phòng ban' }, { status: 403 });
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
      return NextResponse.json({ error: 'Vui lòng cung cấp đầy đủ tên và mã phòng ban!' }, { status: 400 });
    }

    const existing = await prisma.department.findUnique({
      where: { code: cleanCode },
    });

    if (existing) {
      return NextResponse.json({ error: `Mã phòng ban "${cleanCode}" đã tồn tại!` }, { status: 400 });
    }

    const newDept = await prisma.department.create({
      data: {
        name: cleanName,
        code: cleanCode,
      },
    });

    return NextResponse.json(newDept, { status: 201 });
  } catch (error) {
    console.error('Error creating department:', error);
    return NextResponse.json({ error: 'Lỗi tạo phòng ban' }, { status: 500 });
  }
}
