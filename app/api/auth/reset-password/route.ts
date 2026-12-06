import { NextResponse } from 'next/server';
import { getCurrentUser, hashPassword } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập!' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền cấp lại mật khẩu!' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON!' }, { status: 400 });
    }

    const employeeId = parsePositiveInt(body?.employeeId as string | number | null | undefined);
    if (!employeeId) {
      return NextResponse.json({ error: 'Mã định danh nhân viên không hợp lệ!' }, { status: 400 });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { user: true },
    });

    if (!employee || !employee.userId) {
      return NextResponse.json({ error: 'Nhân viên này chưa có tài khoản hệ thống!' }, { status: 404 });
    }

    const defaultPassword = 'password123';
    const hashedPassword = await hashPassword(defaultPassword);

    await prisma.user.update({
      where: { id: employee.userId },
      data: { password: hashedPassword },
    });

    return NextResponse.json({
      message: `Đã cấp lại mật khẩu mặc định (${defaultPassword}) cho nhân viên ${employee.fullName} (${employee.code})!`,
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return NextResponse.json({ error: 'Có lỗi xảy ra khi cấp lại mật khẩu!' }, { status: 500 });
  }
}
