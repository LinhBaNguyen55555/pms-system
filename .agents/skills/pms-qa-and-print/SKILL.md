---
name: pms-qa-and-print
description: >-
  Run comprehensive multi-role E2E QA verification (API, RBAC, Postgres baseline restoration, and browser checks)
  and generate print-ready A4 PDF manuals via /api/docs/download on Windows. Use when testing full PMS workflows,
  updating test documentation, or exporting/printing A4 PDF guides.
---

# PMS E2E QA & A4 PDF Print Runbook

## 1. Quy trình Kiểm thử Toàn diện & Bảo toàn Baseline
1. **Dữ liệu thử nghiệm cô lập**: Luôn dùng tiền tố `TEST_` cho mọi bản ghi tạo mới (nhân sự, phòng ban, chức danh, tiêu chí, mẫu phiếu, kỳ đánh giá) và xóa sạch sau khi kiểm thử để trả CSDL PostgreSQL về baseline chuẩn:
   `employees: 134`, `departments: 14`, `positions: 5`, `criteria: 9`, `templates: 4`, `gradingScales: 4`, `periods: 2` (`Quý 4/2026` OPEN & `Quý 1/2026` CLOSED), `evaluationForms: 268`, `goals: 3`.
2. **Tài khoản kiểm thử 3 vai trò** (mật khẩu `password123`):
   - `hr_council` (HR — 9 Tab quản trị)
   - `mgr_it` (Manager IT — 9 nhân sự trực thuộc)
   - `emp_nv0001` (Employee phòng HR, `manager: null` — kiểm tra trạng thái chưa gán quản lý)
   - `emp_nv0002` (Employee phòng FIN, `manager: MGR002` — kiểm tra quản lý thực tế)
3. **Kiểm tra trình duyệt & đối chiếu sự thật**: Kiểm tra ở cả `1440×900` và `1280×800` (`scrollWidth <= innerWidth`), xác nhận `.woff2` `Be Vietnam Pro` tải `200 OK` và biến `--ant-font-family` khớp, kiểm tra Header không lộ `(MGR003)`/`(US-*)` trên cả 3 vai trò, đọc DOM thực tế và đối chiếu ảnh chụp màn hình xác thực từ host trước khi kết luận PASS.
4. **Nghiệm thu cuối sau lần sửa cuối cùng**: Dừng `next dev` → chạy `npm.cmd run lint` (`0` lỗi) và `npm.cmd run build` (`exit 0`) → khởi động lại `npm.cmd run dev` → chạy lại bộ API E2E.

## 2. Quy trình Biên soạn & Xuất PDF Chuẩn A4 trên Windows
1. **An toàn cú pháp Markdown cho `marked.js` & In ấn**:
   - Dùng ký hiệu Unicode (`→`, `∑`, `≥`, `≤`, `≠`, `☐`) thay cho LaTeX `$...$`.
   - Không đặt dấu `~` sát ngay trước backtick (ví dụ tránh `` ~`83%` `` gây lỗi parser GFM; hãy viết `` khoảng `83%` ``).
2. **CSS chuẩn in A4 trong `/api/docs/download?doc=testing|tech&format=html`**:
   - Dùng `@page { size: A4 portrait; margin: 14mm 12mm 16mm 12mm; }` và ẩn `.toolbar` trong `@media print`.
   - Bọc mỗi thẻ `TC-*` trong khối `break-inside: avoid` để không cắt đôi test case qua trang; tách riêng bảng tổng hợp & khung ký duyệt sang trang mới.
   - Đặt `word-break: normal; overflow-wrap: normal;` trên `table th, table td, table code` (chỉ bật `overflow-wrap: anywhere` cho `code` ngoài bảng) để tránh ngắt giữa từ với các mã ngắn như `STT`, `hr_council`, `password123`.
3. **Xuất file PDF từ Chrome/Edge Headless qua đường dẫn ASCII**:
   - Đường dẫn thư mục dự án chứa dấu tiếng Việt (`Tài liệu`) dễ lỗi khi truyền trực tiếp vào `--print-to-pdf`.
   - Gọi `fetch` lấy HTML từ endpoint đang chạy kèm cookie đăng nhập, lưu tạm file `.html` vào thư mục scratch ASCII, chạy `chrome.exe` (hoặc `msedge.exe`) qua Node `execFileSync` với `--headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=8000 --user-data-dir=<ascii-dir> --print-to-pdf=<ascii-pdf>`, sau đó sao chép tới `TAI_LIEU_HUONG_DAN_KIEM_THU_PMS.pdf`.
4. **Xác nhận trực quan**: Mở đọc toàn bộ các trang của file `.pdf` vừa xuất bằng `read_file` để kiểm tra ngắt trang, căn lề bảng và lỗi font trước khi bàn giao.
