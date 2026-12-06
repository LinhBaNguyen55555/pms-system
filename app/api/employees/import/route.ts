import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { hashPassword, getSession } from '@/lib/auth';

interface ExcelEmployeeRow {
  'Mã NV (*)'?: string | number;
  'Mã NV'?: string | number;
  code?: string | number;

  'Họ và tên (*)'?: string;
  'Họ và tên'?: string;
  'Họ và Tên (*)'?: string;
  'Họ và Tên'?: string;
  fullName?: string;

  'Email (*)'?: string;
  'Email'?: string;
  email?: string;

  'Số điện thoại'?: string | number;
  phone?: string | number;

  'Mã phòng ban (*)'?: string;
  'Mã phòng ban'?: string;
  deptCode?: string;

  'Mã chức vụ (*)'?: string;
  'Mã chức vụ'?: string;
  posCode?: string;

  'Mã quản lý trực tiếp'?: string;
  'Mã quản lý'?: string;
  managerCode?: string;
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    if (session.role !== 'HR') {
      return NextResponse.json({ error: 'Chỉ phòng nhân sự (HR) mới có quyền import nhân sự' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'Vui lòng chọn file Excel để tải lên!' }, { status: 400 });
    }

    const lowerName = (file.name || '').toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls') && !lowerName.endsWith('.csv')) {
      return NextResponse.json(
        { error: 'Định dạng tệp không hợp lệ! Vui lòng chọn file .xlsx, .xls hoặc .csv.' },
        { status: 400 }
      );
    }

    // 1. Đọc nội dung file Excel từ Buffer
    let rawRows: ExcelEmployeeRow[] = [];
    try {
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        return NextResponse.json({ error: 'File Excel không có trang tính hợp lệ!' }, { status: 400 });
      }
      const worksheet = workbook.Sheets[firstSheetName];
      rawRows = XLSX.utils.sheet_to_json<ExcelEmployeeRow>(worksheet);
    } catch {
      return NextResponse.json({ error: 'Không thể đọc tệp Excel. Vui lòng kiểm tra file đầu vào!' }, { status: 400 });
    }

    if (!rawRows || rawRows.length === 0) {
      return NextResponse.json({ error: 'File Excel không có dữ liệu để xử lý!' }, { status: 400 });
    }

    // 2. Tải sẵn danh mục Phòng ban, Chức vụ và Role Employee
    const [departments, positions, employeeRole] = await Promise.all([
      prisma.department.findMany(),
      prisma.position.findMany(),
      prisma.role.findUnique({ where: { name: 'EMPLOYEE' } }),
    ]);

    const deptMap = new Map(departments.map((d) => [d.code.trim().toUpperCase(), d.id]));
    const posMap = new Map(positions.map((p) => [p.code.trim().toUpperCase(), p.id]));

    let successCount = 0;
    const errors: string[] = [];
    const defaultHashedPassword = await hashPassword('password123');

    // 3. Xử lý từng dòng nhân sự trong file
    for (let index = 0; index < rawRows.length; index++) {
      const row = rawRows[index];
      const rowNum = index + 2; // Dòng 1 là header trong Excel

      const code = String(row['Mã NV (*)'] || row['Mã NV'] || row.code || '').trim().toUpperCase();
      const fullName = String(
        row['Họ và tên (*)'] || row['Họ và tên'] || row['Họ và Tên (*)'] || row['Họ và Tên'] || row.fullName || ''
      ).trim();
      const email = String(row['Email (*)'] || row['Email'] || row.email || '').trim().toLowerCase();
      const phone = String(row['Số điện thoại'] || row.phone || '').trim();
      const deptCode = String(row['Mã phòng ban (*)'] || row['Mã phòng ban'] || row.deptCode || '').trim().toUpperCase();
      const posCode = String(row['Mã chức vụ (*)'] || row['Mã chức vụ'] || row.posCode || '').trim().toUpperCase();
      const managerCode = String(row['Mã quản lý trực tiếp'] || row['Mã quản lý'] || row.managerCode || '').trim().toUpperCase();

      if (!code || !fullName || !email || !deptCode || !posCode) {
        errors.push(`Dòng ${rowNum}: Thiếu thông tin bắt buộc (Mã NV, họ tên, email, mã PB, mã CV).`);
        continue;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push(`Dòng ${rowNum}: Email "${email}" không đúng định dạng.`);
        continue;
      }

      const duplicateEmailOwner = await prisma.employee.findFirst({
        where: { email, NOT: { code } },
        select: { code: true },
      });
      if (duplicateEmailOwner) {
        errors.push(`Dòng ${rowNum}: Email "${email}" đã thuộc về nhân sự khác (${duplicateEmailOwner.code}).`);
        continue;
      }

      const departmentId = deptMap.get(deptCode);
      if (!departmentId) {
        errors.push(`Dòng ${rowNum}: Mã phòng ban "${deptCode}" không tồn tại trong hệ thống.`);
        continue;
      }

      const positionId = posMap.get(posCode);
      if (!positionId) {
        errors.push(`Dòng ${rowNum}: Mã chức vụ "${posCode}" không tồn tại trong hệ thống.`);
        continue;
      }

      // Tìm Quản lý trực tiếp nếu có khai báo mã
      let resolvedManagerId: number | null | undefined = undefined;
      if (managerCode) {
        if (managerCode === code) {
          errors.push(`Dòng ${rowNum}: Nhân sự "${code}" không thể tự làm quản lý trực tiếp của chính mình.`);
        } else {
          const mgr = await prisma.employee.findUnique({ where: { code: managerCode }, select: { id: true } });
          if (mgr) {
            resolvedManagerId = mgr.id;
          } else {
            errors.push(`Dòng ${rowNum}: Quản lý "${managerCode}" chưa có trong hệ thống, trường quản lý giữ nguyên.`);
          }
        }
      }

      const existingEmployee = await prisma.employee.findUnique({
        where: { code },
        select: { id: true, userId: true, managerId: true },
      });

      if (existingEmployee) {
        await prisma.employee.update({
          where: { id: existingEmployee.id },
          data: {
            fullName,
            email,
            phone: phone || null,
            departmentId,
            positionId,
            ...(resolvedManagerId !== undefined ? { managerId: resolvedManagerId } : {}),
          },
        });
      } else {
        const username = `emp_${code.toLowerCase()}`;
        await prisma.$transaction(async (tx) => {
          let userId: number | undefined;
          if (employeeRole) {
            const existingUser = await tx.user.findUnique({ where: { username }, select: { id: true } });
            if (existingUser) {
              userId = existingUser.id;
            } else {
              const user = await tx.user.create({
                data: {
                  username,
                  password: defaultHashedPassword,
                  roleId: employeeRole.id,
                },
              });
              userId = user.id;
            }
          }

          await tx.employee.create({
            data: {
              code,
              fullName,
              email,
              phone: phone || null,
              departmentId,
              positionId,
              managerId: resolvedManagerId ?? null,
              userId,
            },
          });
        });
      }

      successCount++;
    }

    return NextResponse.json({
      message: `Đã nạp thành công ${successCount} nhân sự!`,
      successCount,
      errors,
    });
  } catch (error) {
    console.error('Lỗi import excel:', error);
    return NextResponse.json({ error: 'Có lỗi xảy ra khi xử lý file Excel.' }, { status: 500 });
  }
}
