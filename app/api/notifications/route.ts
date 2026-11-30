import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Lấy danh sách thông báo nội bộ cho nhân sự đang đăng nhập
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    if (!session.employeeId) {
      return NextResponse.json({ notifications: [], unreadCount: 0 });
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { employeeId: session.employeeId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.notification.count({
        where: { employeeId: session.employeeId, isRead: false },
      }),
    ]);

    return NextResponse.json({ notifications, unreadCount });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách thông báo' }, { status: 500 });
  }
}

// PUT: Đánh dấu đã đọc 1 thông báo hoặc tất cả thông báo của tài khoản hiện tại
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const body = await request.json();

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { employeeId: session.employeeId, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ message: 'Đã đánh dấu đọc toàn bộ thông báo' });
    }

    const notifId = parsePositiveInt(body.id);
    if (!notifId) {
      return NextResponse.json({ error: 'Mã thông báo không hợp lệ' }, { status: 400 });
    }

    const existing = await prisma.notification.findUnique({
      where: { id: notifId },
      select: { id: true, employeeId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy thông báo' }, { status: 404 });
    }

    if (existing.employeeId !== session.employeeId) {
      return NextResponse.json({ error: 'Không có quyền cập nhật thông báo của người khác' }, { status: 403 });
    }

    await prisma.notification.update({
      where: { id: notifId },
      data: { isRead: true },
    });

    return NextResponse.json({ message: 'Đã đánh dấu đã đọc' });
  } catch (error) {
    console.error('Error updating notification:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật thông báo' }, { status: 500 });
  }
}
