import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, getSession } from '@/lib/auth';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const empId = parseInt(id, 10);
    if (isNaN(empId)) {
      return NextResponse.json({ error: 'ID nhân sự không hợp lệ' }, { status: 400 });
    }

    // Only HR or the employee themselves can update profile
    if (session.role !== 'HR' && session.employeeId !== empId) {
      return NextResponse.json({ error: 'Không có quyền chỉnh sửa hồ sơ nhân sự này' }, { status: 403 });
    }

    const currentEmp = await prisma.employee.findUnique({
      where: { id: empId },
      include: { user: true },
    });

    if (!currentEmp) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên!' }, { status: 404 });
    }

    const data = await req.json();
    const isHr = session.role === 'HR';
    const cleanCode = isHr && data.code ? String(data.code).trim().toUpperCase() : currentEmp.code;
    const fullName = data.fullName ? String(data.fullName).trim() : currentEmp.fullName;
    const cleanEmail = isHr && data.email ? String(data.email).trim().toLowerCase() : currentEmp.email;
    const phone = data.phone !== undefined ? (data.phone ? String(data.phone).trim() : null) : currentEmp.phone;
    const departmentId = isHr && data.departmentId ? Number(data.departmentId) : currentEmp.departmentId;
    const positionId = isHr && data.positionId ? Number(data.positionId) : currentEmp.positionId;
    const managerId = isHr
      ? (data.managerId ? Number(data.managerId) : null)
      : currentEmp.managerId;
    const isActive =
      isHr && typeof data.isActive === 'boolean' ? data.isActive : currentEmp.isActive;
    const role = isHr ? data.role : undefined;
    const password = isHr ? data.password : undefined;

    if (isHr && isActive === false && session.employeeId === empId) {
      return NextResponse.json(
        { error: 'Không thể tự khóa tài khoản đang đăng nhập!' },
        { status: 400 }
      );
    }

    if (!cleanCode || !fullName || !cleanEmail || !departmentId || !positionId) {
      return NextResponse.json(
        { error: 'Vui lòng cung cấp đầy đủ thông tin bắt buộc!' },
        { status: 400 }
      );
    }

    // Check duplicate code / email with other records
    const [existingCode, existingEmail] = await Promise.all([
      prisma.employee.findFirst({
        where: { code: cleanCode, NOT: { id: empId } },
      }),
      prisma.employee.findFirst({
        where: { email: cleanEmail, NOT: { id: empId } },
      }),
    ]);

    if (existingCode) {
      return NextResponse.json({ error: `Mã nhân viên "${cleanCode}" đã tồn tại!` }, { status: 400 });
    }
    if (existingEmail) {
      return NextResponse.json({ error: `Email "${cleanEmail}" đã được sử dụng!` }, { status: 400 });
    }

    // Prevent employee from being their own manager
    if (managerId && Number(managerId) === empId) {
      return NextResponse.json({ error: 'Nhân viên không thể tự làm Quản lý trực tiếp của chính mình!' }, { status: 400 });
    }

    const updatedEmployee = await prisma.$transaction(async (tx) => {
      // Update User if HR specified role/password changes
      if (currentEmp.userId && isHr) {
        const updateUserData: { roleId?: number; password?: string } = {};
        if (role) {
          const roleRecord = await tx.role.findUnique({ where: { name: role } });
          if (roleRecord) {
            updateUserData.roleId = roleRecord.id;
          }
        }
        if (password) {
          updateUserData.password = await hashPassword(password);
        }
        if (Object.keys(updateUserData).length > 0) {
          await tx.user.update({
            where: { id: currentEmp.userId },
            data: updateUserData,
          });
        }
      }

      return tx.employee.update({
        where: { id: empId },
        data: {
          code: cleanCode,
          fullName,
          email: cleanEmail,
          phone,
          departmentId,
          positionId,
          managerId,
          isActive,
        },
        include: {
          department: true,
          position: true,
          manager: true,
          user: {
            include: {
              role: true,
            },
          },
        },
      });
    });

    return NextResponse.json(updatedEmployee);
  } catch (error) {
    console.error('Error updating employee:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật nhân viên' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng Nhân sự (HR) mới có quyền xóa nhân sự' }, { status: 403 });
    }

    const { id } = await params;
    const empId = parseInt(id, 10);
    if (isNaN(empId)) {
      return NextResponse.json({ error: 'ID nhân sự không hợp lệ' }, { status: 400 });
    }

    if (session.employeeId === empId) {
      return NextResponse.json({ error: 'Không thể tự xóa tài khoản đang đăng nhập!' }, { status: 400 });
    }

    // Check if employee is manager of others
    const subordinateCount = await prisma.employee.count({
      where: { managerId: empId },
    });

    if (subordinateCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa nhân viên này vì đang quản lý ${subordinateCount} nhân sự cấp dưới! Vui lòng thay đổi người quản lý trước.` },
        { status: 400 }
      );
    }

    const formCount = await prisma.evaluationForm.count({
      where: { employeeId: empId },
    });

    if (formCount > 0) {
      return NextResponse.json(
        { error: `Nhân sự này đã có ${formCount} phiếu đánh giá lịch sử! Hãy chuyển trạng thái sang "Ngừng hoạt động" thay vì xóa cứng để bảo toàn dữ liệu.` },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findUnique({
      where: { id: empId },
    });

    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên!' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.delete({
        where: { id: empId },
      });
      if (employee.userId) {
        await tx.user.delete({
          where: { id: employee.userId },
        });
      }
    });

    return NextResponse.json({ message: 'Xóa nhân sự thành công!' });
  } catch (error) {
    console.error('Error deleting employee:', error);
    return NextResponse.json({ error: 'Lỗi xóa nhân sự' }, { status: 500 });
  }
}
