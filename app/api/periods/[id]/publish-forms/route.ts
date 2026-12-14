import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parsePositiveInt } from '@/lib/evaluation-utils';

// POST: Phát hành phiếu đánh giá tự động hàng loạt cho nhân sự đang hoạt động (US-03.2)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ hội đồng nhân sự (HR) mới có quyền phát hành phiếu đánh giá' }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parsePositiveInt(id);
    if (!periodId) {
      return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const hasFallbackInput =
      body.fallbackTemplateId !== undefined &&
      body.fallbackTemplateId !== null &&
      body.fallbackTemplateId !== '';
    const fallbackTemplateId = hasFallbackInput
      ? parsePositiveInt(body.fallbackTemplateId as string | number)
      : null;
    if (hasFallbackInput && !fallbackTemplateId) {
      return NextResponse.json({ error: 'Mã mẫu phiếu dự phòng không hợp lệ' }, { status: 400 });
    }

    const missingPolicyRaw =
      typeof body.missingPolicy === 'string' ? body.missingPolicy.trim().toUpperCase() : '';
    if (
      missingPolicyRaw &&
      missingPolicyRaw !== 'BLOCK' &&
      missingPolicyRaw !== 'SKIP' &&
      missingPolicyRaw !== 'FALLBACK'
    ) {
      return NextResponse.json({ error: 'Chính sách xử lý chức danh thiếu mẫu không hợp lệ' }, { status: 400 });
    }

    const [period, employees, templates] = await Promise.all([
      prisma.appraisalPeriod.findUnique({ where: { id: periodId } }),
      prisma.employee.findMany({
        where: { isActive: true },
        include: { position: true, department: true },
        orderBy: { id: 'asc' },
      }),
      prisma.appraisalTemplate.findMany({
        include: { items: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    if (!period) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if (period.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa dữ liệu chỉ đọc (Read-only), không thể phát hành thêm phiếu!' },
        { status: 403 }
      );
    }

    if (employees.length === 0) {
      return NextResponse.json({ error: 'Không có nhân sự đang hoạt động nào để phát hành phiếu' }, { status: 400 });
    }

    if (templates.length === 0) {
      return NextResponse.json(
        { error: 'Chưa có mẫu phiếu đánh giá nào trong hệ thống! Vui lòng tạo mẫu phiếu ở phân hệ 2 trước.' },
        { status: 400 }
      );
    }

    const templateByPos: Record<number, (typeof templates)[0]> = {};
    const templateById = new Map<number, (typeof templates)[0]>();
    for (const t of templates) {
      templateByPos[t.positionId] = t;
      templateById.set(t.id, t);
    }

    let explicitFallbackTemplate: (typeof templates)[0] | null = null;
    if (fallbackTemplateId !== null) {
      explicitFallbackTemplate = templateById.get(fallbackTemplateId) ?? null;
      if (!explicitFallbackTemplate) {
        return NextResponse.json({ error: 'Không tìm thấy mẫu phiếu dự phòng đã chọn!' }, { status: 400 });
      }
    }

    const missingPositionsMap = new Map<
      number,
      { positionId: number; positionName: string; employeeCount: number }
    >();
    for (const emp of employees) {
      if (!templateByPos[emp.positionId]) {
        const current = missingPositionsMap.get(emp.positionId);
        if (current) {
          current.employeeCount++;
        } else {
          missingPositionsMap.set(emp.positionId, {
            positionId: emp.positionId,
            positionName: emp.position.name,
            employeeCount: 1,
          });
        }
      }
    }
    const missingTemplatePositions = Array.from(missingPositionsMap.values());

    if (missingTemplatePositions.length > 0 && !explicitFallbackTemplate && missingPolicyRaw !== 'SKIP') {
      return NextResponse.json(
        {
          error: `Chưa thể phát hành phiếu: ${missingTemplatePositions.map((m) => `${m.positionName} (${m.employeeCount} NV)`).join(', ')} chưa có mẫu phiếu riêng. Vui lòng chọn mẫu dự phòng hoặc xác nhận bỏ qua!`,
          requiresFallbackConfirmation: true,
          missingTemplatePositions,
          availableTemplates: templates.map((t) => ({
            id: t.id,
            name: t.name,
            positionId: t.positionId,
          })),
        },
        { status: 400 }
      );
    }

    const txResult = await prisma.$transaction(
      async (tx) => {
        const lockRows = await tx.$queryRaw<Array<{ acquired: boolean }>>`
          SELECT pg_try_advisory_xact_lock(${7203000 + periodId}) AS acquired
        `;
        if (!lockRows[0]?.acquired) {
          return { conflict: true as const };
        }

        const freshPeriod = await tx.appraisalPeriod.findUnique({ where: { id: periodId } });
        if (!freshPeriod) {
          return { notFound: true as const };
        }
        if (freshPeriod.status === 'CLOSED') {
          return { closed: true as const };
        }

        const existingForms = await tx.evaluationForm.findMany({
          where: { periodId },
          select: { employeeId: true },
        });
        const existingEmpIds = new Set(existingForms.map((f) => f.employeeId));

        let skippedCount = 0;
        let skippedMissingTemplateCount = 0;
        const departmentBreakdown: Record<string, { total: number; created: number }> = {};
        const formsToCreate: Array<{
          employeeId: number;
          periodId: number;
          templateId: number;
          status: string;
        }> = [];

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

          const matchedTemplate = templateByPos[emp.positionId] || explicitFallbackTemplate;
          if (!matchedTemplate) {
            skippedMissingTemplateCount++;
            continue;
          }

          formsToCreate.push({
            employeeId: emp.id,
            periodId: period.id,
            templateId: matchedTemplate.id,
            status: 'NOT_STARTED',
          });
          departmentBreakdown[deptName].created++;
        }

        let createdCount = 0;
        if (formsToCreate.length > 0) {
          const batchResult = await tx.evaluationForm.createMany({
            data: formsToCreate,
            skipDuplicates: true,
          });
          createdCount = batchResult.count;

          const newEmpIds = formsToCreate.map((f) => f.employeeId);
          const insertedForms = await tx.evaluationForm.findMany({
            where: {
              periodId: period.id,
              employeeId: { in: newEmpIds },
              details: { none: {} },
            },
            select: { id: true, templateId: true },
          });

          const detailsToCreate: Array<{
            formId: number;
            criterionId: number;
            weight: number;
            selfScore: null;
            managerScore: null;
            note: null;
          }> = [];

          for (const createdForm of insertedForms) {
            const tpl = templateById.get(createdForm.templateId);
            if (!tpl) continue;
            for (const item of tpl.items) {
              detailsToCreate.push({
                formId: createdForm.id,
                criterionId: item.criterionId,
                weight: item.weight,
                selfScore: null,
                managerScore: null,
                note: null,
              });
            }
          }

          if (detailsToCreate.length > 0) {
            await tx.evaluationDetail.createMany({ data: detailsToCreate });
          }
        }

        if (freshPeriod.status === 'DRAFT' && (createdCount > 0 || existingForms.length > 0)) {
          await tx.appraisalPeriod.update({
            where: { id: period.id },
            data: { status: 'OPEN' },
          });
        }

        return {
          conflict: false as const,
          createdCount,
          skippedCount,
          skippedMissingTemplateCount,
          departmentBreakdown,
        };
      },
      { timeout: 60000 }
    );

    if ('conflict' in txResult && txResult.conflict) {
      return NextResponse.json(
        {
          error:
            'Hệ thống đang xử lý một yêu cầu phát hành phiếu khác cho kỳ đánh giá này, vui lòng đợi hoàn tất!',
        },
        { status: 409 }
      );
    }
    if ('notFound' in txResult && txResult.notFound) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }
    if ('closed' in txResult && txResult.closed) {
      return NextResponse.json(
        { error: 'Kỳ đánh giá đã khóa dữ liệu chỉ đọc (Read-only), không thể phát hành thêm phiếu!' },
        { status: 403 }
      );
    }

    const policyNote =
      missingTemplatePositions.length > 0
        ? explicitFallbackTemplate
          ? ` (Áp dụng mẫu dự phòng "${explicitFallbackTemplate.name}" cho ${missingTemplatePositions.map((m) => m.positionName).join(', ')})`
          : ` (Đã bỏ qua ${txResult.skippedMissingTemplateCount} nhân sự thiếu mẫu riêng)`
        : '';

    return NextResponse.json({
      message: `Đã phát hành thành công ${txResult.createdCount} phiếu đánh giá mới!${policyNote}`,
      summary: {
        totalEmployees: employees.length,
        createdCount: txResult.createdCount,
        skippedCount: txResult.skippedCount,
        skippedMissingTemplateCount: txResult.skippedMissingTemplateCount,
        departmentBreakdown: txResult.departmentBreakdown,
        missingTemplatePositions,
        fallbackTemplateName: explicitFallbackTemplate?.name ?? null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'Xung đột phát hành phiếu đồng thời, vui lòng tải lại danh sách phiếu!' },
        { status: 409 }
      );
    }
    console.error('Error auto-publishing evaluation forms:', error);
    return NextResponse.json({ error: 'Lỗi phát hành phiếu đánh giá' }, { status: 500 });
  }
}
