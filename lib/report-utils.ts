import { prisma } from '@/lib/prisma';

export interface ReportFilterParams {
  periodId: number;
  departmentId?: number | null;
  managerEmployeeId?: number | null;
  grade?: string | null;
  status?: string | null;
  quotaA?: number;
}

export async function buildEvaluationReport(params: ReportFilterParams) {
  const {
    periodId,
    departmentId,
    managerEmployeeId,
    grade,
    status,
    quotaA = 20,
  } = params;

  const period = await prisma.appraisalPeriod.findUnique({ where: { id: periodId } });
  if (!period) {
    return null;
  }

  const baseEmployeeWhere: Record<string, unknown> = {};
  if (departmentId) {
    baseEmployeeWhere.departmentId = departmentId;
  }
  if (managerEmployeeId) {
    baseEmployeeWhere.OR = [
      { managerId: managerEmployeeId },
      { id: managerEmployeeId },
    ];
  }

  // Lấy toàn bộ phiếu trong phạm vi kỳ + phòng ban (chưa lọc grade/status) để tính thống kê tổng thể chuẩn xác
  const allForms = await prisma.evaluationForm.findMany({
    where: {
      periodId,
      ...(Object.keys(baseEmployeeWhere).length > 0 ? { employee: baseEmployeeWhere } : {}),
    },
    include: {
      employee: {
        include: {
          department: true,
          position: true,
          user: { select: { role: { select: { name: true } } } },
        },
      },
      template: { select: { id: true, name: true } },
      rewardProposals: { orderBy: { createdAt: 'desc' } },
      feedbacks: { orderBy: { createdAt: 'desc' } },
      approvalLogs: {
        include: {
          actor: {
            select: {
              username: true,
              employee: { select: { fullName: true, code: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: [{ finalScore: 'desc' }, { employee: { code: 'asc' } }],
  });

  // Tính thống kê tổng quan
  const overview = {
    totalForms: allForms.length,
    notStartedCount: 0,
    draftCount: 0,
    selfSubmittedCount: 0,
    managerReviewedCount: 0,
    completedCount: 0,
    gradedCount: 0,
    avgSelfScore: 0,
    avgManagerScore: 0,
    avgFinalScore: 0,
  };

  let selfSum = 0;
  let selfCnt = 0;
  let mgrSum = 0;
  let mgrCnt = 0;
  let finalSum = 0;
  let finalCnt = 0;

  const gradeCounts: Record<'A' | 'B' | 'C' | 'D', number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
  };

  type DeptAgg = {
    departmentId: number;
    code: string;
    name: string;
    totalForms: number;
    gradedCount: number;
    completedCount: number;
    scoreSum: number;
    A: number;
    B: number;
    C: number;
    D: number;
  };
  const deptMap = new Map<number, DeptAgg>();

  for (const f of allForms) {
    if (f.status === 'NOT_STARTED') overview.notStartedCount++;
    else if (f.status === 'DRAFT') overview.draftCount++;
    else if (f.status === 'SELF_SUBMITTED') overview.selfSubmittedCount++;
    else if (f.status === 'MANAGER_REVIEWED') overview.managerReviewedCount++;
    else if (f.status === 'COMPLETED') overview.completedCount++;

    if (f.selfTotalScore !== null && f.selfTotalScore !== undefined) {
      selfSum += f.selfTotalScore;
      selfCnt++;
    }
    if (f.managerTotalScore !== null && f.managerTotalScore !== undefined) {
      mgrSum += f.managerTotalScore;
      mgrCnt++;
    }
    const scoreForAvg = f.finalScore ?? f.managerTotalScore;
    if (scoreForAvg !== null && scoreForAvg !== undefined) {
      finalSum += scoreForAvg;
      finalCnt++;
    }

    const dept = f.employee.department;
    if (!deptMap.has(dept.id)) {
      deptMap.set(dept.id, {
        departmentId: dept.id,
        code: dept.code,
        name: dept.name,
        totalForms: 0,
        gradedCount: 0,
        completedCount: 0,
        scoreSum: 0,
        A: 0,
        B: 0,
        C: 0,
        D: 0,
      });
    }
    const dAgg = deptMap.get(dept.id)!;
    dAgg.totalForms++;
    if (f.status === 'COMPLETED') dAgg.completedCount++;

    if (f.finalGrade && ['A', 'B', 'C', 'D'].includes(f.finalGrade)) {
      const gKey = f.finalGrade as 'A' | 'B' | 'C' | 'D';
      gradeCounts[gKey]++;
      overview.gradedCount++;
      dAgg.gradedCount++;
      dAgg[gKey]++;
      if (scoreForAvg !== null && scoreForAvg !== undefined) {
        dAgg.scoreSum += scoreForAvg;
      }
    }
  }

  overview.avgSelfScore = selfCnt > 0 ? Math.round((selfSum / selfCnt) * 100) / 100 : 0;
  overview.avgManagerScore = mgrCnt > 0 ? Math.round((mgrSum / mgrCnt) * 100) / 100 : 0;
  overview.avgFinalScore = finalCnt > 0 ? Math.round((finalSum / finalCnt) * 100) / 100 : 0;

  const gradeDistribution = (['A', 'B', 'C', 'D'] as const).map((g) => ({
    grade: g,
    count: gradeCounts[g],
    percentage:
      overview.gradedCount > 0
        ? Math.round((gradeCounts[g] / overview.gradedCount) * 10000) / 100
        : 0,
  }));

  const departmentStats = Array.from(deptMap.values())
    .map((d) => {
      const rateA =
        d.gradedCount > 0 ? Math.round((d.A / d.gradedCount) * 10000) / 100 : 0;
      return {
        departmentId: d.departmentId,
        code: d.code,
        name: d.name,
        totalForms: d.totalForms,
        gradedCount: d.gradedCount,
        completedCount: d.completedCount,
        avgScore: d.gradedCount > 0 ? Math.round((d.scoreSum / d.gradedCount) * 100) / 100 : 0,
        A: d.A,
        B: d.B,
        C: d.C,
        D: d.D,
        rateA,
        exceedsQuotaA: d.gradedCount > 0 && rateA > quotaA,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));

  const overallRateA =
    overview.gradedCount > 0
      ? Math.round((gradeCounts.A / overview.gradedCount) * 10000) / 100
      : 0;

  const quotaAlert = {
    quotaA,
    overallRateA,
    countA: gradeCounts.A,
    gradedCount: overview.gradedCount,
    isOverallExceeded: overview.gradedCount > 0 && overallRateA > quotaA,
    exceededDepartments: departmentStats.filter((d) => d.exceedsQuotaA),
  };

  // Áp dụng bộ lọc phụ (mức xếp loại & trạng thái) cho danh sách kết quả chi tiết
  const filteredForms = allForms.filter((f) => {
    if (grade && grade !== 'ALL' && f.finalGrade !== grade) return false;
    if (status && status !== 'ALL' && f.status !== status) return false;
    return true;
  });

  return {
    period,
    overview,
    gradeDistribution,
    departmentStats,
    quotaAlert,
    records: filteredForms,
  };
}
