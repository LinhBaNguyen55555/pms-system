import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { EVALUATION_EVIDENCE_PUBLIC_SELECT, formatDateInputVN, parsePositiveInt } from '@/lib/evaluation-utils';

// GET: Tạo & Tải bản sao lưu dữ liệu toàn bộ kỳ đánh giá (.json + SHA-256 checksum) kèm lưu vết kiểm toán (Mục 8.3)
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền sao lưu dữ liệu kỳ đánh giá!' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    const [gradingScales, goalCatalogs, goals, evaluationForms, approvalLogs] = await Promise.all([
      prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
      prisma.goalCatalog.findMany({
        relationLoadStrategy: 'join',
        where: { periodId },
        include: {
          department: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, code: true, fullName: true } },
        },
        orderBy: { id: 'asc' },
      }),
      prisma.employeeGoal.findMany({
        relationLoadStrategy: 'join',
        where: { periodId },
        include: {
          employee: { select: { id: true, code: true, fullName: true, department: { select: { name: true } } } },
          reviewedBy: { select: { id: true, code: true, fullName: true } },
          assignedBy: { select: { id: true, code: true, fullName: true } },
          discussionComments: {
            include: {
              author: { select: { id: true, code: true, fullName: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ employeeId: 'asc' }, { id: 'asc' }],
      }),
      prisma.evaluationForm.findMany({
        relationLoadStrategy: 'join',
        where: { periodId },
        include: {
          employee: {
            select: {
              id: true,
              code: true,
              fullName: true,
              email: true,
              department: { select: { id: true, code: true, name: true } },
              position: { select: { id: true, code: true, name: true } },
            },
          },
          template: { select: { id: true, name: true } },
          details: {
            include: {
              criterion: { select: { id: true, name: true, category: true } },
              evidences: {
                select: {
                  ...EVALUATION_EVIDENCE_PUBLIC_SELECT,
                  discussionComments: {
                    include: {
                      author: { select: { id: true, code: true, fullName: true } },
                    },
                    orderBy: { createdAt: 'asc' },
                  },
                },
                orderBy: { id: 'asc' },
              },
              discussionComments: {
                include: {
                  author: { select: { id: true, code: true, fullName: true } },
                },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { id: 'asc' },
          },
          rewardProposals: { orderBy: { id: 'asc' } },
          feedbacks: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { id: 'asc' },
      }),
      prisma.approvalLog.findMany({
        relationLoadStrategy: 'join',
        where: {
          OR: [{ periodId }, { form: { periodId } }],
        },
        include: {
          actor: {
            select: {
              id: true,
              username: true,
              role: { select: { name: true } },
              employee: { select: { code: true, fullName: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const snapshotPayload = {
      schemaVersion: 'PMS-BACKUP-1.0',
      exportedAt: new Date().toISOString(),
      exportedBy: {
        userId: session.userId,
        username: session.username,
        fullName: session.fullName || session.username,
      },
      readOnlyLocked: period.status === 'CLOSED',
      period,
      summary: {
        totalForms: evaluationForms.length,
        completedForms: evaluationForms.filter((f) => f.status === 'COMPLETED').length,
        totalGoals: goals.length,
        totalCatalogItems: goalCatalogs.length,
        totalFeedbacks: evaluationForms.reduce((s, f) => s + f.feedbacks.length, 0),
        totalAuditLogs: approvalLogs.length,
      },
      gradingScales,
      goalCatalogs,
      goals,
      evaluationForms,
      approvalLogs,
    };

    const payloadJson = JSON.stringify(snapshotPayload, null, 2);
    const checksumSha256 = createHash('sha256').update(payloadJson).digest('hex');

    await prisma.approvalLog.create({
      data: {
        periodId: period.id,
        action: 'PERIOD_BACKUP',
        actorId: session.userId,
        previousState: period.status,
        newState: period.status,
        comment: `Tạo bản sao lưu dữ liệu kỳ "${period.name}" (${evaluationForms.length} phiếu, ${approvalLogs.length} audit logs, SHA-256: ${checksumSha256.slice(0, 12)}...)`,
        changes: [
          { label: 'Số phiếu đánh giá sao lưu', before: '—', after: String(evaluationForms.length) },
          { label: 'SHA-256 kiểm toàn vẹn', before: '—', after: checksumSha256.slice(0, 16) },
        ],
      },
    });

    const dateSlug = formatDateInputVN(new Date());
    const fileContent = JSON.stringify({ checksumSha256, ...snapshotPayload }, null, 2);

    return new NextResponse(fileContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="PMS_Backup_Ky_${period.id}_${dateSlug}.json"`,
        'X-Backup-Checksum-Sha256': checksumSha256,
      },
    });
  } catch (error) {
    console.error('Error generating period backup:', error);
    return NextResponse.json(
      { error: 'Lỗi xuất bản sao lưu dữ liệu kỳ đánh giá' },
      { status: 500 }
    );
  }
}
