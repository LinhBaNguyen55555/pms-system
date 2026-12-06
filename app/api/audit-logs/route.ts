import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';
import type { Prisma } from '@prisma/client';

const SCORE_EDIT_ACTIONS = new Set([
  'SELF_SCORE_EDIT',
  'SELF_SUBMIT',
  'MANAGER_SCORE_EDIT',
  'MANAGER_EVALUATE',
  'COUNCIL_SCORE_EDIT',
  'COUNCIL_EVALUATE_HEAD',
]);

const GRADE_CHANGE_ACTIONS = new Set([
  'COUNCIL_CALIBRATE',
  'COUNCIL_APPROVE',
  'COUNCIL_EVALUATE_HEAD',
  'FINALIZE_PERIOD',
  'PERIOD_LOCK',
]);

const APPEAL_CONFIRM_ACTIONS = new Set([
  'EMPLOYEE_CONFIRM',
  'APPEAL',
  'APPEAL_RESOLVE',
  'FEEDBACK_RESOLVED',
  'REWARD_DECISION',
]);
const BACKUP_ACTIONS = new Set(['PERIOD_BACKUP', 'PERIOD_LOCK']);

// GET: Nhật ký kiểm toán tập trung (Audit Log - Mục 8.2)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự hoặc trưởng bộ phận mới có quyền tra cứu nhật ký kiểm toán!' },
        { status: 403 }
      );
    }
    if (session.role === 'MANAGER' && !session.employeeId) {
      return NextResponse.json(
        { error: 'Tài khoản quản lý chưa liên kết hồ sơ nhân sự' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const actionParam = searchParams.get('action')?.trim() || '';
    const categoryParam = searchParams.get('category')?.trim().toUpperCase() || 'ALL';
    const search = searchParams.get('search')?.trim().toLowerCase() || '';

    let periodIdFilter: number | null = null;
    if (periodIdParam && periodIdParam !== 'ALL') {
      periodIdFilter = parsePositiveInt(periodIdParam);
      if (!periodIdFilter) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
    }

    const where: Prisma.ApprovalLogWhereInput = {};
    if (session.role === 'MANAGER') {
      where.form = {
        employee: { managerId: session.employeeId! },
      };
    }

    if (periodIdFilter !== null) {
      where.OR = [{ periodId: periodIdFilter }, { form: { periodId: periodIdFilter } }];
    }

    if (actionParam && actionParam !== 'ALL') {
      where.action = actionParam;
    }

    const rawLogs = await prisma.approvalLog.findMany({
      relationLoadStrategy: 'join',
      where,
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            role: { select: { name: true } },
            employee: { select: { id: true, code: true, fullName: true } },
          },
        },
        period: {
          select: { id: true, name: true, status: true },
        },
        form: {
          select: {
            id: true,
            status: true,
            finalScore: true,
            finalGrade: true,
            periodId: true,
            period: { select: { id: true, name: true, status: true } },
            employee: {
              select: {
                id: true,
                code: true,
                fullName: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 300,
    });

    const summary = {
      total: rawLogs.length,
      scoreEdits: rawLogs.filter((l) => SCORE_EDIT_ACTIONS.has(l.action)).length,
      gradeChanges: rawLogs.filter((l) => GRADE_CHANGE_ACTIONS.has(l.action)).length,
      appealsAndConfirms: rawLogs.filter((l) => APPEAL_CONFIRM_ACTIONS.has(l.action)).length,
      backupsAndLocks: rawLogs.filter((l) => BACKUP_ACTIONS.has(l.action)).length,
    };

    const filteredLogs = rawLogs.filter((log) => {
      if (categoryParam === 'SCORE_EDIT' && !SCORE_EDIT_ACTIONS.has(log.action)) return false;
      if (categoryParam === 'GRADE_CHANGE' && !GRADE_CHANGE_ACTIONS.has(log.action)) return false;
      if (categoryParam === 'APPEAL_CONFIRM' && !APPEAL_CONFIRM_ACTIONS.has(log.action)) return false;
      if (categoryParam === 'BACKUP_LOCK' && !BACKUP_ACTIONS.has(log.action)) return false;

      if (search) {
        const actorName = (log.actor.employee?.fullName || log.actor.username || '').toLowerCase();
        const actorUser = (log.actor.username || '').toLowerCase();
        const empName = (log.form?.employee.fullName || '').toLowerCase();
        const empCode = (log.form?.employee.code || '').toLowerCase();
        const periodName = (log.period?.name || log.form?.period.name || '').toLowerCase();
        const comment = (log.comment || '').toLowerCase();
        const action = (log.action || '').toLowerCase();
        if (
          !actorName.includes(search) &&
          !actorUser.includes(search) &&
          !empName.includes(search) &&
          !empCode.includes(search) &&
          !periodName.includes(search) &&
          !comment.includes(search) &&
          !action.includes(search)
        ) {
          return false;
        }
      }
      return true;
    });

    return NextResponse.json({
      logs: filteredLogs,
      summary,
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return NextResponse.json(
      { error: 'Lỗi tải nhật ký kiểm toán hệ thống' },
      { status: 500 }
    );
  }
}
