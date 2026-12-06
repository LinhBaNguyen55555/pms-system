import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

// GET: Danh sách phiên phúc khảo / khiếu nại kết quả dành cho Hội đồng nhân sự (HR) hoặc Trưởng bộ phận (MANAGER)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Bạn không có quyền truy cập danh sách xử lý khiếu nại & Phúc khảo!' },
        { status: 403 }
      );
    }
    if (session.role === 'MANAGER' && !session.employeeId) {
      return NextResponse.json(
        { error: 'Tài khoản quản lý chưa gắn hồ sơ nhân sự hợp lệ' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const statusParam = searchParams.get('status');
    const departmentIdParam = searchParams.get('departmentId');

    let periodIdFilter: number | null = null;
    if (periodIdParam && periodIdParam !== 'ALL') {
      periodIdFilter = parsePositiveInt(periodIdParam);
      if (!periodIdFilter) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
    }

    let departmentIdFilter: number | null = null;
    if (departmentIdParam && departmentIdParam !== 'ALL') {
      departmentIdFilter = parsePositiveInt(departmentIdParam);
      if (!departmentIdFilter) {
        return NextResponse.json({ error: 'Mã phòng ban không hợp lệ' }, { status: 400 });
      }
    }

    const where: Prisma.EvaluationFeedbackWhereInput = {};
    if (session.role === 'MANAGER') {
      where.employee = { managerId: session.employeeId! };
    } else if (departmentIdFilter !== null) {
      where.employee = { departmentId: departmentIdFilter };
    }

    if (periodIdFilter !== null) {
      where.form = { periodId: periodIdFilter };
    }

    const [allScoped, gradingScales] = await Promise.all([
      prisma.evaluationFeedback.findMany({
        relationLoadStrategy: 'join',
        where,
        include: {
          employee: {
            select: {
              id: true,
              code: true,
              fullName: true,
              email: true,
              managerId: true,
              department: { select: { id: true, name: true, code: true } },
              position: { select: { id: true, name: true, code: true } },
              manager: { select: { id: true, code: true, fullName: true } },
            },
          },
          form: {
            select: {
              id: true,
              periodId: true,
              status: true,
              selfTotalScore: true,
              managerTotalScore: true,
              finalScore: true,
              finalGrade: true,
              managerNote: true,
              councilNote: true,
              confirmedAt: true,
              period: {
                select: {
                  id: true,
                  name: true,
                  startDate: true,
                  endDate: true,
                  status: true,
                },
              },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
    ]);

    const counts = {
      total: allScoped.length,
      pending: allScoped.filter((f) => f.status === 'PENDING').length,
      resolved: allScoped.filter((f) => f.status === 'RESOLVED').length,
      rejected: allScoped.filter((f) => f.status === 'REJECTED').length,
    };

    const feedbacks =
      statusParam && statusParam !== 'ALL'
        ? allScoped.filter((f) => f.status === statusParam)
        : allScoped;

    return NextResponse.json({
      feedbacks,
      counts,
      gradingScales,
    });
  } catch (error) {
    console.error('Error fetching evaluation feedbacks:', error);
    return NextResponse.json(
      { error: 'Lỗi tải danh sách phiên phúc khảo & Khiếu nại' },
      { status: 500 }
    );
  }
}
