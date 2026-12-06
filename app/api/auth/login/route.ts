import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { comparePassword, signToken } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu đăng nhập không hợp lệ!' }, { status: 400 });
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu!' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      relationLoadStrategy: 'join',
      where: { username },
      select: {
        id: true,
        username: true,
        password: true,
        role: {
          select: { name: true, description: true },
        },
        employee: {
          select: {
            id: true,
            code: true,
            fullName: true,
            email: true,
            phone: true,
            isActive: true,
            departmentId: true,
            department: { select: { id: true, name: true, code: true } },
            position: { select: { id: true, name: true, code: true } },
            manager: { select: { id: true, code: true, fullName: true, email: true } },
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'Tài khoản không tồn tại!' }, { status: 401 });
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      return NextResponse.json({ error: 'Mật khẩu không chính xác!' }, { status: 401 });
    }

    if (user.employee && user.employee.isActive === false) {
      return NextResponse.json(
        { error: 'Tài khoản nhân sự này đã ngừng hoạt động. Vui lòng liên hệ phòng nhân sự (HR)!' },
        { status: 403 }
      );
    }

    const tokenPayload = {
      userId: user.id,
      username: user.username,
      role: user.role.name,
      employeeId: user.employee?.id,
      fullName: user.employee?.fullName || user.username,
      departmentId: user.employee?.departmentId,
      departmentName: user.employee?.department?.name,
      isActive: user.employee?.isActive ?? true,
    };

    const fullUser = {
      ...tokenPayload,
      roleDescription: user.role.description,
      code: user.employee?.code,
      email: user.employee?.email,
      phone: user.employee?.phone,
      department: user.employee?.department,
      position: user.employee?.position,
      manager: user.employee?.manager,
    };

    const token = await signToken(tokenPayload);

    const response = NextResponse.json({
      message: 'Đăng nhập thành công!',
      user: fullUser,
      token,
    });

    response.cookies.set('pms_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Có lỗi xảy ra khi đăng nhập!' }, { status: 500 });
  }
}
