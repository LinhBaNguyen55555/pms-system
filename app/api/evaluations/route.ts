import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  ensureEvaluationFormForEmployee,
  evaluationFormInclude,
} from '@/lib/evaluation-utils';

// GET /api/evaluations?periodId=...&employeeId=...
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const employeeIdParam = searchParams.get('employeeId');
    const statusParam = searchParams.get('status');
    const roleFilter = searchParams.get('role');
    const mineParam = searchParams.get('mine');

    let periodId = periodIdParam ? parseInt(periodIdParam, 10) : NaN;
    if (isNaN(periodId)) {
      const openPeriod = await prisma.appraisalPeriod.findFirst({
        where: { status: { in: ['OPEN', 'REVIEWING'] } },
        orderBy: { id: 'desc' },
      });
      const fallbackPeriod = openPeriod || (await prisma.appraisalPeriod.findFirst({ orderBy: { id: 'desc' } }));
      if (!fallbackPeriod) {
        return NextResponse.json({ forms: [], period: null });
      }
      periodId = fallbackPeriod.id;
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    if (session.role === 'EMPLOYEE') {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Tài khoản chưa liên kết hồ sơ nhân viên' }, { status: 400 });
      }
      if (employeeIdParam && parseInt(employeeIdParam, 10) !== session.employeeId) {
        return NextResponse.json(
          { error: 'Bạn không có quyền xem phiếu đánh giá của người khác!' },
          { status: 403 }
        );
      }

      const myForm = await ensureEvaluationFormForEmployee(session.employeeId, periodId);
      return NextResponse.json({
        period,
        form: myForm,
        forms: myForm ? [myForm] : [],
      });
    }

    if (session.role === 'MANAGER') {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Tài khoản trưởng bộ phận chưa liên kết hồ sơ' }, { status: 400 });
      }

      if (mineParam === 'true') {
        const myForm = await ensureEvaluationFormForEmployee(session.employeeId, periodId);
        return NextResponse.json({
          period,
          form: myForm,
          forms: myForm ? [myForm] : [],
        });
      }

      // Đảm bảo mọi nhân viên trực thuộc đều có EvaluationForm trong kỳ này để Manager theo dõi
      const subordinates = await prisma.employee.findMany({
        where: { managerId: session.employeeId },
        select: { id: true },
      });

      const subIds = subordinates.map((s) => s.id);
      if (employeeIdParam) {
        const requestedId = parseInt(employeeIdParam, 10);
        if (!subIds.includes(requestedId) && requestedId !== session.employeeId) {
          return NextResponse.json(
            { error: 'Bạn không có quyền truy cập phiếu đánh giá của nhân viên ngoài phạm vi quản lý!' },
            { status: 403 }
          );
        }
      }

      const existingForms = await prisma.evaluationForm.findMany({
        where: { periodId, employeeId: { in: subIds } },
        select: { employeeId: true },
      });
      const existingEmpSet = new Set(existingForms.map((f) => f.employeeId));

      for (const sid of subIds) {
        if (!existingEmpSet.has(sid)) {
          await ensureEvaluationFormForEmployee(sid, periodId);
        }
      }

      const where: Record<string, unknown> = {
        periodId,
        employeeId: employeeIdParam ? parseInt(employeeIdParam, 10) : { in: subIds },
      };
      if (statusParam && statusParam !== 'all') {
        where.status = statusParam;
      }

      const forms = await prisma.evaluationForm.findMany({
        where,
        include: evaluationFormInclude,
        orderBy: [{ status: 'asc' }, { employeeId: 'asc' }],
      });

      return NextResponse.json({ period, forms });
    }

    // HR Council: xem toàn bộ danh sách theo kỳ (hoặc lọc theo role=MANAGER để chấm Trưởng bộ phận)
    if (roleFilter === 'MANAGER') {
      const managers = await prisma.employee.findMany({
        where: { user: { role: { name: 'MANAGER' } } },
        select: { id: true },
      });
      const mgrIds = managers.map((m) => m.id);
      const existingMgrForms = await prisma.evaluationForm.findMany({
        where: { periodId, employeeId: { in: mgrIds } },
        select: { employeeId: true },
      });
      const existingSet = new Set(existingMgrForms.map((f) => f.employeeId));
      for (const mid of mgrIds) {
        if (!existingSet.has(mid)) {
          await ensureEvaluationFormForEmployee(mid, periodId);
        }
      }
    }

    const where: Record<string, unknown> = { periodId };
    if (statusParam && statusParam !== 'all') {
      where.status = statusParam;
    }
    if (employeeIdParam && employeeIdParam !== 'all') {
      where.employeeId = parseInt(employeeIdParam, 10);
    }
    if (roleFilter && roleFilter !== 'all') {
      where.employee = { user: { role: { name: roleFilter } } };
    }

    const forms = await prisma.evaluationForm.findMany({
      where,
      include: evaluationFormInclude,
      orderBy: [{ updatedAt: 'desc' }],
    });

    return NextResponse.json({ period, forms });
  } catch (error) {
    console.error('Error fetching evaluation forms:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách phiếu đánh giá' }, { status: 500 });
  }
}
