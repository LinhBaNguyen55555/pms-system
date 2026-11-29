# PMS Enterprise — Workspace Rules

## 1. Giao diện Bảng, Bố cục & Điều hướng
- **Tiêu đề cột bảng (`<th>`)**: Toàn bộ bảng quản lý Ant Design (`<Table>`) và bảng xem trước/in HTML (`<table>`) phải bật viền lưới (`bordered`, màu biên `#cbd5e1` / `#e2e8f0`) và **căn giữa** toàn bộ tiêu đề cột (`text-align: center`).
- **Dữ liệu hàng trong bảng**: Áp dụng quy chuẩn theo từng cột trên toàn bộ bảng (`HR`, `MANAGER`, Drawer, Preview): mọi cột giá trị ngắn 1 dòng (Mã NV/PB/chức danh, Tên chức danh, Tên phòng ban Tab 2, Trưởng phòng, Nhóm cốt lõi, Thứ hạng, Danh hiệu, Điểm Min/Max, SĐT, Vai trò, Trạng thái, Auto-Phase, 3 Trạng thái nộp phiếu, Thao tác) **căn giữa** (`align: 'center'`); các cột đoạn văn/mô tả nhiều dòng (Mô tả tiêu chí, Mô tả thang điểm, Preview tiêu chí) **căn đều 2 bên** (`text-justify [text-align-last:left]`); riêng các khối nhiều dòng có cấu trúc (Họ tên + Email, Phòng ban + Badge ở Tab 1, Timeline 4 mốc) giữ **căn lề trái** thẳng hàng theo chiều dọc; giữ nguyên thẻ Hồ sơ `<Descriptions>` ở vai trò Nhân viên.
- **Thanh công cụ & Responsive**: Ô tìm kiếm, bộ lọc và nút tạo mới phía trên bảng phải thẳng hàng trên 1 hàng ngang và không tạo thanh cuộn ngang ở cả `1440×900` và `1280×800`.
- **Dữ liệu rỗng & Loading**: Không dùng giá trị nhân sự/quản lý giả làm fallback (`MGR003`, `NV0001`). Khi `session.manager === null`, hiển thị rõ trạng thái `Chưa gán người quản lý trực tiếp`; khi API đang tải, hiển thị trạng thái đang tải thay vì nhãn `Chưa phát hành phiếu`.
- **Xác thực & Header**: Tuyệt đối không tự động đăng nhập khi mở ứng dụng. Giữ thanh Header tối giản (chỉ nút Đổi mật khẩu và Đăng xuất; **không** thêm nút Tài liệu trên Header — truy cập xem/in tài liệu qua `/api/docs/download?doc=tech|testing&format=html`).

## 2. Bảo mật RBAC, API & Cơ sở dữ liệu
- **Giới hạn tự cập nhật hồ sơ**: `PUT /api/employees/[id]` với tài khoản non-HR chỉ được phép sửa `fullName` và `phone`; chặn nâng `role`, đổi `code`, `managerId`, `departmentId` hoặc sửa hồ sơ người khác (`403`), kiểm tra ID không hợp lệ (`400`) và bản ghi không tồn tại (`404`).
- **Phạm vi Manager**: Các thao tác như `POST /api/periods/[id]/remind` của `MANAGER` phải giới hạn trong nhân sự trực thuộc / phòng ban quản lý (`403` nếu vượt phạm vi).
- **Prisma Table Mapping**: Khi bảng PostgreSQL dùng tên khác tên model (ví dụ bảng `"EmployeeGoals"`), luôn khai báo `@@map("...")` trong `prisma/schema.prisma` và kiểm tra bằng `information_schema.tables` nếu gặp lỗi thiếu bảng.

## 3. Quy trình Windows, Next.js & Git
- **PowerShell 5.1**: Dùng `;` thay cho `&&`, gọi `npm.cmd` / `npx.cmd`, dùng `git grep` và `Select-Object` thay `rg`/`head`, dùng here-string `@' ... '@ | node` khi chạy script Node nội tuyến.
- **Tránh xung đột file lock `.next` và Prisma Engine**: Luôn dừng `next dev` trước khi chạy `npx.cmd prisma generate` hoặc `npm.cmd run build`, sau đó mới khởi động lại `npm.cmd run dev`.
- **Quản lý Git**: **Không** đưa các file `.pdf` xuất sẵn (như `TAI_LIEU_HUONG_DAN_KIEM_THU_PMS.pdf`) vào Git; chỉ `git push` khi người dùng yêu cầu rõ ràng.
