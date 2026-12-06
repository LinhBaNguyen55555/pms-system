import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Bảng Dashboard theo dõi tiến độ nộp phiếu có phân quyền phạm vi HR vs MANAGER (US-03.4)
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Chỉ trưởng bộ phận hoặc hội đồng nhân sự (HR) mới có quyền xem tiến độ đánh giá' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    // HR xem toàn công ty; MANAGER chỉ xem nhân sự trực thuộc quyền quản lý của mình
    const empWhere =
      session.role === 'MANAGER'
        ? { isActive: true, managerId: session.employeeId ?? -1 }
        : { isActive: true };

    const [period, departments] = await Promise.all([
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
      prisma.department.findMany({
        relationLoadStrategy: 'join',
        include: {
          employees: {
            where: empWhere,
            select: {
              id: true,
              code: true,
              fullName: true,
              email: true,
              position: { select: { name: true, code: true } },
              evaluationForms: {
                where: { periodId },
                select: {
                  id: true,
                  status: true,
                  selfTotalScore: true,
                  managerTotalScore: true,
                  finalGrade: true,
                  updatedAt: true,
                },
              },
            },
            orderBy: { code: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const now = new Date();
    const selfDeadline = new Date(period.selfReviewDeadline);
    const mgrDeadline = new Date(period.managerReviewDeadline);
    const isClosed = period.status === 'CLOSED';
    const isSelfReviewLocked = now > selfDeadline || isClosed;
    const isManagerReviewLocked = now > mgrDeadline || isClosed;

    const daysUntilSelfDeadline = Math.ceil((selfDeadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const daysUntilMgrDeadline = Math.ceil((mgrDeadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    const visibleDepartments =
      session.role === 'MANAGER'
        ? departments.filter((d) => d.employees.length > 0)
        : departments;

    let totalEmployees = 0;
    let totalForms = 0;
    let notStartedTotal = 0;
    let selfSubmittedTotal = 0;
    let managerReviewedTotal = 0;

    const departmentStats = visibleDepartments.map((dept) => {
      const head = dept.employees.find((e) => e.position?.code === 'HEAD');
      const staffList = dept.employees.map((emp) => {
        const form = emp.evaluationForms[0] || null;
        const status = form?.status || 'NOT_STARTED';

        return {
          id: emp.id,
          code: emp.code,
          fullName: emp.fullName,
          email: emp.email,
          position: emp.position?.name || 'Nhân viên',
          formId: form?.id || null,
          status,
          selfTotalScore: form?.selfTotalScore ?? null,
          managerTotalScore: form?.managerTotalScore ?? null,
          finalGrade: form?.finalGrade || null,
          updatedAt: form?.updatedAt || null,
        };
      });

      const totalInDept = staffList.length;
      totalEmployees += totalInDept;

      let notStarted = 0;
      let selfSubmitted = 0;
      let managerReviewed = 0;

      for (const s of staffList) {
        if (s.formId) totalForms++;
        if (s.status === 'NOT_STARTED' || s.status === 'DRAFT') {
          notStarted++;
          notStartedTotal++;
        } else if (s.status === 'SELF_SUBMITTED') {
          selfSubmitted++;
          selfSubmittedTotal++;
        } else if (s.status === 'MANAGER_REVIEWED' || s.status === 'COMPLETED') {
          managerReviewed++;
          managerReviewedTotal++;
        }
      }

      const submittedCount = selfSubmitted + managerReviewed;
      const submissionRate = totalInDept > 0 ? Math.round((submittedCount / totalInDept) * 100) : 0;
      const reviewRate = totalInDept > 0 ? Math.round((managerReviewed / totalInDept) * 100) : 0;

      let statusTag = 'Chậm tiến độ';
      let statusColor = 'red';
      if (submissionRate === 100 && reviewRate === 100 && totalInDept > 0) {
        statusTag = 'Hoàn tất 100%';
        statusColor = 'green';
      } else if (submissionRate >= 80) {
        statusTag = 'Tiến độ tốt';
        statusColor = 'blue';
      } else if (submissionRate >= 50) {
        statusTag = 'Cần đôn đốc';
        statusColor = 'gold';
      }

      return {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        headName: head ? head.fullName : session.role === 'MANAGER' ? session.fullName || 'Trưởng bộ phận' : 'Chưa bổ nhiệm',
        headCode: head ? head.code : '',
        totalStaff: totalInDept,
        notStarted,
        selfSubmitted,
        managerReviewed,
        submissionRate,
        reviewRate,
        statusTag,
        statusColor,
        staffList,
      };
    });

    const companySubmissionRate =
      totalForms > 0 ? Math.round(((selfSubmittedTotal + managerReviewedTotal) / totalForms) * 100) : 0;
    const companyReviewRate =
      totalForms > 0 ? Math.round((managerReviewedTotal / totalForms) * 100) : 0;

    return NextResponse.json({
      period: {
        id: period.id,
        name: period.name,
        status: period.status,
        startDate: period.startDate,
        endDate: period.endDate,
        selfReviewDeadline: period.selfReviewDeadline,
        managerReviewDeadline: period.managerReviewDeadline,
        isSelfReviewLocked,
        isManagerReviewLocked,
        daysUntilSelfDeadline,
        daysUntilMgrDeadline,
      },
      summary: {
        totalEmployees,
        totalForms,
        notStartedTotal,
        selfSubmittedTotal,
        managerReviewedTotal,
        companySubmissionRate,
        companyReviewRate,
      },
      departments: departmentStats,
    });
  } catch (error) {
    console.error('Error fetching progress dashboard:', error);
    return NextResponse.json({ error: 'Lỗi tải dữ liệu tiến độ nộp phiếu' }, { status: 500 });
  }
}
