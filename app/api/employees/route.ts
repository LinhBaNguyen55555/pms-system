import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Tài khoản nhân viên không có quyền truy cập danh sách nhân sự toàn công ty!' },
        { status: 403 }
      );
    }
    if (session.role === 'MANAGER' && !session.employeeId) {
      return NextResponse.json(
        { error: 'Tài khoản quản lý chưa liên kết hồ sơ nhân sự!' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.trim() || '';
    const departmentId = searchParams.get('departmentId');
    const positionId = searchParams.get('positionId');
    const managerId = searchParams.get('managerId');
    const status = searchParams.get('status');

    if (session.role === 'MANAGER' && managerId && managerId !== 'all') {
      const parsedFilterMgr = parsePositiveInt(managerId);
      if (!parsedFilterMgr) {
        return NextResponse.json({ error: 'Mã quản lý lọc không hợp lệ' }, { status: 400 });
      }
      if (parsedFilterMgr !== session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn chỉ được phép truy xuất danh sách nhân sự thuộc phạm vi quản lý trực tiếp của mình!' },
          { status: 403 }
        );
      }
    }

    const filterConditions: Prisma.EmployeeWhereInput[] = [];

    if (session.role === 'MANAGER') {
      filterConditions.push({
        OR: [{ managerId: session.employeeId }, { id: session.employeeId }],
      });
    }

    if (status === 'active') {
      filterConditions.push({ isActive: true });
    } else if (status === 'inactive') {
      filterConditions.push({ isActive: false });
    }

    if (search) {
      filterConditions.push({
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    if (departmentId && departmentId !== 'all') {
      const parsedDeptId = parsePositiveInt(departmentId);
      if (!parsedDeptId) {
        return NextResponse.json({ error: 'Mã phòng ban lọc không hợp lệ' }, { status: 400 });
      }
      filterConditions.push({ departmentId: parsedDeptId });
    }

    if (positionId && positionId !== 'all') {
      const parsedPosId = parsePositiveInt(positionId);
      if (!parsedPosId) {
        return NextResponse.json({ error: 'Mã chức danh lọc không hợp lệ' }, { status: 400 });
      }
      filterConditions.push({ positionId: parsedPosId });
    }

    if (managerId && managerId !== 'all') {
      const parsedMgrId = parsePositiveInt(managerId);
      if (!parsedMgrId) {
        return NextResponse.json({ error: 'Mã quản lý lọc không hợp lệ' }, { status: 400 });
      }
      filterConditions.push({ managerId: parsedMgrId });
    }

    const where: Prisma.EmployeeWhereInput =
      filterConditions.length > 0 ? { AND: filterConditions } : {};

    const employees = await prisma.employee.findMany({
      relationLoadStrategy: 'join',
      where,
      include: {
        department: true,
        position: true,
        manager: {
          select: {
            id: true,
            fullName: true,
            code: true,
            email: true,
          },
        },
        user: {
          select: {
            username: true,
            role: {
              select: {
                name: true,
                description: true,
              },
            },
          },
        },
        _count: {
          select: {
            subordinates: true,
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    const formatted = employees.map((emp) => ({
      id: emp.id,
      code: emp.code,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      departmentId: emp.departmentId,
      department: emp.department,
      positionId: emp.positionId,
      position: emp.position,
      managerId: emp.managerId,
      manager: emp.manager,
      subordinateCount: emp._count.subordinates,
      userId: emp.userId,
      username: emp.user?.username,
      isActive: emp.isActive,
      role: emp.user?.role?.name || 'EMPLOYEE',
      roleDescription: emp.user?.role?.description,
      createdAt: emp.createdAt,
    }));

    return NextResponse.json(formatted);
  } catch (error) {
    console.error('Error fetching employees:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách nhân sự' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền tạo mới hồ sơ nhân sự' }, { status: 403 });
    }

    let data: Record<string, unknown>;
    try {
      data = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON!' }, { status: 400 });
    }

    const rawCode = typeof data.code === 'string' ? data.code : '';
    const rawFullName = typeof data.fullName === 'string' ? data.fullName : '';
    const rawEmail = typeof data.email === 'string' ? data.email : '';
    const rawPhone = typeof data.phone === 'string' ? data.phone.trim() : null;
    const parsedDeptId = parsePositiveInt(data.departmentId as string | number | null | undefined);
    const parsedPosId = parsePositiveInt(data.positionId as string | number | null | undefined);
    const hasManager = data.managerId !== undefined && data.managerId !== null && data.managerId !== '';
    const parsedMgrId = hasManager
      ? parsePositiveInt(data.managerId as string | number | null | undefined)
      : null;
    const isActive = typeof data.isActive === 'boolean' ? data.isActive : true;
    const role = typeof data.role === 'string' && data.role.trim() ? data.role.trim().toUpperCase() : 'EMPLOYEE';
    const password = typeof data.password === 'string' && data.password.length > 0 ? data.password : 'password123';

    const cleanCode = rawCode.trim().toUpperCase();
    const cleanFullName = rawFullName.trim();
    const cleanEmail = rawEmail.trim().toLowerCase();

    if (!cleanCode || !cleanFullName || !cleanEmail || !parsedDeptId || !parsedPosId) {
      return NextResponse.json(
        { error: 'Vui lòng điền đủ các trường bắt buộc (Mã NV, họ tên, email, phòng ban, chức danh)!' },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Địa chỉ email không đúng định dạng!' }, { status: 400 });
    }
    if (hasManager && !parsedMgrId) {
      return NextResponse.json({ error: 'Mã người quản lý trực tiếp không hợp lệ!' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Mật khẩu tài khoản phải có tối thiểu 6 ký tự!' }, { status: 400 });
    }

    const username = `emp_${cleanCode.toLowerCase()}`;

    // Check duplicates and FK existence
    const [existingCode, existingEmail, existingUsername, deptExists, posExists, mgrExists, targetRole] =
      await Promise.all([
        prisma.employee.findUnique({ where: { code: cleanCode } }),
        prisma.employee.findUnique({ where: { email: cleanEmail } }),
        prisma.user.findUnique({ where: { username } }),
        prisma.department.findUnique({ where: { id: parsedDeptId }, select: { id: true } }),
        prisma.position.findUnique({ where: { id: parsedPosId }, select: { id: true } }),
        parsedMgrId
          ? prisma.employee.findUnique({ where: { id: parsedMgrId }, select: { id: true } })
          : Promise.resolve(null),
        prisma.role.findUnique({ where: { name: role } }),
      ]);

    if (existingCode) {
      return NextResponse.json({ error: `Mã nhân viên "${cleanCode}" đã tồn tại!` }, { status: 400 });
    }
    if (existingEmail) {
      return NextResponse.json({ error: `Email "${cleanEmail}" đã được sử dụng!` }, { status: 400 });
    }
    if (existingUsername) {
      return NextResponse.json({ error: `Tên đăng nhập "${username}" đã tồn tại trong hệ thống!` }, { status: 400 });
    }
    if (!deptExists) {
      return NextResponse.json({ error: 'Phòng ban đã chọn không tồn tại!' }, { status: 400 });
    }
    if (!posExists) {
      return NextResponse.json({ error: 'Chức danh đã chọn không tồn tại!' }, { status: 400 });
    }
    if (parsedMgrId && !mgrExists) {
      return NextResponse.json({ error: 'Người quản lý trực tiếp đã chọn không tồn tại!' }, { status: 400 });
    }
    if (!targetRole) {
      return NextResponse.json({ error: `Vai trò "${role}" không hợp lệ!` }, { status: 400 });
    }

    // Hash default password
    const hashedPassword = await hashPassword(password);

    // Create User & Employee in a transaction
    const newEmployee = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          password: hashedPassword,
          roleId: targetRole.id,
        },
      });

      return tx.employee.create({
        data: {
          code: cleanCode,
          fullName: cleanFullName,
          email: cleanEmail,
          phone: rawPhone || null,
          departmentId: parsedDeptId,
          positionId: parsedPosId,
          managerId: parsedMgrId,
          isActive,
          userId: user.id,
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

    return NextResponse.json(newEmployee, { status: 201 });
  } catch (error) {
    console.error('Error creating employee:', error);
    return NextResponse.json({ error: 'Lỗi thêm mới nhân viên' }, { status: 500 });
  }
}
