import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền chỉnh sửa phòng ban' }, { status: 403 });
    }

    const { id } = await params;
    const deptId = parsePositiveInt(id);
    if (!deptId) {
      return NextResponse.json({ error: 'ID phòng ban không hợp lệ!' }, { status: 400 });
    }

    const existingDept = await prisma.department.findUnique({ where: { id: deptId } });
    if (!existingDept) {
      return NextResponse.json({ error: 'Không tìm thấy phòng ban!' }, { status: 404 });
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

    const existing = await prisma.department.findFirst({
      where: {
        code: cleanCode,
        NOT: { id: deptId },
      },
    });

    if (existing) {
      return NextResponse.json({ error: `Mã phòng ban "${cleanCode}" đã được sử dụng!` }, { status: 400 });
    }

    const updated = await prisma.department.update({
      where: { id: deptId },
      data: {
        name: cleanName,
        code: cleanCode,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating department:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật phòng ban' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền xóa phòng ban' }, { status: 403 });
    }

    const { id } = await params;
    const deptId = parsePositiveInt(id);
    if (!deptId) {
      return NextResponse.json({ error: 'ID phòng ban không hợp lệ!' }, { status: 400 });
    }

    const existingDept = await prisma.department.findUnique({ where: { id: deptId } });
    if (!existingDept) {
      return NextResponse.json({ error: 'Không tìm thấy phòng ban!' }, { status: 404 });
    }

    const [empCount, catalogCount] = await Promise.all([
      prisma.employee.count({ where: { departmentId: deptId } }),
      prisma.goalCatalog.count({ where: { departmentId: deptId } }),
    ]);

    if (empCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa phòng ban đang có ${empCount} nhân sự! Vui lòng điều chuyển nhân sự trước.` },
        { status: 400 }
      );
    }

    if (catalogCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa phòng ban đang có ${catalogCount} mục tiêu KPI trong bảng KPI có sẵn!` },
        { status: 400 }
      );
    }

    await prisma.department.delete({
      where: { id: deptId },
    });

    return NextResponse.json({ message: 'Xóa phòng ban thành công!' });
  } catch (error) {
    console.error('Error deleting department:', error);
    return NextResponse.json({ error: 'Lỗi xóa phòng ban' }, { status: 500 });
  }
}
