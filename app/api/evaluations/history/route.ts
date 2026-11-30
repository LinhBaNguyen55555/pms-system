import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { evaluationFormInclude } from '@/lib/evaluation-utils';

// GET /api/evaluations/history — Lấy lịch sử đánh giá qua các kỳ của chính nhân sự (hoặc theo employeeId cho HR)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const empParam = searchParams.get('employeeId');
    let targetEmpId = session.employeeId;

    if (empParam) {
      const parsed = parseInt(empParam, 10);
      if (session.role !== 'HR' && parsed !== session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn không có quyền xem lịch sử đánh giá của nhân viên khác!' },
          { status: 403 }
        );
      }
      targetEmpId = parsed;
    }

    if (!targetEmpId) {
      return NextResponse.json({ forms: [] });
    }

    const forms = await prisma.evaluationForm.findMany({
      where: { employeeId: targetEmpId },
      include: {
        ...evaluationFormInclude,
        feedbacks: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [{ periodId: 'desc' }],
    });

    return NextResponse.json({ forms });
  } catch (error) {
    console.error('Error fetching evaluation history:', error);
    return NextResponse.json({ error: 'Lỗi tải lịch sử đánh giá' }, { status: 500 });
  }
}
