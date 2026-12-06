import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, getSession } from '@/lib/auth';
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

    const { id } = await params;
    const empId = parsePositiveInt(id);
    if (!empId) {
      return NextResponse.json({ error: 'ID nhân sự không hợp lệ' }, { status: 400 });
    }

    // Only HR or the employee themselves can update profile
    if (session.role !== 'HR' && session.employeeId !== empId) {
      return NextResponse.json({ error: 'Không có quyền chỉnh sửa hồ sơ nhân sự này' }, { status: 403 });
    }

    const currentEmp = await prisma.employee.findUnique({
      where: { id: empId },
      include: { user: { include: { role: true } } },
    });

    if (!currentEmp) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên!' }, { status: 404 });
    }

    let data: Record<string, unknown>;
    try {
      data = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON!' }, { status: 400 });
    }

    const isHr = session.role === 'HR';
    if (!isHr) {
      const restrictedFields = [
        'role',
        'code',
        'email',
        'departmentId',
        'positionId',
        'managerId',
        'isActive',
        'password',
      ] as const;
      const attemptedRestricted = restrictedFields.some((field) => data[field] !== undefined);
      if (attemptedRestricted) {
        return NextResponse.json(
          { error: 'Bạn chỉ được phép cập nhật họ tên và số điện thoại cá nhân!' },
          { status: 403 }
        );
      }
    }

    const cleanCode =
      isHr && typeof data.code === 'string' && data.code.trim()
        ? data.code.trim().toUpperCase()
        : currentEmp.code;
    const fullName =
      typeof data.fullName === 'string' && data.fullName.trim()
        ? data.fullName.trim()
        : currentEmp.fullName;
    const cleanEmail =
      isHr && typeof data.email === 'string' && data.email.trim()
        ? data.email.trim().toLowerCase()
        : currentEmp.email;
    const phone =
      data.phone !== undefined
        ? typeof data.phone === 'string' && data.phone.trim()
          ? data.phone.trim()
          : null
        : currentEmp.phone;

    let departmentId = currentEmp.departmentId;
    if (isHr && data.departmentId !== undefined) {
      const parsedDeptId = parsePositiveInt(data.departmentId as string | number | null | undefined);
      if (!parsedDeptId) {
        return NextResponse.json({ error: 'Mã phòng ban không hợp lệ!' }, { status: 400 });
      }
      departmentId = parsedDeptId;
    }

    let positionId = currentEmp.positionId;
    if (isHr && data.positionId !== undefined) {
      const parsedPosId = parsePositiveInt(data.positionId as string | number | null | undefined);
      if (!parsedPosId) {
        return NextResponse.json({ error: 'Mã chức danh không hợp lệ!' }, { status: 400 });
      }
      positionId = parsedPosId;
    }

    // Preserve currentEmp.managerId if data.managerId is omitted (e.g. soft lock toggle)
    let managerId = currentEmp.managerId;
    if (isHr && data.managerId !== undefined) {
      if (data.managerId === null || data.managerId === '') {
        managerId = null;
      } else {
        const parsedMgrId = parsePositiveInt(data.managerId as string | number | null | undefined);
        if (!parsedMgrId) {
          return NextResponse.json({ error: 'Mã người quản lý trực tiếp không hợp lệ!' }, { status: 400 });
        }
        managerId = parsedMgrId;
      }
    }

    const isActive =
      isHr && typeof data.isActive === 'boolean' ? data.isActive : currentEmp.isActive;
    const role = isHr && typeof data.role === 'string' ? data.role.trim().toUpperCase() : undefined;
    const password = isHr && typeof data.password === 'string' && data.password.length > 0 ? data.password : undefined;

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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Địa chỉ email không đúng định dạng!' }, { status: 400 });
    }
    if (password && password.length < 6) {
      return NextResponse.json({ error: 'Mật khẩu mới phải có tối thiểu 6 ký tự!' }, { status: 400 });
    }

    // Prevent employee from being their own manager
    if (managerId && managerId === empId) {
      return NextResponse.json(
        { error: 'Nhân viên không thể tự làm quản lý trực tiếp của chính mình!' },
        { status: 400 }
      );
    }

    // Check duplicate code / email and FK existence
    const [existingCode, existingEmail, deptExists, posExists, roleRecord] = await Promise.all([
      prisma.employee.findFirst({
        where: { code: cleanCode, NOT: { id: empId } },
      }),
      prisma.employee.findFirst({
        where: { email: cleanEmail, NOT: { id: empId } },
      }),
      prisma.department.findUnique({ where: { id: departmentId }, select: { id: true } }),
      prisma.position.findUnique({ where: { id: positionId }, select: { id: true } }),
      role ? prisma.role.findUnique({ where: { name: role } }) : Promise.resolve(null),
    ]);

    if (existingCode) {
      return NextResponse.json({ error: `Mã nhân viên "${cleanCode}" đã tồn tại!` }, { status: 400 });
    }
    if (existingEmail) {
      return NextResponse.json({ error: `Email "${cleanEmail}" đã được sử dụng!` }, { status: 400 });
    }
    if (!deptExists) {
      return NextResponse.json({ error: 'Phòng ban đã chọn không tồn tại!' }, { status: 400 });
    }
    if (!posExists) {
      return NextResponse.json({ error: 'Chức danh đã chọn không tồn tại!' }, { status: 400 });
    }
    if (role && !roleRecord) {
      return NextResponse.json({ error: `Vai trò "${role}" không hợp lệ!` }, { status: 400 });
    }

    // Check manager existence and guard against multi-hop manager hierarchy cycles (A -> B -> ... -> A)
    if (managerId !== null) {
      const visited = new Set<number>([empId]);
      let cursor: number | null = managerId;
      while (cursor !== null) {
        if (visited.has(cursor)) {
          return NextResponse.json(
            { error: 'Không thể thiết lập vòng lặp phân cấp quản lý trực tiếp!' },
            { status: 400 }
          );
        }
        visited.add(cursor);
        const ancestor: { id: number; managerId: number | null } | null =
          await prisma.employee.findUnique({
            where: { id: cursor },
            select: { id: true, managerId: true },
          });
        if (!ancestor) {
          return NextResponse.json(
            { error: 'Người quản lý trực tiếp đã chọn không tồn tại!' },
            { status: 400 }
          );
        }
        cursor = ancestor.managerId;
      }
    }

    const updatedEmployee = await prisma.$transaction(async (tx) => {
      // Update User if HR specified role/password changes
      if (currentEmp.userId && isHr) {
        const updateUserData: { roleId?: number; password?: string } = {};
        if (roleRecord) {
          updateUserData.roleId = roleRecord.id;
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
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền xóa nhân sự' }, { status: 403 });
    }

    const { id } = await params;
    const empId = parsePositiveInt(id);
    if (!empId) {
      return NextResponse.json({ error: 'ID nhân sự không hợp lệ' }, { status: 400 });
    }

    if (session.employeeId === empId) {
      return NextResponse.json({ error: 'Không thể tự xóa tài khoản đang đăng nhập!' }, { status: 400 });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: empId },
    });

    if (!employee) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên!' }, { status: 404 });
    }

    const [
      subordinateCount,
      formCount,
      goalCount,
      catalogCount,
      feedbackCount,
      commentCount,
      approvalLogCount,
    ] = await Promise.all([
      prisma.employee.count({ where: { managerId: empId } }),
      prisma.evaluationForm.count({ where: { employeeId: empId } }),
      prisma.employeeGoal.count({
        where: { OR: [{ employeeId: empId }, { reviewedById: empId }, { assignedById: empId }] },
      }),
      prisma.goalCatalog.count({ where: { createdById: empId } }),
      prisma.evaluationFeedback.count({ where: { employeeId: empId } }),
      prisma.discussionComment.count({ where: { authorId: empId } }),
      employee.userId
        ? prisma.approvalLog.count({ where: { actorId: employee.userId } })
        : Promise.resolve(0),
    ]);

    if (subordinateCount > 0) {
      return NextResponse.json(
        {
          error: `Không thể xóa nhân viên này vì đang quản lý ${subordinateCount} nhân sự cấp dưới! Vui lòng thay đổi người quản lý trước.`,
        },
        { status: 400 }
      );
    }

    if (
      formCount > 0 ||
      goalCount > 0 ||
      catalogCount > 0 ||
      feedbackCount > 0 ||
      commentCount > 0 ||
      approvalLogCount > 0
    ) {
      return NextResponse.json(
        {
          error:
            'Nhân sự này đã phát sinh dữ liệu lịch sử đánh giá/KPI! Hãy chuyển trạng thái sang "Ngừng hoạt động" thay vì xóa cứng để bảo toàn dữ liệu.',
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.notification.deleteMany({ where: { employeeId: empId } });
      await tx.employee.delete({ where: { id: empId } });
      if (employee.userId) {
        await tx.user.delete({ where: { id: employee.userId } });
      }
    });

    return NextResponse.json({ message: 'Xóa nhân sự thành công!' });
  } catch (error) {
    console.error('Error deleting employee:', error);
    return NextResponse.json({ error: 'Lỗi xóa nhân sự' }, { status: 500 });
  }
}
