import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng Nhân sự (HR) mới có quyền chỉnh sửa phòng ban' }, { status: 403 });
    }

    const { id } = await params;
    const deptId = parseInt(id, 10);
    if (isNaN(deptId)) {
      return NextResponse.json({ error: 'ID phòng ban không hợp lệ!' }, { status: 400 });
    }

    const existingDept = await prisma.department.findUnique({ where: { id: deptId } });
    if (!existingDept) {
      return NextResponse.json({ error: 'Không tìm thấy phòng ban!' }, { status: 404 });
    }

    const { name, code } = await req.json();

    if (!name || !code) {
      return NextResponse.json({ error: 'Vui lòng cung cấp đầy đủ Tên và Mã phòng ban!' }, { status: 400 });
    }

    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();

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
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng Nhân sự (HR) mới có quyền xóa phòng ban' }, { status: 403 });
    }

    const { id } = await params;
    const deptId = parseInt(id, 10);
    if (isNaN(deptId)) {
      return NextResponse.json({ error: 'ID phòng ban không hợp lệ!' }, { status: 400 });
    }

    const existingDept = await prisma.department.findUnique({ where: { id: deptId } });
    if (!existingDept) {
      return NextResponse.json({ error: 'Không tìm thấy phòng ban!' }, { status: 404 });
    }

    const empCount = await prisma.employee.count({
      where: { departmentId: deptId },
    });

    if (empCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa phòng ban đang có ${empCount} nhân sự! Vui lòng điều chuyển nhân sự trước.` },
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
