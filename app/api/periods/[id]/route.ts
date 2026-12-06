import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePeriodDateInput, parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Chi tiết một kỳ đánh giá
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({
      where: { id: periodId },
      include: {
        _count: {
          select: { evaluationForms: true },
        },
      },
    });

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const now = new Date();
    const isPastSelfDeadline = now > new Date(period.selfReviewDeadline);
    const isPastMgrDeadline = now > new Date(period.managerReviewDeadline);
    const isClosed = period.status === 'CLOSED';

    return NextResponse.json({
      period: {
        ...period,
        isPastSelfDeadline,
        isPastMgrDeadline,
        isClosed,
      },
    });
  } catch (error) {
    console.error('Error fetching period details:', error);
    return NextResponse.json({ error: 'Lỗi tải chi tiết kỳ đánh giá' }, { status: 500 });
  }
}

// PUT: Cập nhật kỳ đánh giá / Gia hạn mốc thời gian / Đóng mở kỳ (HR Only - US-03.3)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền chỉnh sửa kỳ đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const existingPeriod = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!existingPeriod) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (existingPeriod.status === 'CLOSED') {
      return NextResponse.json(
        {
          error:
            'Kỳ đánh giá đã được chốt sổ và khóa dữ liệu chỉ đọc (Read-only), không thể chỉnh sửa hoặc mở lại!',
        },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const { name, startDate, goalDeadline, selfReviewDeadline, managerReviewDeadline, endDate, status, gradeAQuota } = body;

    const dataToUpdate: Record<string, unknown> = {};

    if (name !== undefined) {
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      if (!trimmedName) {
        return NextResponse.json({ error: 'Tên kỳ đánh giá không được để trống' }, { status: 400 });
      }
      dataToUpdate.name = trimmedName;
    }

    let nextStatus = existingPeriod.status;
    if (status !== undefined && status !== null && status !== '') {
      const normalizedStatus = String(status).trim().toUpperCase();
      if (!['DRAFT', 'OPEN', 'REVIEWING', 'CLOSED'].includes(normalizedStatus)) {
        return NextResponse.json(
          { error: 'Trạng thái kỳ phải là DRAFT, OPEN, REVIEWING hoặc CLOSED!' },
          { status: 400 }
        );
      }
      dataToUpdate.status = normalizedStatus;
      nextStatus = normalizedStatus;
    }

    if (gradeAQuota !== undefined && gradeAQuota !== null && gradeAQuota !== '') {
      const parsedQuota = Number(gradeAQuota);
      if (!Number.isFinite(parsedQuota) || parsedQuota < 1 || parsedQuota > 100) {
        return NextResponse.json(
          { error: 'Hạn mức loại A phải nằm trong khoảng 1% đến 100%!' },
          { status: 400 }
        );
      }
      dataToUpdate.gradeAQuota = Math.round(parsedQuota * 10) / 10;
    }

    const hasDatePatch =
      startDate !== undefined ||
      goalDeadline !== undefined ||
      selfReviewDeadline !== undefined ||
      managerReviewDeadline !== undefined ||
      endDate !== undefined;

    if (hasDatePatch) {
      const start =
        startDate !== undefined ? parsePeriodDateInput(startDate, false) : existingPeriod.startDate;
      const selfDeadline =
        selfReviewDeadline !== undefined
          ? parsePeriodDateInput(selfReviewDeadline, true)
          : existingPeriod.selfReviewDeadline;
      const mgrDeadline =
        managerReviewDeadline !== undefined
          ? parsePeriodDateInput(managerReviewDeadline, true)
          : existingPeriod.managerReviewDeadline;
      const end =
        endDate !== undefined ? parsePeriodDateInput(endDate, true) : existingPeriod.endDate;

      let parsedGoalDeadline: Date | null = existingPeriod.goalDeadline;
      let goalDateInvalid = false;
      if (goalDeadline !== undefined) {
        if (goalDeadline === null || String(goalDeadline).trim() === '') {
          parsedGoalDeadline = null;
        } else {
          parsedGoalDeadline = parsePeriodDateInput(goalDeadline, true);
          if (!parsedGoalDeadline) goalDateInvalid = true;
        }
      }

      if (!start || !selfDeadline || !mgrDeadline || !end || goalDateInvalid) {
        return NextResponse.json({ error: 'Định dạng ngày tháng không hợp lệ' }, { status: 400 });
      }

      if (start >= selfDeadline) {
        return NextResponse.json({ error: 'Ngày mở kỳ phải trước hạn chót nhân viên tự đánh giá!' }, { status: 400 });
      }

      if (parsedGoalDeadline && (parsedGoalDeadline < start || parsedGoalDeadline > selfDeadline)) {
        return NextResponse.json(
          { error: 'Hạn đăng ký KPI đầu kỳ phải nằm từ ngày mở kỳ đến trước hoặc bằng hạn tự đánh giá!' },
          { status: 400 }
        );
      }

      if (selfDeadline >= mgrDeadline) {
        return NextResponse.json({ error: 'Hạn chót nhân viên tự đánh giá phải trước hạn chót quản lý duyệt!' }, { status: 400 });
      }

      if (mgrDeadline > end) {
        return NextResponse.json({ error: 'Hạn chót quản lý duyệt không được vượt quá ngày kết thúc kỳ!' }, { status: 400 });
      }

      if (startDate !== undefined) dataToUpdate.startDate = start;
      if (goalDeadline !== undefined) dataToUpdate.goalDeadline = parsedGoalDeadline;
      if (selfReviewDeadline !== undefined) dataToUpdate.selfReviewDeadline = selfDeadline;
      if (managerReviewDeadline !== undefined) dataToUpdate.managerReviewDeadline = mgrDeadline;
      if (endDate !== undefined) dataToUpdate.endDate = end;
    }

    const isLockingNow = nextStatus === 'CLOSED';
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.appraisalPeriod.update({
        where: { id: periodId },
        data: dataToUpdate,
      });

      if (isLockingNow) {
        await tx.approvalLog.create({
          data: {
            periodId: periodId,
            action: 'PERIOD_LOCK',
            actorId: session.userId,
            previousState: existingPeriod.status,
            newState: 'CLOSED',
            comment: `Khóa sổ kỳ "${saved.name}" và chuyển toàn bộ dữ liệu sang chế độ chỉ đọc (Read-only)`,
            changes: [
              {
                label: 'Chế độ dữ liệu kỳ',
                before: existingPeriod.status,
                after: 'CLOSED (Read-only)',
              },
            ],
          },
        });
      }

      return saved;
    });

    return NextResponse.json({
      message: 'Cập nhật kỳ đánh giá thành công!',
      period: updated,
    });
  } catch (error) {
    console.error('Error updating appraisal period:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật kỳ đánh giá' }, { status: 500 });
  }
}

// DELETE: Xóa kỳ đánh giá (Chỉ khi chưa có phiếu đánh giá phát sinh)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền xóa kỳ đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const [existingPeriod, formCount, goalCount] = await Promise.all([
      prisma.appraisalPeriod.findUnique({ where: { id: periodId }, select: { status: true } }),
      prisma.evaluationForm.count({ where: { periodId } }),
      prisma.employeeGoal.count({ where: { periodId } }),
    ]);

    if (!existingPeriod) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (existingPeriod.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa dữ liệu chỉ đọc (Read-only), không thể xóa!' },
        { status: 403 }
      );
    }

    if (formCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa kỳ đánh giá này vì đã phát hành ${formCount} phiếu đánh giá cho nhân sự!` },
        { status: 400 }
      );
    }

    if (goalCount > 0) {
      return NextResponse.json(
        { error: `Không thể xóa kỳ đánh giá này vì đã có ${goalCount} mục tiêu KPI được đăng ký!` },
        { status: 400 }
      );
    }

    await prisma.appraisalPeriod.delete({
      where: { id: periodId },
    });

    return NextResponse.json({
      message: 'Đã xóa kỳ đánh giá thành công!',
    });
  } catch (error) {
    console.error('Error deleting appraisal period:', error);
    return NextResponse.json({ error: 'Lỗi xóa kỳ đánh giá' }, { status: 500 });
  }
}
