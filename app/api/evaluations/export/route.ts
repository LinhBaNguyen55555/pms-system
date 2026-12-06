import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import {
  buildCouncilAnalytics,
  EVALUATION_FORM_INCLUDE,
  isDepartmentHeadEmployee,
  parsePositiveInt,
  resolveGrade,
  REWARD_PROPOSAL_LABELS,
  type RewardProposalType,
} from '@/lib/evaluation-utils';

const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa tự chấm',
  DRAFT: 'Đang lưu nháp',
  SELF_SUBMITTED: 'Đã tự chấm (chờ QL)',
  MANAGER_REVIEWED: 'QL đã chấm (chờ HR)',
  COMPLETED: 'Hội đồng đã chốt chính thức',
};

const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã chấp thuận',
  REJECTED: 'Từ chối',
};

// GET: Xuất báo cáo tổng hợp đánh giá, xếp loại & đề xuất đãi ngộ ra Excel (.xlsx) phục vụ tính ngân sách (HR Only - US-04 - Mục 6.4)
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json(
        { error: 'Chỉ hội đồng nhân sự (HR) mới có quyền xuất báo cáo tổng hợp Excel' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');

    let targetPeriod = null;
    if (periodIdParam) {
      const parsedId = parsePositiveInt(periodIdParam);
      if (!parsedId) {
        return NextResponse.json({ error: 'Mã kỳ đánh giá không hợp lệ' }, { status: 400 });
      }
      targetPeriod = await prisma.appraisalPeriod.findUnique({ where: { id: parsedId } });
    } else {
      targetPeriod =
        (await prisma.appraisalPeriod.findFirst({ where: { status: 'OPEN' }, orderBy: { startDate: 'desc' } })) ||
        (await prisma.appraisalPeriod.findFirst({ orderBy: { startDate: 'desc' } }));
    }

    if (!targetPeriod) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá để xuất báo cáo' }, { status: 404 });
    }

    const [gradingScales, forms] = await Promise.all([
      prisma.gradingScale.findMany({ orderBy: { minScore: 'desc' } }),
      prisma.evaluationForm.findMany({
        where: { periodId: targetPeriod.id },
        include: EVALUATION_FORM_INCLUDE,
        orderBy: [
          { employee: { department: { name: 'asc' } } },
          { employee: { code: 'asc' } },
        ],
      }),
    ]);

    const analytics = buildCouncilAnalytics(
      forms,
      gradingScales,
      targetPeriod.gradeAQuota ?? 20
    );

    const formatRewardCell = (
      proposals: Array<{ type: string; status: string; reason: string | null }>,
      targetType: RewardProposalType
    ) => {
      const found = proposals.find((p) => p.type === targetType);
      if (!found) return { statusText: 'Không', reasonText: '' };
      return {
        statusText: `Có (${PROPOSAL_STATUS_LABELS[found.status] || found.status})`,
        reasonText: found.reason || '',
      };
    };

    // Sheet 1: Tổng hợp kết quả toàn công ty
    const summaryRows = forms.map((f, idx) => {
      const effScore = f.finalScore ?? f.managerTotalScore ?? null;
      const effGrade =
        f.finalGrade ||
        (effScore !== null ? resolveGrade(effScore, gradingScales)?.grade || null : null);

      const khenThuong = formatRewardCell(f.rewardProposals, 'KHEN_THUONG');
      const tangLuong = formatRewardCell(f.rewardProposals, 'TANG_LUONG');
      const daoTao = formatRewardCell(f.rewardProposals, 'DAO_TAO_LAI');

      return {
        'STT': idx + 1,
        'Mã NV': f.employee.code,
        'Họ và tên': f.employee.fullName,
        'Email': f.employee.email,
        'Phòng ban': f.employee.department?.name || '—',
        'Chức danh': f.employee.position?.name || '—',
        'Cấp bậc': isDepartmentHeadEmployee(f.employee) ? 'Trưởng bộ phận' : 'Nhân viên',
        'Trạng thái phiếu': STATUS_LABELS[f.status] || f.status,
        'Điểm tự chấm': f.selfTotalScore ?? '',
        'Điểm QL / HĐ chấm': f.managerTotalScore ?? '',
        'Điểm chung cuộc': effScore ?? '',
        'Xếp loại chính thức': effGrade ? `Hạng ${effGrade}` : 'Chưa xếp loại',
        'Đề xuất khen thưởng': khenThuong.statusText,
        'Lý do khen thưởng': khenThuong.reasonText,
        'Đề xuất tăng lương': tangLuong.statusText,
        'Lý do tăng lương': tangLuong.reasonText,
        'Đề xuất đào tạo lại': daoTao.statusText,
        'Ghi chú hội đồng': f.councilNote || f.managerNote || '',
      };
    });

    const wsSummary = XLSX.utils.json_to_sheet(
      summaryRows.length > 0
        ? summaryRows
        : [{ 'Thông báo': 'Chưa có phiếu đánh giá nào trong kỳ này.' }]
    );
    wsSummary['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 24 },
      { wch: 28 },
      { wch: 32 },
      { wch: 22 },
      { wch: 16 },
      { wch: 26 },
      { wch: 14 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 28 },
      { wch: 20 },
      { wch: 28 },
      { wch: 20 },
      { wch: 34 },
    ];

    // Sheet 2: Thống kê phổ điểm & Hạn mức Loại A theo phòng ban
    const deptRows = analytics.departmentStats.map((d, idx) => ({
      'STT': idx + 1,
      'Mã phòng': d.departmentCode,
      'Tên phòng ban': d.departmentName,
      'Tổng số phiếu': d.totalForms,
      'Đã có điểm': d.scoredForms,
      'Đã chốt chính thức': d.completedForms,
      'Điểm TB': d.avgScore ?? '',
      'Số hạng A': d.gradeCounts.A,
      'Tỷ lệ loại A (%)': d.gradeARate,
      'Hạn mức loại A (%)': analytics.gradeAQuota,
      'Kiểm soát hạn mức A': d.isOverQuotaA
        ? `Vượt hạn mức (+${d.excessA} suất)`
        : 'Đạt chuẩn',
      'Số hạng B': d.gradeCounts.B,
      'Số hạng C': d.gradeCounts.C,
      'Số hạng D': d.gradeCounts.D,
      'ĐX khen thưởng': d.rewardCounts.KHEN_THUONG,
      'ĐX tăng lương': d.rewardCounts.TANG_LUONG,
      'ĐX đào tạo lại': d.rewardCounts.DAO_TAO_LAI,
    }));

    const wsDept = XLSX.utils.json_to_sheet(
      deptRows.length > 0
        ? deptRows
        : [{ 'Thông báo': 'Chưa có thống kê phòng ban.' }]
    );
    wsDept['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 36 },
      { wch: 14 },
      { wch: 14 },
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 18 },
      { wch: 24 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
    ];

    // Sheet 3: Danh sách Đề xuất Đãi ngộ phục vụ Ngân sách
    const rewardRows: Array<Record<string, unknown>> = [];
    let rewardIdx = 1;
    for (const f of forms) {
      const effScore = f.finalScore ?? f.managerTotalScore ?? null;
      const effGrade =
        f.finalGrade ||
        (effScore !== null ? resolveGrade(effScore, gradingScales)?.grade || null : null);
      for (const rp of f.rewardProposals) {
        rewardRows.push({
          'STT': rewardIdx++,
          'Mã NV': f.employee.code,
          'Họ và tên': f.employee.fullName,
          'Phòng ban': f.employee.department?.name || '—',
          'Chức danh': f.employee.position?.name || '—',
          'Điểm chung cuộc': effScore ?? '',
          'Xếp loại chính thức': effGrade ? `Hạng ${effGrade}` : 'Chưa xếp loại',
          'Loại đãi ngộ':
            REWARD_PROPOSAL_LABELS[rp.type as RewardProposalType] || rp.type,
          'Trạng thái hội đồng duyệt': PROPOSAL_STATUS_LABELS[rp.status] || rp.status,
          'Lý do đề xuất': rp.reason || '',
        });
      }
    }

    const wsRewards = XLSX.utils.json_to_sheet(
      rewardRows.length > 0
        ? rewardRows
        : [{ 'Thông báo': 'Chưa có đề xuất đãi ngộ nào trong kỳ đánh giá này.' }]
    );
    wsRewards['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 24 },
      { wch: 32 },
      { wch: 22 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
      { wch: 24 },
      { wch: 42 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsSummary, 'TongHopKetQua');
    XLSX.utils.book_append_sheet(wb, wsDept, 'ThongKePhongBan');
    XLSX.utils.book_append_sheet(wb, wsRewards, 'NganSachDaiNgo');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const safePeriodSlug = `Ky_${targetPeriod.id}`;

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="BaoCao_DanhGia_XepLoai_PMS_${safePeriodSlug}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Error exporting council Excel report:', error);
    return NextResponse.json({ error: 'Lỗi xuất báo cáo tổng hợp Excel' }, { status: 500 });
  }
}
