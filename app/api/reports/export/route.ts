import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { buildEvaluationReport } from '@/lib/report-utils';

const REWARD_LABELS: Record<string, string> = {
  KHEN_THUONG: 'Khen thưởng / Thưởng hiệu suất',
  TANG_LUONG: 'Đề xuất tăng lương',
  THANG_CHUC: 'Quy hoạch / Thăng chức',
  DAO_TAO_LAI: 'Đào tạo / Cải thiện hiệu suất (PIP)',
};

const FORM_STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa thực hiện',
  DRAFT: 'Đang lưu nháp',
  SELF_SUBMITTED: 'Chờ quản lý chấm',
  MANAGER_REVIEWED: 'Chờ Hội đồng chốt',
  COMPLETED: 'Đã chốt chính thức',
};

// GET /api/reports/export?periodId=...&departmentId=...&grade=...&status=...&quotaA=20
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR' && session.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'Không có quyền xuất báo cáo Excel!' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get('periodId');
    const departmentIdParam = searchParams.get('departmentId');
    const gradeParam = searchParams.get('grade');
    const statusParam = searchParams.get('status');
    const quotaAParam = searchParams.get('quotaA');

    let periodId = periodIdParam ? parseInt(periodIdParam, 10) : NaN;
    if (isNaN(periodId)) {
      const openPeriod = await prisma.appraisalPeriod.findFirst({
        where: { status: { in: ['OPEN', 'REVIEWING'] } },
        orderBy: { id: 'desc' },
      });
      const fallback = openPeriod || (await prisma.appraisalPeriod.findFirst({ orderBy: { id: 'desc' } }));
      if (!fallback) {
        return NextResponse.json({ error: 'Không có kỳ đánh giá để xuất' }, { status: 404 });
      }
      periodId = fallback.id;
    }

    const departmentId =
      departmentIdParam && departmentIdParam !== 'all'
        ? parseInt(departmentIdParam, 10)
        : null;
    const quotaA = quotaAParam ? Math.max(1, Math.min(100, parseFloat(quotaAParam) || 20)) : 20;

    const report = await buildEvaluationReport({
      periodId,
      departmentId: session.role === 'MANAGER' ? null : departmentId,
      managerEmployeeId: session.role === 'MANAGER' ? session.employeeId || null : null,
      grade: gradeParam || 'ALL',
      status: statusParam || 'ALL',
      quotaA,
    });

    if (!report) {
      return NextResponse.json({ error: 'Không tìm thấy kỳ đánh giá' }, { status: 404 });
    }

    // Sheet 1: Kết quả đánh giá chi tiết
    const rowsDetail = report.records.map((f, index) => {
      const reward = f.rewardProposals?.[0];
      return {
        STT: index + 1,
        'Mã NV': f.employee.code,
        'Họ và Tên': f.employee.fullName,
        'Phòng ban': f.employee.department?.name || '',
        'Chức danh': f.employee.position?.name || '',
        'Vai trò': f.employee.user?.role?.name || 'EMPLOYEE',
        'Điểm tự chấm': f.selfTotalScore ?? '',
        'Điểm QL/HĐ chấm': f.managerTotalScore ?? '',
        'Điểm chính thức': f.finalScore ?? '',
        'Xếp loại': f.finalGrade || 'Chưa xếp loại',
        'Trạng thái phiếu': FORM_STATUS_LABELS[f.status] || f.status,
        'Đề xuất đãi ngộ': reward ? REWARD_LABELS[reward.type] || reward.type : 'Không có',
        'Trạng thái đãi ngộ': reward ? reward.status : '',
        'Lý do đãi ngộ': reward?.reason || '',
        'Nhận xét đánh giá': f.managerNote || '',
      };
    });

    // Sheet 2: Thống kê theo phòng ban & Cảnh báo hạn mức A
    const rowsDept = report.departmentStats.map((d) => ({
      'Mã PB': d.code,
      'Tên Phòng Ban': d.name,
      'Tổng nhân sự': d.totalForms,
      'Đã xếp loại': d.gradedCount,
      'Đã chốt chính thức': d.completedCount,
      'Điểm TB': d.avgScore,
      'Hạng A': d.A,
      'Hạng B': d.B,
      'Hạng C': d.C,
      'Hạng D': d.D,
      'Tỷ lệ loại A (%)': d.rateA,
      [`Cảnh báo hạn mức A (>${quotaA}%)`]: d.exceedsQuotaA ? 'VƯỢT HẠN MỨC' : 'Đạt chuẩn',
    }));

    // Sheet 3: Tổng hợp Đề xuất đãi ngộ
    const rowsRewards = report.records
      .filter((f) => f.rewardProposals && f.rewardProposals.length > 0)
      .map((f, idx) => {
        const reward = f.rewardProposals[0];
        return {
          STT: idx + 1,
          'Mã NV': f.employee.code,
          'Họ và Tên': f.employee.fullName,
          'Phòng ban': f.employee.department?.name || '',
          'Điểm chính thức': f.finalScore ?? f.managerTotalScore ?? '',
          'Xếp loại': f.finalGrade || '',
          'Loại đề xuất': REWARD_LABELS[reward.type] || reward.type,
          'Lý do đề xuất': reward.reason || '',
          'Trạng thái phê duyệt': reward.status,
        };
      });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rowsDetail.length ? rowsDetail : [{ Thông_báo: 'Không có dữ liệu khớp bộ lọc' }]),
      'KetQua_DanhGia'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rowsDept.length ? rowsDept : [{ Thông_báo: 'Không có dữ liệu phòng ban' }]),
      'ThongKe_PhongBan'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rowsRewards.length ? rowsRewards : [{ Thông_báo: 'Chưa có đề xuất đãi ngộ' }]),
      'DeXuat_DaiNgo'
    );

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Bao_Cao_Danh_Gia_PMS_Ky_${periodId}.xlsx"`,
      },
    });
  } catch (error) {
    console.error('Error exporting evaluation report:', error);
    return NextResponse.json({ error: 'Lỗi xuất báo cáo Excel' }, { status: 500 });
  }
}
