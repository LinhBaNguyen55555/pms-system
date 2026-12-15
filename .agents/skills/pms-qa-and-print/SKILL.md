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
   Snapshot số lượng bản ghi ở toàn bộ bảng ngay trước khi chạy test (không hardcode số tĩnh như `134` vì dữ liệu thực có thể phát sinh thêm như `HR0002`, `GoalCatalog`, kỳ mới) và khẳng định số lượng trước/sau hoàn toàn khớp nhau (`0` bản ghi `TEST_` còn sót).
2. **Tài khoản kiểm thử 3 vai trò** (mật khẩu `password123`):
   - `hr_council` (HR — 9 Tab quản trị)
   - `mgr_it` (Manager IT — 9 nhân sự trực thuộc)
   - `emp_nv0001` (Employee phòng HR, `manager: null` — kiểm tra trạng thái chưa gán quản lý)
   - `emp_nv0002` / `emp_nv0003` (Employee thực tế để kiểm tra quản lý, tự chấm, lịch sử & modal phúc khảo)
3. **Chạy script từ thư mục scratch & Kiểm thử Concurrency**:
   - Khi chạy script Node ngoài thư mục dự án, luôn gán `$env:NODE_PATH = (Resolve-Path ".\node_modules").Path`.
   - Kiểm thử tranh chấp `Promise.all` cho: phát hành phiếu song song (không `500`), tạo trùng khiếu nại `PENDING`, HR vs Manager cùng kết luận đơn (`[200, 409]`), xác nhận kết quả vs gửi khiếu nại đồng thời (loại trừ lẫn nhau), múi giờ `+07:00` (`16:59:59.999Z`), và thứ tự tự chấm `NOT_STARTED`.
4. **Kiểm tra trình duyệt đa độ phân giải laptop & đối chiếu sự thật**: Quét ở `1440×900`, `1366×768`, `1280×800`, `1280×720` và `1024×768` (`scrollWidth <= innerWidth`), xác nhận `Be Vietnam Pro` tải chuẩn (`0` phần tử `.font-mono`), Header giữ 1 dòng không xuyên chữ (`bg-white/95`), cột cố định `Thao tác` (`.ant-table-cell-fix-end`) đủ rộng và nền đặc không bị cắt icon, `TextArea showCount` không bị nút modal che, macOS Dock đáy màn hình không đè `<footer>` (`pb-24`), và luôn đọc ảnh chụp xác thực từ `BROWSER_HOST_FACTS` trước khi kết luận PASS.
5. **Nghiệm thu cuối sau lần sửa cuối cùng**: Dừng `next dev` → chạy `npx.cmd tsc --noEmit`, `npm.cmd run lint` (`0` lỗi/cảnh báo) và `npm.cmd run build` (`exit 0`) → khởi động lại `npm.cmd run dev` → chạy lại bộ API E2E & kiểm tra trình duyệt.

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
