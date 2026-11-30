import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// GET: Danh sách tất cả các kỳ đánh giá
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const periods = await prisma.appraisalPeriod.findMany({
      include: {
        _count: {
          select: { evaluationForms: true, goals: true },
        },
      },
      orderBy: { startDate: 'desc' },
    });

    const now = new Date();

    // Bổ sung trạng thái khóa/mở tự động theo thời gian thực
    const enriched = periods.map((p) => {
      const isPastGoalDeadline = Boolean(p.goalDeadline && now > new Date(p.goalDeadline));
      const isPastSelfDeadline = now > new Date(p.selfReviewDeadline);
      const isPastMgrDeadline = now > new Date(p.managerReviewDeadline);
      const isClosed = p.status === 'CLOSED';

      let autoPhase = 'Đang mở nộp tự đánh giá';
      if (isClosed) {
        autoPhase = 'Đã kết thúc & khóa sổ kỳ';
      } else if (isPastMgrDeadline) {
        autoPhase = 'Đã hết hạn Trưởng phòng duyệt';
      } else if (isPastSelfDeadline) {
        autoPhase = 'Đã khóa tự đánh giá (Chờ quản lý duyệt)';
      }

      return {
        ...p,
        isPastGoalDeadline,
        isPastSelfDeadline,
        isPastMgrDeadline,
        isClosed,
        autoPhase,
      };
    });

    return NextResponse.json({ periods: enriched });
  } catch (error) {
    console.error('Error fetching appraisal periods:', error);
    return NextResponse.json({ error: 'Lỗi tải danh sách kỳ đánh giá' }, { status: 500 });
  }
}

// POST: Tạo mới kỳ đánh giá định kỳ (HR Only - US-03.1)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ Hội đồng Nhân sự (HR) mới có quyền tạo kỳ đánh giá' }, { status: 403 });
    }

    const body = await request.json();
    const { name, startDate, goalDeadline, selfReviewDeadline, managerReviewDeadline, endDate, status } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Tên kỳ đánh giá không được để trống' }, { status: 400 });
    }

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
      return NextResponse.json({ error: 'Định dạng các mốc ngày tháng không hợp lệ' }, { status: 400 });
    }

    // RÀNG BUỘC NGHIỆP VỤ BẮT BUỘC: Logic mốc thời hạn (Timeline)
    if (start >= selfDeadline) {
      return NextResponse.json(
        { error: 'Ngày mở kỳ (Start Date) phải diễn ra trước hạn chót nhân viên tự đánh giá!' },
        { status: 400 }
      );
    }

    if (parsedGoalDeadline && (parsedGoalDeadline < start || parsedGoalDeadline > selfDeadline)) {
      return NextResponse.json(
        { error: 'Hạn đăng ký KPI đầu kỳ phải nằm từ ngày mở kỳ đến trước hoặc bằng hạn tự đánh giá!' },
        { status: 400 }
      );
    }

    if (selfDeadline >= mgrDeadline) {
      return NextResponse.json(
        { error: 'Hạn chót nhân viên tự đánh giá phải trước hạn chót Trưởng bộ phận duyệt!' },
        { status: 400 }
      );
    }

    if (mgrDeadline > end) {
      return NextResponse.json(
        { error: 'Hạn chót Trưởng bộ phận duyệt không được vượt quá ngày kết thúc kỳ đánh giá!' },
        { status: 400 }
      );
    }

    const period = await prisma.appraisalPeriod.create({
      data: {
        name: name.trim(),
        startDate: start,
        goalDeadline: parsedGoalDeadline,
        selfReviewDeadline: selfDeadline,
        managerReviewDeadline: mgrDeadline,
        endDate: end,
        status: status || 'OPEN',
      },
    });

    return NextResponse.json({
      message: 'Khởi tạo kỳ đánh giá mới thành công!',
      period,
    });
  } catch (error) {
    console.error('Error creating appraisal period:', error);
    return NextResponse.json({ error: 'Lỗi tạo kỳ đánh giá' }, { status: 500 });
  }
}
