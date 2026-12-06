import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ user: null });
    }

    const user = await prisma.user.findUnique({
      relationLoadStrategy: 'join',
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        role: { select: { name: true, description: true } },
        employee: {
          select: {
            id: true,
            code: true,
            fullName: true,
            email: true,
            phone: true,
            isActive: true,
            department: { select: { id: true, name: true, code: true } },
            position: { select: { id: true, name: true, code: true } },
            manager: { select: { id: true, code: true, fullName: true, email: true } },
          },
        },
      },
    });

    if (!user || (user.employee && user.employee.isActive === false)) {
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({
      user: {
        userId: user.id,
        username: user.username,
        role: user.role.name,
        roleDescription: user.role.description,
        employeeId: user.employee?.id,
        code: user.employee?.code,
        fullName: user.employee?.fullName || user.username,
        email: user.employee?.email,
        phone: user.employee?.phone,
        isActive: user.employee?.isActive ?? true,
        department: user.employee?.department,
        position: user.employee?.position,
        manager: user.employee?.manager,
      },
    });
  } catch (error) {
    console.error('Auth me error:', error);
    return NextResponse.json({ user: null });
  }
}
