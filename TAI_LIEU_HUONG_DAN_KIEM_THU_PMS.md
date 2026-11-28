# TÀI LIỆU HƯỚNG DẪN KIỂM THỬ TOÀN DIỆN (QA TEST PLAN & CHECKLIST)

**Hệ thống:** Quản lý Hiệu suất & Đánh giá Xếp loại Nhân sự Doanh nghiệp (**PMS Enterprise**)  
**Phiên bản tài liệu:** 2.0 (Toàn diện End-to-End — API, RBAC, UI 3 Vai trò, Responsive & Dữ liệu nền)  
**Phạm vi:** Phân hệ Tổ chức Nhân sự, Kho Rubric & Mẫu phiếu, Kỳ đánh giá & Giám sát tiến độ, Xác thực & Phân quyền RBAC, Xuất/In Tài liệu.

| Thông tin đợt kiểm thử *(Điền khi in bản cứng / PDF)* | Nội dung ghi nhận |
| :--- | :--- |
| **Ngày thực hiện kiểm thử:** | `____ / ____ / 202__` |
| **Người thực hiện (QA / HR / Dev):** | `________________________________________` |
| **Địa chỉ môi trường & Độ phân giải:** | `http://localhost:3000` (`1440×900` Desktop & `1280×800` Laptop) |
| **Kết luận chung đợt kiểm thử:** | `☐ Đạt toàn bộ (PASS)` &nbsp;&nbsp;&nbsp; `☐ Có lỗi cần xử lý (FAIL)` |

---

## MỤC LỤC NHANH

1. [Ma Trận Môi Trường, Dữ Liệu Nền (Baseline) & Tài Khoản Kiểm Thử](#1-ma-trận-môi-trường-dữ-liệu-nền-baseline--tài-khoản-kiểm-thử)
2. [Phân Hệ 1: Xác Thực, Phân Quyền (RBAC) & Tổ Chức Nhân Sự (`TC-01` → `TC-08`)](#2-phân-hệ-1-xác-thực-phân-quyền-rbac--tổ-chức-nhân-sự)
3. [Phân Hệ 2: Kho Tiêu Chí Rubric, Mẫu Phiếu & Thang Điểm (`TC-09` → `TC-13`)](#3-phân-hệ-2-kho-tiêu-chí-rubric-mẫu-phiếu--thang-điểm)
4. [Phân Hệ 3: Kỳ Đánh Giá, Phát Hành Phiếu, Auto-Lock & Giám Sát (`TC-14` → `TC-18`)](#4-phân-hệ-3-kỳ-đánh-giá-phát-hành-phiếu-auto-lock--giám-sát)
5. [Phân Hệ 4: Giao Diện Bảng Lưới, Responsive & Tài Liệu In Ấn (`TC-19` → `TC-20`)](#5-phân-hệ-4-giao-diện-bảng-lưới-responsive--tài-liệu-in-ấn)
6. [Bảng Tổng Hợp Ghi Nhận Kết Quả (`TC-01` → `TC-20`) & Khung Ký Duyệt QA](#6-bảng-tổng-hợp-ghi-nhận-kết-quả-tc-01--tc-20--khung-ký-duyệt-qa)

---

## 1. MA TRẬN MÔI TRƯỜNG, DỮ LIỆU NỀN (BASELINE) & TÀI KHOẢN KIỂM THỬ

### 1.1. Chỉ số dữ liệu nền chuẩn (PostgreSQL Baseline)
Trước và sau mỗi đợt kiểm thử toàn diện (sử dụng tiền tố `TEST_` cho dữ liệu tạo mới rồi xóa dọn), đối chiếu lại các chỉ số sau:

| Thực thể dữ liệu | Số lượng chuẩn | Ghi chú cấu hình nền |
| :--- | :---: | :--- |
| **Nhân sự & Tài khoản (`Employee` / `User`)** | **134** | 100% tài khoản có trạng thái hoạt động, tỷ lệ gán `managerId` đạt khoảng `83%` |
| **Phòng ban (`Department`)** | **14** | Đầy đủ mã phòng ban doanh nghiệp (`BOD`, `HR`, `FIN`, `IT`, `RND`, `OPS`, `QA`, `MKT`, `SALES_B2B`, `SALES_B2C`, `CS`, `SCM`, `LEGAL`, `ADMIN`) |
| **Chức danh công việc (`Position`)** | **5** | `HEAD`, `DEPUTY`, `SENIOR`, `SPECIALIST`, `ASSOCIATE` |
| **Tiêu chí Rubric (`Criterion`)** | **9** | Chia đều `3` nhóm cốt lõi: `KPI` (3), `NĂNG LỰC` (3), `THÁI ĐỘ` (3) |
| **Mẫu phiếu chuẩn (`AppraisalTemplate`)** | **4** | `HEAD`, `SENIOR`, `SPECIALIST`, `ASSOCIATE` — tổng trọng số `100%` |
| **Thang điểm xếp loại (`GradingScale`)** | **4** | Hạng `A` (`90–100`), `B` (`75–89.9`), `C` (`50–74.9`), `D` (`< 50`) |
| **Kỳ đánh giá (`AppraisalPeriod`)** | **2** | Kỳ #2: `Quý 4/2026` (`OPEN` — Đang mở) & Kỳ #1: `Quý 1/2026` (`CLOSED` — Đã khóa sổ) |
| **Phiếu đánh giá đã phát hành (`EvaluationForm`)** | **268** | `134` phiếu cho `Quý 4/2026` + `134` phiếu cho `Quý 1/2026` |

### 1.2. Danh sách tài khoản kiểm thử theo vai trò

| STT | Vai trò | Tên đăng nhập | Mật khẩu | Hồ sơ & Phạm vi kiểm thử |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Hội đồng Nhân sự (`HR`)** | `hr_council` | `password123` | Lê Thanh Phương (`HR0001`). Quản trị đủ **9 Tab** hệ thống, tạo/khóa kỳ, phát hành phiếu, giám sát, cấp lại mật khẩu. |
| **2** | **Trưởng phòng IT (`MANAGER`)** | `mgr_it` | `password123` | Trần Minh Tuấn (`MGR003`). Phụ trách phòng `IT`, quản lý trực tiếp `9` nhân sự, đôn đốc trong phạm vi phòng mình. |
| **3** | **Trưởng phòng HR (`MANAGER`)** | `mgr_hr` | `password123` | Kiểm tra phân tách dữ liệu quản lý phòng Nhân sự & chặn nhắc nhở chéo phòng ban (`403`). |
| **4** | **Nhân viên (`EMPLOYEE`)** | `emp_nv0001` | `password123` | Phạm Thanh Quân (`NV0001` — phòng `HR`, **chưa gán quản lý**). Dùng test trạng thái trống `Chưa gán cấp trên` & phiếu `Quý 4/2026`. |
| **5** | **Nhân viên (`EMPLOYEE`)** | `emp_nv0002` | `password123` | Võ Thùy Vy (`NV0002` — phòng `FIN`, **có quản lý** `Đặng Thùy Dương - MGR002`). Dùng test hiển thị quản lý thực tế. |

---

## 2. PHÂN HỆ 1: XÁC THỰC, PHÂN QUYỀN (RBAC) & TỔ CHỨC NHÂN SỰ

### TC-01: Xác thực đăng nhập, Chống tự động đăng nhập & Đăng xuất
- **Mục tiêu:** Bảo đảm hệ thống không tự đăng nhập khi chưa có phiên hợp lệ, chặn sai thông tin đăng nhập, cấp cookie `httpOnly` khi đúng.
- **Các bước thực hiện:**
  1. Mở trình duyệt ẩn danh (hoặc xóa Cookie & `sessionStorage`), truy cập `http://localhost:3000`.
  2. Xác nhận màn hình **Đăng nhập hệ thống** hiển thị, tuyệt đối không tự vào thẳng dashboard.
  3. Nhập `hr_council` + sai mật khẩu (`wrongpass`) → Bấm **Đăng nhập**.
  4. Đăng nhập đúng lần lượt bằng `emp_nv0001`, `mgr_it`, `hr_council`, sau mỗi lượt bấm nút **Đăng xuất** ở góc phải Header.
- **Kết quả mong đợi:**
  - Sai mật khẩu/tài khoản: API `POST /api/auth/login` trả `401`, giao diện báo lỗi rõ ràng, không văng lỗi HTTP `500`.
  - Đăng nhập đúng: Hiệu ứng Confetti, thiết lập cookie `pms_token` (`httpOnly`), chuyển đúng giao diện của từng vai trò; Đăng xuất xóa sạch phiên và quay về màn hình Đăng nhập.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-02: Đổi mật khẩu cá nhân & Cấp lại mật khẩu (HR Reset)
- **Các bước thực hiện:**
  1. Đăng nhập một tài khoản thử nghiệm (`TEST_` hoặc `emp_nv0001`), bấm icon **Chìa khóa** → Đổi sang mật khẩu mới `newpass123`.
  2. Đăng xuất → Đăng nhập bằng mật khẩu mới; thử nhập lại mật khẩu cũ để chắc chắn mật khẩu cũ không còn hiệu lực.
  3. Đăng nhập `hr_council` → Tab 1 **Quản lý nhân sự** → Bấm nút **Cấp lại mật khẩu** (icon chìa khóa) trên dòng nhân sự đó → Xác nhận.
  4. Đăng nhập lại nhân sự bằng mật khẩu mặc định `password123` để khôi phục nguyên trạng.
- **Kết quả mong đợi:** `POST /api/auth/change-password` và `POST /api/auth/reset-password` trả `200 OK`; đổi mật khẩu không khớp mật khẩu cũ bị chặn `400`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-03: Kiểm soát phân quyền API (RBAC) & Chống leo thang đặc quyền
- **Mục tiêu:** Bảo vệ toàn diện các API nhạy cảm trước truy cập chưa đăng nhập, truy cập chéo vai trò và tự sửa vai trò cá nhân.
- **Các bước thực hiện (API / Postman / Script):**
  1. Gọi `13+` endpoint khi không gửi cookie `pms_token` (`/api/employees`, `/api/departments`, `/api/positions`, `/api/criteria`, `/api/templates`, `/api/grading-scales`, `/api/periods`, `/api/org-chart`, `/api/evaluations/my-form`, `/api/docs/download`, ...).
  2. Dùng phiên `EMPLOYEE` (`emp_nv0001`) và `MANAGER` (`mgr_it`) gọi các route quản trị chỉ dành cho `HR` (`POST/PUT/DELETE` phòng ban, chức danh, tiêu chí, mẫu phiếu, thang điểm, kỳ đánh giá, `publish-forms`, tạo/xóa nhân sự, import Excel, reset mật khẩu).
  3. Dùng phiên `emp_nv0001` gửi `PUT /api/employees/{id_của_mình}` cố tình truyền `{ "role": "HR", "code": "ADMIN999", "departmentId": 1 }`.
  4. Dùng phiên `emp_nv0001` gửi `PUT /api/employees/{id_người_khác}`.
- **Kết quả mong đợi:**
  - Chưa đăng nhập: Trả `401` hoặc `403` trên 100% route.
  - `EMPLOYEE`/`MANAGER` gọi route `HR-only`: Bị chặn HTTP `403`.
  - Self-update non-HR: Chỉ cập nhật được `fullName` và `phone`, **giữ nguyên** `role = EMPLOYEE` và `code = NV0001`; sửa hồ sơ người khác trả `403`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-04: Giao diện & Luồng vai trò Nhân viên (`EMPLOYEE`)
- **Các bước thực hiện:**
  1. Đăng nhập `emp_nv0001` (`NV0001` — chưa gán quản lý). Quan sát trạng thái tải ban đầu và dữ liệu hiển thị sau khi tải xong.
  2. Đăng xuất → Đăng nhập `emp_nv0002` (`NV0002` — có quản lý `MGR002`).
  3. Bấm **Tra cứu tiêu chí Rubric chuẩn** và mở/đóng Modal **Đổi mật khẩu tài khoản**.
- **Kết quả mong đợi:**
  - Trong lúc tải API, không hiện sai lệch cố định; sau khi tải xong, thẻ kỳ đánh giá hiện đúng `Đánh giá Hiệu suất Toàn diện Doanh nghiệp - Quý 4/2026` và nhãn `⚠️ Chưa nộp tự đánh giá`.
  - Tại `emp_nv0001`: Thẻ **Người quản lý trực tiếp (`managerId`)** hiển thị `Chưa gán người quản lý trực tiếp` + badge `Chưa gán cấp trên` (tuyệt đối không fallback giả sang `MGR003`).
  - Tại `emp_nv0002`: Hiển thị đúng `Đặng Thùy Dương` • `Mã: MGR002 • dangthuyduong.mgr002@pms.corp` • `Cấp duyệt trực tiếp`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-05: Giao diện & Luồng vai trò Trưởng phòng (`MANAGER`)
- **Các bước thực hiện:**
  1. Đăng nhập `mgr_it` (`Trần Minh Tuấn - MGR003`).
  2. Kiểm tra 4 thẻ KPI trên đầu trang, bảng `Danh sách nhân viên thuộc thẩm quyền phê duyệt (9)` và chức năng phân trang.
  3. Bấm **Hồ sơ** ở 1 nhân viên để xem Drawer chi tiết; bấm nút **Chuông nhắc nhở** ở nhân viên IT.
  4. Kiểm tra API `POST /api/periods/2/remind` khi `mgr_it` gửi cho nhân viên ngoài phòng IT hoặc truyền `target: "all"`.
- **Kết quả mong đợi:**
  - Hiển thị đủ `9` nhân sự phòng IT có `managerId = 4`, bảng kẻ lưới sắc nét, không lỗi HTTP >= `400`.
  - Nhắc nhở đúng nhân viên thuộc quyền/phòng ban trả `200`; nhắc nhở chéo phòng ban hoặc `all` bị chặn HTTP `403`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-06: Quản lý 14 Phòng ban (Tab 2) & 5 Chức danh (Tab 3)
- **Các bước thực hiện:**
  1. Đăng nhập `hr_council` → Vào Tab **Cơ cấu phòng ban (14)**.
  2. Tạo mới phòng ban mã `test_ui_dept`, tên `Phòng Kiểm Thử UI` → Xác nhận mã tự động viết hoa `TEST_UI_DEPT`, tổng số tăng lên `15`.
  3. Thử tạo trùng mã `TEST_UI_DEPT`, thử gọi `PUT/DELETE` với ID chữ cái (`abc`) và ID không tồn tại (`999999`).
  4. Thử bấm Xóa phòng `IT` (đang có nhân viên) → Sau đó bấm Xóa phòng `TEST_UI_DEPT` vừa tạo để dọn sạch về `14`.
  5. Vào Tab **Chức danh công việc (5)**: Kiểm tra đủ 5 chức danh (`HEAD`, `DEPUTY`, `SENIOR`, `SPECIALIST`, `ASSOCIATE`), test tạo/sửa/xóa `TEST_POS` và kiểm tra chặn xóa `SPECIALIST`.
- **Kết quả mong đợi:** Trùng mã (`400`), ID sai định dạng (`400`), không tìm thấy (`404`), đang có nhân sự (`400` kèm cảnh báo), xóa bản ghi test trả về đúng `14` phòng ban và `5` chức danh.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-07: Quản lý 134 Nhân sự (Tab 1) & Sơ đồ phân cấp động `managerId` (Tab 9)
- **Các bước thực hiện:**
  1. Tại Tab **Quản lý nhân sự (134)**: Gõ tìm kiếm `NV0001`, lọc theo phòng ban `IT`, lọc theo vai trò, bấm **Làm mới**.
  2. Mở Modal **Thêm nhân viên mới**: Kiểm tra chặn trùng mã `NV0001` và trùng email; tạo mới nhân sự `TEST_EMP01` **chưa chọn quản lý**.
  3. Mở Tab **Sơ đồ phân cấp `managerId` (Tab 9)**: Xác nhận `TEST_EMP01` xuất hiện trong nhóm cảnh báo đỏ *"Nhân sự chưa gán Trưởng phòng duyệt"*.
  4. Quay lại Tab 1 sửa `TEST_EMP01` gán vào quản lý `MGR003` (và thử tự chọn chính mình làm quản lý qua API để check chặn); quay lại Tab 9 xác nhận `TEST_EMP01` rời danh sách mồ côi sang dưới quyền `MGR003`.
  5. Xóa `TEST_EMP01` sạch sẽ và thử HR tự xóa chính mình (check cơ chế chặn tự xóa).
- **Kết quả mong đợi:** Không trùng mã/email (`400`), không tự chọn mình làm `managerId`, HR không tự xóa được chính mình, Org Chart đồng bộ tức thời, tổng nhân sự trở về `134`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-08: Xuất Excel mẫu 3-Sheet & Động cơ kiểm lỗi Import hàng loạt
- **Các bước thực hiện:**
  1. Tab 1 → **Nhập dữ liệu Excel** → Bấm **Tải template mẫu** (`GET /api/employees/export-template`).
  2. Mở file `.xlsx` kiểm tra đúng 3 sheet: `NhapNhanSu`, `DS_PhongBan`, `DS_ChucVu`.
  3. Chuẩn bị file test gồm: `1` dòng hợp lệ (`test_xls01`, mã thường để test `.toUpperCase()`) + `4` dòng lỗi (sai mã phòng ban `PHONG_AO`, sai mã chức danh, thiếu email bắt buộc, trùng email với nhân sự khác).
  4. Upload import (`POST /api/employees/import`) → Quan sát kết quả trả về → Xóa bản ghi `TEST_XLS01` sau kiểm tra.
- **Kết quả mong đợi:** Xuất đủ 3 sheet; Import trả `200` với `success: 1`, `errors: 4` liệt kê chính xác từng dòng lỗi và không làm gián đoạn hoặc sinh lỗi `500 P2002` vào CSDL.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

---

## 3. PHÂN HỆ 2: KHO TIÊU CHÍ RUBRIC, MẪU PHIẾU & THANG ĐIỂM

### TC-09: Kho tiêu chí Rubric (Tab 4) & Thư viện hành vi 1–5 sao
- **Các bước thực hiện:**
  1. Vào Tab **Kho tiêu chí Rubric (9)**: Kiểm tra `3` nhóm (`KPI`, `NĂNG LỰC`, `THÁI ĐỘ`), gõ tìm kiếm và kiểm tra căn hàng thanh công cụ + nút **Tạo tiêu chí mới**.
  2. Mở **Thang 5 mức độ** (Drawer hành vi): Kiểm tra đủ **Mức 1 đến Mức 5** kèm mô tả chi tiết.
  3. Tạo tiêu chí `TEST_CRIT`, sửa tên rồi xóa sạch; thử xóa tiêu chí đang gắn trong mẫu phiếu (ví dụ tiêu chí `#1`).
- **Kết quả mong đợi:** Tiêu chí test CRUD thành công; xóa tiêu chí đang dùng trong Template bị chặn (`400`).
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-10: Mẫu phiếu đánh giá (Tab 5) & Ràng buộc bất biến `∑ weight = 100%`
- **Các bước thực hiện:**
  1. Vào Tab **Mẫu phiếu đánh giá (4)** → Bấm **Thiết lập mẫu phiếu mới**.
  2. Chọn 3 tiêu chí với tổng trọng số = `80%` (`30% + 30% + 20%`). Thử lưu (qua UI và API `POST /api/templates`).
  3. Điều chỉnh thành `100%` (`40% + 30% + 30%`) và lưu mẫu `TEST_TMPL` → Thử xóa mẫu chuẩn đang gắn với phiếu đã phát hành → Cuối cùng xóa `TEST_TMPL`.
- **Kết quả mong đợi:** Khi `∑ weight ≠ 100%`, thanh đo báo cảnh báo và hệ thống chặn lưu (`400`); khi `= 100%` lưu thành công (`200`); chặn xóa mẫu đang có phiếu đánh giá (`400`).
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-11: Tiện ích Tự động cân đối đều trọng số (`Auto-Balance`)
- **Các bước thực hiện:**
  1. Trong Modal tạo/sửa mẫu phiếu, chọn `3` tiêu chí với trọng số bất kỳ (ví dụ `10%`, `15%`, `20%`) → Bấm **Cân đối đều trọng số**.
  2. Thử lại với `4` tiêu chí rồi bấm **Hủy** (không làm thay đổi mẫu thật).
- **Kết quả mong đợi:** Tự động chia đều: `3` tiêu chí thành `34% + 33% + 33% = 100%`; `4` tiêu chí thành `25% × 4 = 100%`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-12: Chế độ Xem trước Mẫu phiếu (`Template Preview`)
- **Các bước thực hiện:**
  1. Tại Tab 5, bấm **Xem trước** trên một mẫu phiếu hiện có (ví dụ `HEAD` hoặc `SPECIALIST`).
- **Kết quả mong đợi:** Modal hiển thị đầy đủ quốc hiệu/tiêu đề mẫu, thông tin chức danh áp dụng, bảng tiêu chí Rubric có viền kẻ lưới 4 phía + tiêu đề cột căn giữa, cột điểm tự chấm/quản lý và `3` khối chữ ký (Nhân viên, Trưởng phòng, Hội đồng HR).
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-13: Cấu hình Thang điểm & Xếp loại `A, B, C, D` (Tab 6)
- **Các bước thực hiện:**
  1. Vào Tab **Thang điểm xếp loại (4)**: Xác nhận đủ 4 bậc (`A`, `B`, `C`, `D`) với dải điểm hợp lệ trong bảng kẻ lưới.
  2. Thử gửi cấu hình lỗi (`minScore > maxScore` hoặc âm/vượt `100` qua API `PUT /api/grading-scales/[id]`).
- **Kết quả mong đợi:** Hiển thị chuẩn; dữ liệu dải điểm sai logic bị từ chối với HTTP `400`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

---

## 4. PHÂN HỆ 3: KỲ ĐÁNH GIÁ, PHÁT HÀNH PHIẾU, AUTO-LOCK & GIÁM SÁT

### TC-14: Khởi tạo Kỳ đánh giá (Tab 7) & Ràng buộc toán học 4 mốc thời hạn
- **Các bước thực hiện:**
  1. Vào Tab **Kỳ đánh giá & Đợt chấm (2)**: Xác nhận hiển thị đủ `Quý 4/2026` (`OPEN`, `134` phiếu) và `Quý 1/2026` (`CLOSED`, `134` phiếu), không có lỗi `500` trên `/api/periods`.
  2. Bấm **+ Khởi tạo kỳ đánh giá mới**, nhập ca lỗi 1 (`Ngày mở > Hạn NV tự nộp`), ca lỗi 2 (`Hạn NV nộp > Hạn QL duyệt`) để kiểm tra validation `400`.
  3. Tạo một kỳ thử nghiệm `TEST_PERIOD` đúng 4 mốc (`Mở < Hạn NV < Hạn QL ≤ Kết thúc`).
- **Kết quả mong đợi:** Bắt buộc đúng thứ tự `startDate < selfReviewDeadline < managerReviewDeadline ≤ endDate`; ca sai báo lỗi chi tiết và chặn tạo; ca đúng tạo thành công (`201`).
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-15: 5 Bộ thiết lập chu kỳ nhanh (`Quick Presets`)
- **Các bước thực hiện:**
  1. Trong Modal tạo kỳ đánh giá mới, bấm lần lượt: **Tháng này**, **Tháng tới**, **Quý này**, **6 Tháng (Bán niên)**, **Tổng kết Năm**.
- **Kết quả mong đợi:** Cả 4 ô mốc thời hạn tự động điền ngày chuẩn xác theo chu kỳ tương ứng mà không cần nhập tay. Đóng Modal sạch sẽ.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-16: Động cơ quét 134 nhân sự & Phát hành phiếu hàng loạt Idempotent
- **Các bước thực hiện:**
  1. Trên kỳ thử nghiệm `TEST_PERIOD`, bấm **Phát hành phiếu** (`POST /api/periods/{id}/publish-forms`).
  2. Sau khi tạo xong lần 1, bấm **Phát hành phiếu** lại lần 2 trên cùng kỳ đó.
  3. Kết thúc kiểm tra: Xóa toàn bộ `TEST_PERIOD` (cùng phiếu test kèm theo) để khôi phục còn đúng `2` kỳ và `268` phiếu.
- **Kết quả mong đợi:** Lần 1 tạo mới chính xác `134` phiếu; lần 2 bỏ qua toàn bộ `134` phiếu đã có (tuyệt đối không sinh trùng nhờ idempotency). Dọn sạch xong trả DB về `268` phiếu.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-17: Cơ chế Khóa / Mở form tự động theo thời gian thực (`Auto-Locking`)
- **Các bước thực hiện:**
  1. Kiểm tra API `GET /api/evaluations/my-form` (và `?periodId=1`, `?periodId=2`) dưới phiên `emp_nv0001`.
  2. Đối chiếu trạng thái `isSelfReviewLocked` và `isManagerReviewLocked` giữa `Quý 4/2026` (`OPEN`, còn hạn đến `20/12/2026`) và `Quý 1/2026` (`CLOSED`, đã quá hạn).
- **Kết quả mong đợi:** Với `Quý 4/2026`: `isSelfReviewLocked = false` (`🔓 Đang trong hạn nộp tự đánh giá`); với `Quý 1/2026` (`CLOSED`): `isSelfReviewLocked = true` và `isClosed = true`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-18: Dashboard Giám sát 14 Phòng ban (Tab 8) & Gửi đôn đốc (`Remind`)
- **Các bước thực hiện:**
  1. Vào Tab **Giám sát tiến độ nộp bài**: Xác nhận dropdown kỳ đánh giá mặc định chọn kỳ đang `OPEN` (`Quý 4/2026`), hiển thị đủ `14` phòng ban.
  2. Bấm **Xem danh sách** tại một phòng ban (ví dụ `BOD` — `9` nhân sự) để mở Drawer nhân sự chi tiết.
  3. Bấm **Đôn đốc** theo phòng ban hoặc **Đôn đốc toàn bộ chưa nộp**.
- **Kết quả mong đợi:** Dữ liệu tiến độ khớp `134` phiếu; Drawer hiển thị chính xác nhân sự và trạng thái nộp; lệnh nhắc nhở trả `200` với số lượng nhân sự mục tiêu chính xác.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

---

## 5. PHÂN HỆ 4: GIAO DIỆN BẢNG LƯỚI, RESPONSIVE & TÀI LIỆU IN ẤN

### TC-19: Thẩm định Giao diện Bảng Lưới, Header & Responsive (`1440×900` & `1280×800`)
- **Các bước thực hiện:**
  1. Kiểm tra thanh Header trên cả 3 vai trò: Xác nhận chỉ có Badge thông tin kỳ đánh giá, Badge người dùng, nút **Đổi mật khẩu** và **Đăng xuất** (**không còn nút Tài liệu** trên Header theo cấu hình).
  2. Kiểm tra tất cả bảng ở `HR` (Tabs 1–8), `MANAGER` và Modal Preview: Xác nhận đường lưới ô bảng rõ nét, toàn bộ tiêu đề cột (`th`) căn giữa, thanh công cụ Tab 4 thẳng hàng 1 dòng.
  3. Thu gọn khung trình duyệt về `1280×800` (Laptop) ở Tab 1, Tab 7, Tab 8: Đo kiểm tra không phát sinh thanh cuộn ngang trên trang (`scrollWidth ≤ innerWidth`).
- **Kết quả mong đợi:** Giao diện sạch, không chồng chữ/lệch nút; không tràn ngang ở cả `1440×900` và `1280×800`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

### TC-20: Kiểm tra Trang Xem & In Tài Liệu (`/api/docs/download`)
- **Các bước thực hiện:**
  1. Khi chưa đăng nhập: Gọi `GET /api/docs/download?doc=testing&format=html` → Kiểm tra trả `401`.
  2. Khi đã đăng nhập (thử cả `HR`, `MANAGER`, `EMPLOYEE`): Mở `http://localhost:3000/api/docs/download?doc=testing&format=html` và `http://localhost:3000/api/docs/download?doc=tech&format=html`.
  3. Kiểm tra nút **Tải file Markdown (.md)** và nút **In / Lưu thành PDF** (`Ctrl+P` / A4 Preview): Xác nhận ẩn thanh toolbar khi in, bảng không bị cắt đôi xấu giữa 2 trang.
- **Kết quả mong đợi:** Cả 2 bộ tài liệu tải Markdown (`200 OK`) và hiển thị trang xem/in A4 chuẩn sắc nét; giá trị `doc` không hợp lệ trả `400`.
- **Ghi nhận thực tế:** `☐ Đạt` &nbsp;&nbsp; `☐ Không đạt` &nbsp;&nbsp;|&nbsp;&nbsp; **Ghi chú:** `______________________________________________`

---

## 6. BẢNG TỔNG HỢP GHI NHẬN KẾT QUẢ (`TC-01` → `TC-20`) & KHUNG KÝ DUYỆT QA

### 6.1. Bảng kiểm nhanh toàn hệ thống (Quick Sign-off Checklist)

| Mã TC | Tên kịch bản kiểm thử | Nhóm ưu tiên | Đạt | Không đạt | Ghi chú / Mã lỗi phát sinh |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **TC-01** | Xác thực đăng nhập, chặn auto-login & đăng xuất | Blocker | `☐` | `☐` | |
| **TC-02** | Đổi mật khẩu cá nhân & HR cấp lại mật khẩu | High | `☐` | `☐` | |
| **TC-03** | Phân quyền API RBAC (`401`/`403`) & chống leo thang quyền | Critical | `☐` | `☐` | |
| **TC-04** | Giao diện & luồng `EMPLOYEE` (`managerId` + phiếu) | High | `☐` | `☐` | |
| **TC-05** | Giao diện & luồng `MANAGER` (cấp dưới + phạm vi đôn đốc) | High | `☐` | `☐` | |
| **TC-06** | Quản lý 14 Phòng ban & 5 Chức danh (`400`/`404`/chặn xóa) | Medium | `☐` | `☐` | |
| **TC-07** | Quản lý 134 Nhân sự & Sơ đồ phân cấp động `managerId` | High | `☐` | `☐` | |
| **TC-08** | Xuất Excel 3-Sheet & Import kiểm lỗi hàng loạt | High | `☐` | `☐` | |
| **TC-09** | Kho tiêu chí Rubric (9) & Drawer hành vi 1–5 sao | Medium | `☐` | `☐` | |
| **TC-10** | Mẫu phiếu chuẩn & Ràng buộc bất biến `∑ weight = 100%` | Critical | `☐` | `☐` | |
| **TC-11** | Tiện ích Tự động cân đối đều trọng số (`Auto-Balance`) | Medium | `☐` | `☐` | |
| **TC-12** | Chế độ Xem trước Mẫu phiếu (`Template Preview`) | Medium | `☐` | `☐` | |
| **TC-13** | Cấu hình Thang điểm xếp loại `A, B, C, D` | Medium | `☐` | `☐` | |
| **TC-14** | Khởi tạo Kỳ đánh giá & Toán học 4 mốc thời hạn | Critical | `☐` | `☐` | |
| **TC-15** | 5 Bộ thiết lập chu kỳ nhanh (`Quick Presets`) | Low | `☐` | `☐` | |
| **TC-16** | Phát hành phiếu tự động 134 nhân sự & tính Idempotent | Blocker | `☐` | `☐` | |
| **TC-17** | Cơ chế Khóa/Mở form tự động theo thời gian (`Auto-Lock`) | Critical | `☐` | `☐` | |
| **TC-18** | Dashboard Giám sát tiến độ 14 Phòng ban & Gửi đôn đốc | High | `☐` | `☐` | |
| **TC-19** | Giao diện bảng lưới, bỏ nút Tài liệu Header & Responsive | Medium | `☐` | `☐` | |
| **TC-20** | Xem & In A4/PDF Tài liệu Hướng dẫn & Kỹ thuật | Medium | `☐` | `☐` | |

### 6.2. Khung xác nhận nghiệm thu (QA & Stakeholders Sign-Off)

| Vai trò phê duyệt | Họ và tên | Kết luận nghiệm thu | Ngày & Chữ ký xác nhận |
| :--- | :--- | :---: | :---: |
| **Người thực hiện kiểm thử (QA)** | `______________________` | `☐ Đồng ý` &nbsp; `☐ Từ chối` | `____/____/202__` |
| **Đại diện Hội đồng Nhân sự (HR)** | `______________________` | `☐ Đồng ý` &nbsp; `☐ Từ chối` | `____/____/202__` |
| **Quản lý Kỹ thuật (Tech Lead)** | `______________________` | `☐ Đồng ý` &nbsp; `☐ Từ chối` | `____/____/202__` |

---
*Tài liệu Hướng dẫn Kiểm thử Toàn diện — Hệ thống PMS Enterprise (Phiên bản 2.0, chuẩn hóa in ấn A4/PDF).*
