import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

type CommentTargetType = 'GOAL' | 'EVALUATION_DETAIL' | 'EVIDENCE';

interface AuthorizedTarget {
  ok: true;
  targetType: CommentTargetType;
  targetId: number;
  title: string;
  periodId: number;
  periodName: string;
  isPeriodClosed: boolean;
  ownerEmployeeId: number;
  ownerName: string;
  ownerCode: string;
  managerId: number | null;
}

interface UnauthorizedTarget {
  ok: false;
  status: number;
  error: string;
}

async function authorizeCommentTarget(
  rawType: string | null | undefined,
  rawId: string | number | null | undefined,
  session: { employeeId?: number; role: string }
): Promise<AuthorizedTarget | UnauthorizedTarget> {
  const targetType = typeof rawType === 'string' ? rawType.trim().toUpperCase() : '';
  if (
    targetType !== 'GOAL' &&
    targetType !== 'EVALUATION_DETAIL' &&
    targetType !== 'EVIDENCE'
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Loại đối tượng trao đổi phải là GOAL, EVALUATION_DETAIL hoặc EVIDENCE',
    };
  }

  const targetId = parsePositiveInt(rawId);
  if (!targetId) {
    return { ok: false, status: 400, error: 'Mã đối tượng trao đổi không hợp lệ' };
  }

  let ownerEmployeeId: number;
  let ownerName: string;
  let ownerCode: string;
  let managerId: number | null;
  let periodId: number;
  let periodName: string;
  let periodStatus: string;
  let title: string;

  if (targetType === 'GOAL') {
    const goal = await prisma.employeeGoal.findUnique({
      relationLoadStrategy: 'join',
      where: { id: targetId },
      select: {
        id: true,
        title: true,
        period: { select: { id: true, name: true, status: true } },
        employee: {
          select: { id: true, fullName: true, code: true, managerId: true },
        },
      },
    });
    if (!goal) {
      return { ok: false, status: 404, error: 'Không tìm thấy mục tiêu KPI' };
    }
    ownerEmployeeId = goal.employee.id;
    ownerName = goal.employee.fullName;
    ownerCode = goal.employee.code;
    managerId = goal.employee.managerId;
    periodId = goal.period.id;
    periodName = goal.period.name;
    periodStatus = goal.period.status;
    title = `Mục tiêu KPI: ${goal.title}`;
  } else if (targetType === 'EVALUATION_DETAIL') {
    const detail = await prisma.evaluationDetail.findUnique({
      relationLoadStrategy: 'join',
      where: { id: targetId },
      select: {
        id: true,
        criterion: { select: { name: true } },
        form: {
          select: {
            period: { select: { id: true, name: true, status: true } },
            employee: {
              select: { id: true, fullName: true, code: true, managerId: true },
            },
          },
        },
      },
    });
    if (!detail) {
      return { ok: false, status: 404, error: 'Không tìm thấy dòng tiêu chí đánh giá' };
    }
    ownerEmployeeId = detail.form.employee.id;
    ownerName = detail.form.employee.fullName;
    ownerCode = detail.form.employee.code;
    managerId = detail.form.employee.managerId;
    periodId = detail.form.period.id;
    periodName = detail.form.period.name;
    periodStatus = detail.form.period.status;
    title = `Bài nộp & Minh chứng tiêu chí: ${detail.criterion.name}`;
  } else {
    const evidence = await prisma.evidence.findUnique({
      relationLoadStrategy: 'join',
      where: { id: targetId },
      select: {
        id: true,
        fileName: true,
        detail: {
          select: {
            criterion: { select: { name: true } },
            form: {
              select: {
                period: { select: { id: true, name: true, status: true } },
                employee: {
                  select: { id: true, fullName: true, code: true, managerId: true },
                },
              },
            },
          },
        },
      },
    });
    if (!evidence) {
      return { ok: false, status: 404, error: 'Không tìm thấy tệp hoặc liên kết minh chứng' };
    }
    ownerEmployeeId = evidence.detail.form.employee.id;
    ownerName = evidence.detail.form.employee.fullName;
    ownerCode = evidence.detail.form.employee.code;
    managerId = evidence.detail.form.employee.managerId;
    periodId = evidence.detail.form.period.id;
    periodName = evidence.detail.form.period.name;
    periodStatus = evidence.detail.form.period.status;
    title = `Minh chứng "${evidence.fileName}" (${evidence.detail.criterion.name})`;
  }

  const isOwner = Boolean(session.employeeId && ownerEmployeeId === session.employeeId);
  const isDirectManager = Boolean(session.employeeId && managerId === session.employeeId);
  const isHR = session.role === 'HR';

  if (!isOwner && !isDirectManager && !isHR) {
    return {
      ok: false,
      status: 403,
      error:
        'Chỉ nhân sự sở hữu, trưởng bộ phận trực tiếp hoặc hội đồng nhân sự mới có quyền trao đổi mục này!',
    };
  }

  return {
    ok: true,
    targetType: targetType as CommentTargetType,
    targetId,
    title,
    periodId,
    periodName,
    isPeriodClosed: periodStatus === 'CLOSED',
    ownerEmployeeId,
    ownerName,
    ownerCode,
    managerId,
  };
}

function buildTargetWhere(targetType: CommentTargetType, targetId: number): Prisma.DiscussionCommentWhereInput {
  if (targetType === 'GOAL') return { goalId: targetId };
  if (targetType === 'EVALUATION_DETAIL') return { detailId: targetId };
  return { evidenceId: targetId };
}

// GET: Lấy luồng bình luận / giải trình trực tiếp trên từng mục tiêu KPI hoặc minh chứng (Mục 8.1)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const auth = await authorizeCommentTarget(
      searchParams.get('targetType'),
      searchParams.get('targetId'),
      session
    );
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const comments = await prisma.discussionComment.findMany({
      relationLoadStrategy: 'join',
      where: buildTargetWhere(auth.targetType, auth.targetId),
      include: {
        author: {
          select: {
            id: true,
            code: true,
            fullName: true,
            position: { select: { name: true } },
            user: { select: { role: { select: { name: true } } } },
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return NextResponse.json({
      comments,
      targetInfo: {
        title: auth.title,
        periodName: auth.periodName,
        ownerName: auth.ownerName,
        ownerCode: auth.ownerCode,
        isReadOnly: auth.isPeriodClosed,
      },
    });
  } catch (error) {
    console.error('Error fetching direct comments:', error);
    return NextResponse.json({ error: 'Lỗi tải luồng trao đổi giải trình' }, { status: 500 });
  }
}

// POST: Gửi bình luận giải trình trực tiếp giữa Trưởng bộ phận & Nhân viên (Mục 8.1 + Khóa 8.3)
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.employeeId) {
      return NextResponse.json(
        { error: 'Chưa đăng nhập hoặc tài khoản chưa liên kết hồ sơ nhân sự' },
        { status: 401 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON' }, { status: 400 });
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (content.length < 2) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nội dung trao đổi hoặc giải trình (tối thiểu 2 ký tự)!' },
        { status: 400 }
      );
    }
    if (content.length > 1500) {
      return NextResponse.json(
        { error: 'Nội dung bình luận không được vượt quá 1500 ký tự!' },
        { status: 400 }
      );
    }

    const auth = await authorizeCommentTarget(
      typeof body.targetType === 'string' ? body.targetType : null,
      body.targetId as string | number | null | undefined,
      session
    );
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // Read-only enforcement (8.3)
    if (auth.isPeriodClosed) {
      return NextResponse.json(
        {
          error:
            'Kỳ đánh giá đã được chốt sổ và chuyển sang chế độ chỉ đọc (Read-only), không thể thêm bình luận mới!',
        },
        { status: 403 }
      );
    }

    const recipientId =
      session.employeeId === auth.ownerEmployeeId ? auth.managerId : auth.ownerEmployeeId;
    const excerpt = content.length > 160 ? `${content.slice(0, 160)}...` : content;
    const authorDisplay = session.fullName || session.username || 'Nhân sự';

    const createData: Prisma.DiscussionCommentUncheckedCreateInput = {
      targetType: auth.targetType,
      authorId: session.employeeId,
      content,
      ...(auth.targetType === 'GOAL' ? { goalId: auth.targetId } : {}),
      ...(auth.targetType === 'EVALUATION_DETAIL' ? { detailId: auth.targetId } : {}),
      ...(auth.targetType === 'EVIDENCE' ? { evidenceId: auth.targetId } : {}),
    };

    const createCommentOp = prisma.discussionComment.create({
      data: createData,
      include: {
        author: {
          select: {
            id: true,
            code: true,
            fullName: true,
            position: { select: { name: true } },
            user: { select: { role: { select: { name: true } } } },
          },
        },
      },
    });

    const createdComment =
      recipientId && recipientId !== session.employeeId
        ? (
            await prisma.$transaction([
              createCommentOp,
              prisma.notification.create({
                data: {
                  employeeId: recipientId,
                  periodId: auth.periodId,
                  type: 'COMMENT',
                  title: `Trao đổi mới trên ${auth.title.charAt(0).toLowerCase() + auth.title.slice(1)}`,
                  message: `${authorDisplay} đã để lại giải trình trong kỳ "${auth.periodName}": "${excerpt}"`,
                  senderName: authorDisplay,
                },
              }),
            ])
          )[0]
        : await createCommentOp;

    return NextResponse.json(
      {
        message: 'Đã gửi bình luận giải trình!',
        comment: createdComment,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating direct comment:', error);
    return NextResponse.json({ error: 'Lỗi khi lưu bình luận giải trình' }, { status: 500 });
  }
}
