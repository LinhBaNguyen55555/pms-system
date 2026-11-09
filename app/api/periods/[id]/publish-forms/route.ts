import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// POST: Phát hành phiếu đánh giá tự động hàng loạt (US-03.2)
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền phát hành phiếu đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({
      where: { id: periodId },
    });

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    // 1. Quét danh sách toàn bộ nhân sự đang hoạt động
    const employees = await prisma.employee.findMany({
      include: {
        position: true,
        department: true,
      },
      orderBy: { id: 'asc' },
    });

    if (employees.length === 0) {
      return NextResponse.json({ error: 'Không có nhân sự nào trong hệ thống để phát hành phiếu' }, { status: 400 });
    }

    // 2. Lấy toàn bộ Mẫu phiếu đánh giá kèm tiêu chí chi tiết
    const templates = await prisma.appraisalTemplate.findMany({
      include: {
        items: true,
      },
    });

    if (templates.length === 0) {
      return NextResponse.json(
        { error: 'Chưa có Mẫu phiếu đánh giá nào trong hệ thống! Vui lòng tạo mẫu phiếu ở Phân hệ 2 trước.' },
        { status: 400 }
      );
    }

    // Bản đồ vị trí -> Mẫu phiếu
    const templateByPos: Record<number, typeof templates[0]> = {};
    for (const t of templates) {
      templateByPos[t.positionId] = t;
    }
    const defaultTemplate = templates[0];

    // 3. Lấy danh sách phiếu đã tồn tại trong kỳ này
    const existingForms = await prisma.evaluationForm.findMany({
      where: { periodId },
      select: { employeeId: true },
    });
    const existingEmpIds = new Set(existingForms.map((f) => f.employeeId));

    let createdCount = 0;
    let skippedCount = 0;
    const departmentBreakdown: Record<string, { total: number; created: number }> = {};

    // 4. Khởi tạo phiếu đánh giá tự động cho từng nhân sự
    for (const emp of employees) {
      const deptName = emp.department.name;
      if (!departmentBreakdown[deptName]) {
        departmentBreakdown[deptName] = { total: 0, created: 0 };
      }
      departmentBreakdown[deptName].total++;

      if (existingEmpIds.has(emp.id)) {
        skippedCount++;
        continue;
      }

      // Xác định mẫu phiếu phù hợp theo vị trí công việc
      const matchedTemplate = templateByPos[emp.positionId] || defaultTemplate;

      await prisma.evaluationForm.create({
        data: {
          employeeId: emp.id,
          periodId: period.id,
          templateId: matchedTemplate.id,
          status: 'NOT_STARTED', // Chưa làm
          details: {
            create: matchedTemplate.items.map((it) => ({
              criterionId: it.criterionId,
              weight: it.weight,
              selfScore: null,
              managerScore: null,
              note: null,
            })),
          },
        },
      });

      createdCount++;
      departmentBreakdown[deptName].created++;
    }

    // Nếu kỳ đang ở trạng thái DRAFT, chuyển sang OPEN
    if (period.status === 'DRAFT') {
      await prisma.appraisalPeriod.update({
        where: { id: period.id },
        data: { status: 'OPEN' },
      });
    }

    return NextResponse.json({
      message: `Đã phát hành thành công ${createdCount} phiếu đánh giá mới cho toàn bộ nhân sự!`,
      summary: {
        totalEmployees: employees.length,
        createdCount,
        skippedCount,
        departmentBreakdown,
      },
    });
  } catch (error) {
    console.error('Error auto-publishing evaluation forms:', error);
    return NextResponse.json({ error: 'Lỗi phát hành phiếu đánh giá' }, { status: 500 });
  }
}
