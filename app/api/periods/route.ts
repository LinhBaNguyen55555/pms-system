import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePeriodDateInput } from '@/lib/evaluation-utils';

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
        autoPhase = 'Đã kết thúc & Khóa sổ kỳ';
      } else if (isPastMgrDeadline) {
        autoPhase = 'Đã hết hạn trưởng phòng duyệt';
      } else if (isPastSelfDeadline) {
        autoPhase = 'Đã khóa tự đánh giá (chờ quản lý duyệt)';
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
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền tạo kỳ đánh giá' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const { startDate, goalDeadline, selfReviewDeadline, managerReviewDeadline, endDate, status, gradeAQuota } = body;

    if (!name) {
      return NextResponse.json({ error: 'Tên kỳ đánh giá không được để trống' }, { status: 400 });
    }

    const targetStatus =
      status === undefined || status === null || status === ''
        ? 'OPEN'
        : String(status).trim().toUpperCase();
    if (targetStatus !== 'DRAFT' && targetStatus !== 'OPEN') {
      return NextResponse.json(
        { error: 'Trạng thái khởi tạo kỳ mới chỉ hỗ trợ Bản nháp (DRAFT) hoặc Đang mở (OPEN)!' },
        { status: 400 }
      );
    }

    let normalizedQuota = 20.0;
    if (gradeAQuota !== undefined && gradeAQuota !== null && gradeAQuota !== '') {
      const q = Number(gradeAQuota);
      if (!Number.isFinite(q) || q < 1 || q > 100) {
        return NextResponse.json({ error: 'Hạn mức loại A phải nằm trong khoảng 1% đến 100%!' }, { status: 400 });
      }
      normalizedQuota = Math.round(q * 10) / 10;
    }

    const start = parsePeriodDateInput(startDate, false);
    const selfDeadline = parsePeriodDateInput(selfReviewDeadline, true);
    const mgrDeadline = parsePeriodDateInput(managerReviewDeadline, true);
    const end = parsePeriodDateInput(endDate, true);
    const hasGoalDeadline = goalDeadline !== undefined && goalDeadline !== null && String(goalDeadline).trim() !== '';
    const parsedGoalDeadline = hasGoalDeadline ? parsePeriodDateInput(goalDeadline, true) : null;

    if (!start || !selfDeadline || !mgrDeadline || !end || (hasGoalDeadline && !parsedGoalDeadline)) {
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
        { error: 'Hạn chót nhân viên tự đánh giá phải trước hạn chót trưởng bộ phận duyệt!' },
        { status: 400 }
      );
    }

    if (mgrDeadline > end) {
      return NextResponse.json(
        { error: 'Hạn chót trưởng bộ phận duyệt không được vượt quá ngày kết thúc kỳ đánh giá!' },
        { status: 400 }
      );
    }

    const period = await prisma.appraisalPeriod.create({
      data: {
        name,
        startDate: start,
        goalDeadline: parsedGoalDeadline,
        selfReviewDeadline: selfDeadline,
        managerReviewDeadline: mgrDeadline,
        endDate: end,
        gradeAQuota: normalizedQuota,
        status: targetStatus,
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
