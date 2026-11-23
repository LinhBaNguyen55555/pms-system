import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { AppraisalPeriod, EmployeeGoal, GoalStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSession, type TokenPayload } from '@/lib/auth';

// ==========================================
// PHÂN HỆ 4: QUẢN LÝ MỤC TIÊU KPI ĐẦU KỲ (US-07, US-05)
// Nghiệp vụ dùng chung cho các API /api/goals và /api/manager/goals
// ==========================================

/** Lỗi nghiệp vụ kèm HTTP status và dữ liệu bổ sung (VD: tổng trọng số hiện tại) */
export class GoalError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>
  ) {
    super(message);
  }
}

export const EDITABLE_STATUSES: GoalStatus[] = ['DRAFT', 'REVISION_REQUESTED'];
export const GOAL_STATUSES: GoalStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REVISION_REQUESTED'];

// ---------- Validation (zod) ----------

export const goalFieldsSchema = z.object({
  title: z
    .string({ error: 'Tên mục tiêu không được để trống' })
    .trim()
    .min(1, 'Tên mục tiêu không được để trống')
    .max(200, 'Tên mục tiêu tối đa 200 ký tự'),
  description: z.string().trim().max(5000, 'Mô tả quá dài').optional().nullable(),
  expectedOutput: z
    .string({ error: 'Kết quả đầu ra dự kiến là bắt buộc' })
    .trim()
    .min(1, 'Kết quả đầu ra dự kiến là bắt buộc'),
  weight: z.coerce
    .number({ error: 'Trọng số phải là số' })
    .gt(0, 'Trọng số phải lớn hơn 0')
    .max(100, 'Trọng số tối đa là 100%')
    .refine((v) => Math.round(v * 100) === v * 100, 'Trọng số chỉ được tối đa 2 chữ số thập phân'),
  dueDate: z.coerce.date({ error: 'Hạn hoàn thành không hợp lệ' }),
});

export const periodIdSchema = z.coerce
  .number({ error: 'Kỳ đánh giá không hợp lệ' })
  .int('Kỳ đánh giá không hợp lệ')
  .positive('Kỳ đánh giá không hợp lệ');

export const createGoalSchema = goalFieldsSchema.extend({ periodId: periodIdSchema });

export const submitGoalsSchema = z.object({ periodId: periodIdSchema });

export const approveAllSchema = z.object({
  employeeId: z.coerce.number({ error: 'Nhân viên không hợp lệ' }).int().positive('Nhân viên không hợp lệ'),
  periodId: periodIdSchema,
});

export const revisionSchema = z.object({
  reviewNote: z
    .string({ error: 'Vui lòng nhập lý do yêu cầu sửa' })
    .trim()
    .min(10, 'Lý do yêu cầu sửa phải có ít nhất 10 ký tự')
    .max(2000, 'Lý do yêu cầu sửa tối đa 2000 ký tự'),
});

// ---------- Xác thực & phân quyền ----------

export type EmployeeSession = TokenPayload & { employeeId: number };

/** Người dùng đăng nhập và có hồ sơ Employee (EMPLOYEE, MANAGER, HR đều có thể đăng ký KPI) */
export async function requireEmployee(): Promise<EmployeeSession> {
  const session = await getSession();
  if (!session) throw new GoalError(401, 'Chưa đăng nhập hoặc phiên làm việc hết hạn');
  if (!session.employeeId) {
    throw new GoalError(403, 'Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên');
  }
  return session as EmployeeSession;
}

/** Người duyệt KPI: Trưởng bộ phận (MANAGER) hoặc Hội đồng Nhân sự (HR) */
export async function requireReviewer(): Promise<TokenPayload> {
  const session = await getSession();
  if (!session) throw new GoalError(401, 'Chưa đăng nhập hoặc phiên làm việc hết hạn');
  if (session.role !== 'MANAGER' && session.role !== 'HR') {
    throw new GoalError(403, 'Chỉ Trưởng bộ phận hoặc Hội đồng Nhân sự mới có quyền duyệt mục tiêu KPI');
  }
  return session;
}

/**
 * BR-05: Người duyệt = quản lý trực tiếp (employee.managerId).
 * Nhân viên không có managerId (Trưởng bộ phận) do Hội đồng Nhân sự (HR) duyệt.
 * Không ai được tự duyệt mục tiêu của chính mình.
 */
export async function assertCanReview(session: TokenPayload, ownerId: number) {
  if (session.employeeId && session.employeeId === ownerId) {
    throw new GoalError(403, 'Bạn không thể tự duyệt mục tiêu KPI của chính mình');
  }
  const owner = await prisma.employee.findUnique({
    where: { id: ownerId },
    select: { managerId: true },
  });
  if (!owner) throw new GoalError(404, 'Không tìm thấy nhân viên');

  const allowed = owner.managerId
    ? session.employeeId === owner.managerId
    : session.role === 'HR';
  if (!allowed) {
    throw new GoalError(403, 'Bạn không có quyền duyệt mục tiêu KPI của nhân viên này');
  }
}

/** Điều kiện Prisma lấy danh sách nhân viên thuộc thẩm quyền duyệt của người dùng (BR-05) */
export function reviewScopeWhere(session: TokenPayload) {
  if (session.role === 'HR') {
    return { managerId: null, NOT: { id: session.employeeId ?? -1 } };
  }
  return { managerId: session.employeeId ?? -1 };
}

// ---------- Ràng buộc thời gian ----------

/** Hạn đăng ký KPI: goalDeadline, nếu chưa cấu hình thì dùng hạn tự đánh giá */
export function getGoalDeadline(period: AppraisalPeriod): Date {
  return period.goalDeadline ?? period.selfReviewDeadline;
}

export function isGoalWindowOpen(period: AppraisalPeriod, now = new Date()): boolean {
  return period.status === 'OPEN' && now <= getGoalDeadline(period);
}

/** BR-01: Kỳ đang mở và chưa quá hạn đăng ký KPI */
export function assertGoalWindowOpen(period: AppraisalPeriod) {
  if (period.status !== 'OPEN') {
    throw new GoalError(409, 'Kỳ đánh giá chưa mở hoặc đã đóng, không thể thao tác mục tiêu KPI');
  }
  const deadline = getGoalDeadline(period);
  if (new Date() > deadline) {
    throw new GoalError(
      409,
      `Đã quá hạn đăng ký mục tiêu KPI của kỳ này (hạn chót: ${deadline.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })})`
    );
  }
}

/** BR-02: Hạn hoàn thành nằm trong khoảng thời gian của kỳ (tính hết ngày cuối kỳ) */
export function assertDueDateInPeriod(dueDate: Date, period: AppraisalPeriod) {
  const start = new Date(period.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(period.endDate);
  end.setHours(23, 59, 59, 999);
  if (dueDate < start || dueDate > end) {
    const fmt = (d: Date) => d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    throw new GoalError(
      400,
      `Hạn hoàn thành phải nằm trong thời gian của kỳ đánh giá (${fmt(period.startDate)} - ${fmt(period.endDate)})`
    );
  }
}

export async function findPeriodOrThrow(periodId: number) {
  const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
  if (!period) throw new GoalError(404, 'Không tìm thấy kỳ đánh giá');
  return period;
}

// ---------- Tiện ích ----------

export function parseIdParam(id: string): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new GoalError(400, 'ID không hợp lệ');
  return n;
}

/** Làm tròn 2 chữ số để tránh sai số cộng dồn số thực */
export function roundWeight(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sumWeights(goals: Array<Pick<EmployeeGoal, 'weight'>>): number {
  return roundWeight(goals.reduce((sum, g) => sum + Number(g.weight), 0));
}

/** Prisma Decimal -> number để client dễ xử lý */
export function serializeGoal<T extends { weight: unknown }>(goal: T): Omit<T, 'weight'> & { weight: number } {
  return { ...goal, weight: Number(goal.weight) };
}

/** Đọc JSON body an toàn */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new GoalError(400, 'Dữ liệu gửi lên không đúng định dạng JSON');
  }
}

/** Chuyển mọi lỗi thành response JSON thống nhất { error, ...extra } */
export function goalErrorResponse(error: unknown, fallback: string) {
  if (error instanceof GoalError) {
    return NextResponse.json({ error: error.message, ...error.extra }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? 'Dữ liệu không hợp lệ' },
      { status: 400 }
    );
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
