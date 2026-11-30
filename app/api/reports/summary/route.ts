import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { buildEvaluationReport } from '@/lib/report-utils';

// GET /api/reports/summary?periodId=...&departmentId=...&grade=...&status=...&quotaA=20
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Chỉ Hội đồng Nhân sự (HR) hoặc Trưởng bộ phận mới có quyền xem Dashboard thống kê!' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const departmentIdParam = searchParams.get('departmentId');
    const gradeParam = searchParams.get('grade');
    const statusParam = searchParams.get('status');
    const quotaAParam = searchParams.get('quotaA');

    let periodId = periodIdParam ? parseInt(periodIdParam, 10) : NaN;
    if (isNaN(periodId)) {
      const openPeriod = await prisma.appraisalPeriod.findFirst({
        where: { status: { in: ['OPEN', 'REVIEWING'] } },
        orderBy: { id: 'desc' },
      });
      const fallback = openPeriod || (await prisma.appraisalPeriod.findFirst({ orderBy: { id: 'desc' } }));
      if (!fallback) {
        return NextResponse.json({ error: 'Chưa có kỳ đánh giá nào trong hệ thống' }, { status: 404 });
      }
      periodId = fallback.id;
    }

    const departmentId =
      departmentIdParam && departmentIdParam !== 'all'
        ? parseInt(departmentIdParam, 10)
        : null;
    const quotaA = quotaAParam ? Math.max(1, Math.min(100, parseFloat(quotaAParam) || 20)) : 20;

    const report = await buildEvaluationReport({
      periodId,
      departmentId: session.role === 'MANAGER' ? null : departmentId,
      managerEmployeeId: session.role === 'MANAGER' ? session.employeeId || null : null,
      grade: gradeParam || 'ALL',
      status: statusParam || 'ALL',
      quotaA,
    });

    if (!report) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    return NextResponse.json(report);
  } catch (error) {
    console.error('Error building evaluation summary report:', error);
    return NextResponse.json({ error: 'Lỗi tổng hợp báo cáo thống kê' }, { status: 500 });
  }
}
