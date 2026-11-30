import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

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
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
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
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền chỉnh sửa kỳ đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const { name, startDate, goalDeadline, selfReviewDeadline, managerReviewDeadline, endDate, status } = body;

    const dataToUpdate: Record<string, unknown> = {};

    if (name) dataToUpdate.name = name.trim();
    if (status) dataToUpdate.status = status;

    if (startDate && selfReviewDeadline && managerReviewDeadline && endDate) {
      const start = new Date(startDate);
      const selfDeadline = new Date(selfReviewDeadline);
      const mgrDeadline = new Date(managerReviewDeadline);
      const end = new Date(endDate);
      const parsedGoalDeadline =
        goalDeadline && String(goalDeadline).trim() !== '' ? new Date(goalDeadline) : null;

      if (
        isNaN(start.getTime()) ||
        isNaN(selfDeadline.getTime()) ||
        isNaN(mgrDeadline.getTime()) ||
        isNaN(end.getTime()) ||
        (parsedGoalDeadline && isNaN(parsedGoalDeadline.getTime()))
      ) {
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
        return NextResponse.json({ error: 'Hạn chót nhân viên tự đánh giá phải trước hạn chót Quản lý duyệt!' }, { status: 400 });
      }

      if (mgrDeadline > end) {
        return NextResponse.json({ error: 'Hạn chót Quản lý duyệt không được vượt quá ngày kết thúc kỳ!' }, { status: 400 });
      }

      dataToUpdate.startDate = start;
      if (goalDeadline !== undefined) {
        dataToUpdate.goalDeadline = parsedGoalDeadline;
      }
      dataToUpdate.selfReviewDeadline = selfDeadline;
      dataToUpdate.managerReviewDeadline = mgrDeadline;
      dataToUpdate.endDate = end;
    }

    const updated = await prisma.appraisalPeriod.update({
      where: { id: periodId },
      data: dataToUpdate,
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
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền xóa kỳ đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const [formCount, goalCount] = await Promise.all([
      prisma.evaluationForm.count({ where: { periodId } }),
      prisma.employeeGoal.count({ where: { periodId } }),
    ]);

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
