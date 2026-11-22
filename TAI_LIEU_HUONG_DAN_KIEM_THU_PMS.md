# TÀI LIỆU HƯỚNG DẪN KIỂM THỬ CHI TIẾT (TEST PLAN & CHECKLIST)
## Hệ thống Quản lý Hiệu suất & Đánh giá Xếp loại Nhân sự Doanh nghiệp (PMS Enterprise)
**Phạm vi kiểm thử:** Phân hệ 1, Phân hệ 2 & Phân hệ 3 (Sprint 1 & Sprint 2)  
*Mục đích: Cung cấp kịch bản kiểm tra chi tiết từng tính năng, rà soát các trường hợp biên (edge cases) và phát hiện các điểm chưa hợp lý trong nghiệp vụ & giao diện.*

---

## MỤC LỤC TỔNG THỂ

1. [MA TRẬN MÔI TRƯỜNG & TÀI KHOẢN KIỂM THỬ](#1-ma-trận-môi-trường--tài-khoản-kiểm-thử)
2. [KỊCH BẢN KIỂM THỬ PHÂN HỆ 1: TỔ CHỨC, NHÂN SỰ & PHÂN QUYỀN (US-01, US-09)](#2-kịch-bản-kiểm-thử-phân-hệ-1-tổ-chức-nhân-sự--phân-quyền)
   - TC-01: Xác thực đăng nhập & Phân luồng giao diện 3 vai trò
   - TC-02: Đổi mật khẩu cá nhân & Cấp lại mật khẩu (HR)
   - TC-03: Quản lý 14 Phòng ban & Bổ nhiệm Trưởng phòng
   - TC-04: Quản lý Chức danh công việc & Cơ chế chặn xóa an toàn
   - TC-05: Thêm, sửa, xóa Hồ sơ Nhân sự & Ràng buộc chống trùng mã / email
   - TC-06: Cây Sơ đồ Tổ chức Động (Org Chart) & Bóc tách nhân sự mồ côi
   - TC-07: Xuất file Excel mẫu 3-Sheet & Nạp dữ liệu hàng loạt (Validation Engine)
3. [KỊCH BẢN KIỂM THỬ PHÂN HỆ 2: TIÊU CHÍ RUBRIC & MẪU PHIẾU CHUẨN (US-02)](#3-kịch-bản-kiểm-thử-phân-hệ-2-tiêu-chí-rubric--mẫu-phiếu-chuẩn)
   - TC-08: Quản trị Kho tiêu chí Rubric & Thư viện mô tả hành vi 1-5 sao
   - TC-09: Thiết lập Mẫu phiếu đánh giá & Ràng buộc bất biến $\sum \text{weight} = 100\%$
   - TC-10: Tiện ích Tự động cân đối đều trọng số (Auto-Balance)
   - TC-11: Chế độ Xem trước Mẫu phiếu (Template Preview)
   - TC-12: Cấu hình Thang điểm & Bảng quy chuẩn xếp loại (Hạng A, B, C, D)
4. [KỊCH BẢN KIỂM THỬ PHÂN HỆ 3: KỲ ĐÁNH GIÁ & GIÁM SÁT TIẾN ĐỘ (US-03)](#4-kịch-bản-kiểm-thử-phân-hệ-3-kỳ-đánh-giá--giám-sát-tiến-độ)
   - TC-13: Khởi tạo Kỳ đánh giá & Ràng buộc toán học 4 mốc thời hạn
   - TC-14: Thử nghiệm 5 bộ thiết lập chu kỳ nhanh (Quick Presets)
   - TC-15: Động cơ quét 134 nhân sự & Phát hành phiếu tự động hàng loạt
   - TC-16: Cơ chế Khóa / Mở form tự động theo thời gian thực (Auto-Locking)
   - TC-17: Dashboard Giám sát 14 Phòng ban theo 3 trạng thái chuẩn & Gửi đôn đốc (Remind)
5. [CHECKLIST THẨM ĐỊNH "TÍNH HỢP LÝ & CÁC ĐIỂM CẦN LƯU Ý ĐIỀU CHỈNH"](#5-checklist-thẩm-định-tính-hợp-lý--các-điểm-cần-lưu-ý-điều-chỉnh)

---

## 1. MA TRẬN MÔI TRƯỜNG & TÀI KHOẢN KIỂM THỬ

- **Địa chỉ truy cập ứng dụng:** `http://localhost:3000`
- **Trình duyệt khuyến nghị:** Google Chrome, Cốc Cốc, Microsoft Edge (Chế độ ẩn danh hoặc mở nhiều trình duyệt khác nhau để kiểm tra đồng thời nhiều phiên làm việc).

### Danh sách tài khoản thử nghiệm theo vai trò:

| STT | Nhóm vai trò | Tên đăng nhập | Mật khẩu | Phạm vi quyền hạn cần kiểm tra |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Hội đồng Nhân sự (HR)** | `hr_council` | `password123` | Toàn quyền quản trị 8 Tab, tạo kỳ, phát hành phiếu, giám sát toàn công ty, sửa cấu hình. |
| **2** | **Trưởng phòng IT (Manager)** | `mgr_it` | `password123` | Chỉ xem phòng ban IT, xem danh sách nhân sự cấp dưới trực thuộc (`managerId`), đôn đốc nộp bài. |
| **3** | **Trưởng phòng Nhân sự** | `mgr_hr` | `password123` | Quản lý cấp dưới phòng Nhân sự. |
| **4** | **Nhân viên (Employee)** | `emp_nv0001` | `password123` | Xem hồ sơ cá nhân, người duyệt trực tiếp, xem phiếu đánh giá của mình và cảnh báo khóa tự động. |
| **5** | **Nhân viên (Employee)** | `emp_nv0002` | `password123` | Nhân viên thuộc phòng ban khác để kiểm tra tính độc lập dữ liệu. |

---

## 2. KỊCH BẢN KIỂM THỬ PHÂN HỆ 1: TỔ CHỨC, NHÂN SỰ & PHÂN QUYỀN

### TC-01: Xác thực đăng nhập & Phân luồng giao diện 3 vai trò
- **Mục tiêu:** Kiểm tra đăng nhập với các nhóm quyền và xác minh giao diện chuyển hướng tương ứng.
- **Các bước thực hiện:**
  1. Truy cập `http://localhost:3000`.
  2. Để trống tài khoản/mật khẩu $\to$ Bấm "Đăng nhập" $\to$ Kiểm tra cảnh báo lỗi.
  3. Nhập sai mật khẩu $\to$ Kiểm tra thông báo *"Mật khẩu không chính xác!"*.
  4. Đăng nhập lần lượt với `emp_nv0001`, `mgr_it`, `hr_council`.
- **Kết quả mong đợi (Pass Criteria):**
  - Đăng nhập đúng: Có hiệu ứng pháo hoa Confetti, cookie `pms_token` được tạo với thuộc tính `httpOnly`.
  - `emp_nv0001`: Chỉ hiển thị giao diện Nhân viên (thông tin cá nhân, cấp trên trực tiếp, tra cứu Rubric).
  - `mgr_it`: Hiển thị giao diện Trưởng phòng (phòng ban phụ trách, danh sách cấp dưới, nút đôn đốc).
  - `hr_council`: Hiển thị đầy đủ thanh điều hướng 8 Tab quản trị toàn hệ thống.

---

### TC-02: Đổi mật khẩu cá nhân & Cấp lại mật khẩu (HR)
- **Các bước thực hiện:**
  1. Đăng nhập bất kỳ tài khoản $\to$ Bấm icon Chìa khóa (Góc trên bên phải) $\to$ Nhập mật khẩu cũ, mật khẩu mới $\to$ Xác nhận.
  2. Đăng xuất $\to$ Đăng nhập lại bằng mật khẩu mới $\to$ Xác nhận thành công.
  3. Đăng nhập bằng `hr_council` $\to$ Vào Tab "Quản lý nhân sự" $\to$ Bấm "Cấp lại mật khẩu" tại 1 nhân viên $\to$ Xác nhận.
  4. Đăng nhập nhân viên đó bằng mật khẩu mặc định `password123`.
- **Kết quả mong đợi:** Đổi mật khẩu thành công; HR có quyền reset mật khẩu nhân viên về mặc định mà không cần biết mật khẩu cũ của họ.

---

### TC-03: Quản lý 14 Phòng ban & Bổ nhiệm Trưởng phòng
- **Các bước thực hiện:**
  1. Đăng nhập `hr_council` $\to$ Vào Tab "Cơ cấu phòng ban".
  2. Bấm "Thêm phòng ban mới" $\to$ Nhập tên phòng: `Phòng Chuyển đổi số`, Mã: `DX` $\to$ Lưu.
  3. Bấm Sửa phòng `DX` $\to$ Thử đổi tên phòng và chọn bổ nhiệm Trưởng phòng phụ trách.
  4. Bấm Xóa một phòng ban đang có nhân viên (ví dụ phòng `IT`).
- **Kết quả mong đợi:**
  - Thêm phòng ban mới thành công, mã phòng tự động viết hoa (`UPPERCASE`).
  - Khi cố xóa phòng ban đang có nhân viên: Hệ thống **chặn xóa** và hiển thị cảnh báo đỏ *"Không thể xóa phòng ban đang có nhân sự!"*.

---

### TC-04: Quản lý Chức danh công việc & Cơ chế chặn xóa an toàn
- **Các bước thực hiện:**
  1. Vào Tab "Chức danh công việc".
  2. Kiểm tra danh sách 5 chức danh: `HEAD`, `DEPUTY`, `SENIOR`, `SPECIALIST`, `ASSOCIATE`.
  3. Bấm Thêm chức danh: Tên `Cố vấn cao cấp`, Mã `ADVISOR` $\to$ Lưu thành công.
  4. Thử xóa chức vụ `SPECIALIST` (đang có hàng chục nhân viên giữ chức vụ này).
- **Kết quả mong đợi:**
  - Chức vụ mới tạo thành công.
  - Khi xóa `SPECIALIST`: Hệ thống chặn và báo lỗi *"Không thể xóa chức danh đang được áp dụng cho ... nhân sự!"*.

---

### TC-05: Thêm, sửa, xóa Hồ sơ Nhân sự & Ràng buộc chống trùng
- **Các bước thực hiện:**
  1. Vào Tab "Quản lý nhân sự" $\to$ Bấm "Thêm nhân viên mới".
  2. Thử nhập một Mã nhân viên đã có sẵn (ví dụ: `NV0001`) $\to$ Bấm Lưu $\to$ Kiểm tra thông báo lỗi trùng mã.
  3. Thử nhập một Email đã có sẵn trong hệ thống $\to$ Bấm Lưu $\to$ Kiểm tra thông báo lỗi trùng email.
  4. Nhập đầy đủ thông tin hợp lệ $\to$ Chọn Phòng ban, Chức danh, và chọn Trưởng phòng trực tiếp (`managerId`) $\to$ Lưu.
- **Kết quả mong đợi:**
  - Chặn trùng mã NV và trùng email tuyệt đối.
  - Sau khi thêm thành công, nhân viên mới tự động có tài khoản đăng nhập `emp_mãnv` với mật khẩu mặc định `password123`.

---

### TC-06: Cây Sơ đồ Tổ chức Động (Org Chart) & Bóc tách nhân sự mồ côi
- **Các bước thực hiện:**
  1. Vào Tab "Sơ đồ phân cấp managerId".
  2. Quan sát từng thẻ phòng ban: Kiểm tra vị trí Trưởng phòng và danh sách cấp dưới thuộc quyền.
  3. Kiểm tra khu vực cảnh báo màu đỏ: *"Nhân sự chưa gán Trưởng phòng duyệt"*.
  4. Quay lại Tab "Quản lý nhân sự", sửa một nhân viên đang mồ côi gán vào Trưởng phòng của họ $\to$ Quay lại Tab Org Chart kiểm tra.
- **Kết quả mong đợi:** Nhân viên đó lập tức biến mất khỏi danh sách cảnh báo mồ côi và xuất hiện ngay dưới cây phân cấp của Trưởng phòng.

---

### TC-07: Xuất file Excel mẫu 3-Sheet & Nạp dữ liệu hàng loạt
- **Các bước thực hiện:**
  1. Vào Tab "Quản lý nhân sự" $\to$ Bấm "Nhập dữ liệu Excel".
  2. Bấm nút **"Tải template mẫu"** $\to$ Mở file tải về kiểm tra: Có đủ 3 sheet không? (Sheet 1: Form mẫu, Sheet 2: Danh mục mã phòng ban, Sheet 3: Danh mục mã chức danh).
  3. Thử chỉnh sửa file Excel: Cố tình gõ sai mã phòng ban (ví dụ `PHONG_AO`) hoặc để trống Email $\to$ Upload lên hệ thống.
- **Kết quả mong đợi:** Hệ thống từ chối nạp dòng sai và xuất bảng chi tiết: *"Dòng X: Mã phòng ban 'PHONG_AO' không tồn tại trong hệ thống"*, bảo đảm CSDL không bị rác.

---

## 3. KỊCH BẢN KIỂM THỬ PHÂN HỆ 2: TIÊU CHÍ RUBRIC & MẪU PHIẾU CHUẨN

### TC-08: Quản trị Kho tiêu chí Rubric & Thư viện mô tả hành vi 1-5 sao
- **Các bước thực hiện:**
  1. Vào Tab "Kho tiêu chí Rubric".
  2. Lọc thử theo nhóm: `KPI`, `NĂNG LỰC`, `THÁI ĐỘ`.
  3. Bấm icon Mắt (Xem chi tiết hành vi) tại tiêu chí bất kỳ $\to$ Kiểm tra ngăn kéo (Drawer) hiển thị 5 thẻ mô tả từ 1 sao đến 5 sao.
  4. Bấm "Tạo tiêu chí mới": Nhập tên tiêu chí, chọn nhóm, nhập mô tả hành vi 5 mức độ $\to$ Lưu.
- **Kết quả mong đợi:** Tiêu chí tạo mới lưu thành công, mô tả hành vi 5 sao định dạng JSON lưu trữ chuẩn xác.

---

### TC-09: Thiết lập Mẫu phiếu đánh giá & Ràng buộc $\sum \text{weight} = 100\%$
- **Các bước thực hiện:**
  1. Vào Tab "Mẫu phiếu đánh giá" $\to$ Bấm "Thiết lập mẫu phiếu mới".
  2. Chọn vị trí áp dụng: `Chuyên viên (SPECIALIST)`.
  3. Thêm 3 tiêu chí với trọng số: $30\% + 30\% + 20\% = 80\%$ (Chưa đủ 100%).
  4. Quan sát thanh tiến độ trọng số và trạng thái nút "Lưu mẫu phiếu".
  5. Thử bấm Lưu $\to$ Kiểm tra thông báo cảnh báo.
  6. Điều chỉnh trọng số thành: $40\% + 30\% + 30\% = 100\%$ (Đúng 100%).
- **Kết quả mong đợi:**
  - Khi tổng khác 100%: Thanh tiến độ cảnh báo màu vàng/đỏ, nút Lưu bị vô hiệu hóa (`disabled`) hoặc cảnh báo lỗi rõ ràng.
  - Khi đủ 100%: Thanh tiến độ chuyển màu xanh lá cây (`100% HOÀN HẢO`), nút Lưu mở và lưu thành công vào CSDL.

---

### TC-10: Tiện ích Tự động cân đối đều trọng số (Auto-Balance)
- **Các bước thực hiện:**
  1. Trong Modal tạo/sửa mẫu phiếu, chọn 3 tiêu chí bất kỳ (trọng số lộn xộn, ví dụ 10%, 15%, 20%).
  2. Bấm nút **"Cân đối đều trọng số"**.
  3. Thử lại với 4 tiêu chí hoặc 6 tiêu chí.
- **Kết quả mong đợi:** Hệ thống tự động chia đều: Với 3 tiêu chí chia thành $34\% + 33\% + 33\% = 100\%$; với 4 tiêu chí chia $25\% \times 4 = 100\%$.

---

### TC-11: Chế độ Xem trước Mẫu phiếu (Template Preview)
- **Các bước thực hiện:**
  1. Tại danh sách mẫu phiếu, bấm nút **"Xem trước"** tại mẫu phiếu bất kỳ.
- **Kết quả mong đợi:** Mở Modal biểu mẫu hoàn chỉnh: Có tiêu đề công ty, thông tin chức danh áp dụng, bảng tiêu chí gắn sao Rubric 5 mức, ô điểm tự chấm, ô điểm quản lý chấm và 3 khung ký tên (Nhân viên, Trưởng phòng, Hội đồng HR).

---

### TC-12: Cấu hình Thang điểm & Bảng quy chuẩn xếp loại (A, B, C, D)
- **Các bước thực hiện:**
  1. Vào Tab "Thang điểm xếp loại".
  2. Kiểm tra 4 bậc: Hạng A (90-100), Hạng B (75-89.9), Hạng C (50-74.9), Hạng D (<50).
  3. Bấm icon Sửa tại Hạng A $\to$ Điều chỉnh mô tả tiêu chuẩn hoàn thành $\to$ Lưu.
- **Kết quả mong đợi:** Thang điểm cập nhật ngay lập tức và áp dụng toàn hệ thống.

---

## 4. KỊCH BẢN KIỂM THỬ PHÂN HỆ 3: KỲ ĐÁNH GIÁ & GIÁM SÁT TIẾN ĐỘ

### TC-13: Khởi tạo Kỳ đánh giá & Ràng buộc toán học 4 mốc thời hạn
- **Các bước thực hiện:**
  1. Đăng nhập `hr_council` $\to$ Vào Tab "Kỳ đánh giá & Đợt chấm" $\to$ Bấm "Khởi tạo kỳ đánh giá mới".
  2. **Thử nghiệm ca nhập lỗi 1 (Nghịch đảo ngày bắt đầu & hạn nộp):**
     - Ngày mở kỳ: `2026-12-25`
     - Hạn NV tự nộp: `2026-12-20` (Trước ngày mở kỳ)
     - Bấm Lưu $\to$ Kiểm tra thông báo lỗi.
  3. **Thử nghiệm ca nhập lỗi 2 (Hạn NV nộp sau hạn Quản lý duyệt):**
     - Hạn NV tự nộp: `2026-12-28`
     - Hạn QL duyệt: `2026-12-25`
     - Bấm Lưu $\to$ Kiểm tra thông báo lỗi.
- **Kết quả mong đợi:** Hệ thống bắt buộc tuân thủ: $\text{Ngày mở} < \text{Hạn tự nộp} < \text{Hạn QL duyệt} \le \text{Ngày kết thúc}$. Báo lỗi chi tiết đúng từng trường hợp vi phạm.

---

### TC-14: Thử nghiệm 5 bộ thiết lập chu kỳ nhanh (Quick Presets)
- **Các bước thực hiện:**
  1. Trong Modal tạo kỳ, bấm lần lượt các nút:
     - 📅 **Tháng này**
     - 📅 **Tháng tới**
     - 📊 **Quý này**
     - 🌓 **6 Tháng (Bán niên)**
     - 🌟 **Tổng kết Năm**
- **Kết quả mong đợi:** Cả 4 ô ngày tháng tự động nhảy đúng mốc logic của chu kỳ đó mà không cần người dùng nhập tay bất kỳ con số nào.

---

### TC-15: Động cơ quét 134 nhân sự & Phát hành phiếu tự động hàng loạt
- **Các bước thực hiện:**
  1. Tại một kỳ đánh giá đang ở trạng thái `DRAFT` hoặc `OPEN`, bấm nút **"Phát hành phiếu"**.
  2. Đọc thông báo xác nhận $\to$ Bấm "Phát hành ngay".
  3. Kiểm tra cột "Phiếu đã phát hành".
- **Kết quả mong đợi:**
  - Xuất hiện thông báo chúc mừng kèm Confetti: *"Đã phát hành thành công 134 phiếu đánh giá mới cho toàn bộ nhân sự!"*.
  - Số lượng phiếu cập nhật lên `134`.
  - Nếu bấm lại nút phát hành lần 2: Hệ thống thông báo bỏ qua (không bao giờ sinh trùng lặp phiếu nhờ cơ chế `upsert`).

---

### TC-16: Cơ chế Khóa / Mở form tự động theo thời gian thực (Auto-Locking)
- **Các bước thực hiện:**
  1. Đăng nhập `emp_nv0001` (Nhân viên).
  2. Xem widget "Tiến độ kỳ đánh giá của tôi":
     - Nếu kỳ còn hạn: Hiển thị tag xanh *"🔓 Đang trong hạn nộp tự đánh giá"*.
     - Nếu kỳ đã quá hạn hoặc kỳ bị HR Đóng/Khóa sổ (`CLOSED`): Hiển thị cảnh báo đỏ *"🔒 ĐÃ KHÓA NỘP TỰ ĐÁNH GIÁ (Quá hạn hoặc đã đóng kỳ)"*.
  3. Dùng tài khoản `hr_council` bấm nút Khóa sổ/Đóng kỳ $\to$ Đăng nhập lại `emp_nv0001` kiểm tra xem form có bị khóa ngay lập tức không.
- **Kết quả mong đợi:** Cơ chế khóa thời gian thực hoạt động đồng bộ trên cả màn hình người dùng lẫn API máy chủ (chặn sửa khi quá hạn).

---

### TC-17: Dashboard Giám sát 14 Phòng ban & Gửi đôn đốc (Remind)
- **Các bước thực hiện:**
  1. Đăng nhập `hr_council` $\to$ Vào Tab "Giám sát tiến độ nộp bài".
  2. Chọn Kỳ đánh giá ở dropdown đỉnh trang $\to$ Kiểm tra 4 thẻ số liệu tổng quan (*Tổng phiếu, Chưa làm, Đã tự chấm, Quản lý đã chấm*).
  3. Kiểm tra bảng 14 phòng ban:
     - Quan sát 3 cột trạng thái: **Chưa làm $\to$ Đã tự chấm $\to$ Quản lý đã chấm**.
     - Quan sát màu sắc thanh % tiến độ (🟢 Xanh lá $\ge 80\%$, 🟡 Vàng $50-79\%$, 🔴 Đỏ $< 50\%$).
  4. Bấm nút **"Xem danh sách"** tại một phòng ban $\to$ Kiểm tra Ngăn kéo (Drawer) mở ra danh sách từng nhân viên trong phòng kèm điểm số và trạng thái.
  5. Bấm nút **"Đôn đốc phòng này"** hoặc bấm nút **"Đôn đốc toàn bộ chưa nộp"**.
- **Kết quả mong đợi:** 
  - Drawer hiển thị chính xác danh sách nhân sự của phòng.
  - Lệnh đôn đốc kích hoạt thành công và hiển thị thông báo: *"Đã phát lệnh đôn đốc nộp bài thành công tới X nhân sự..."*.

---

## 5. CHECKLIST THẨM ĐỊNH "TÍNH HỢP LÝ & CÁC ĐIỂM CẦN LƯU Ý ĐIỀU CHỈNH"

Dưới đây là bảng tự đánh giá để bạn và đội ngũ cùng rà soát xem luồng thao tác thực tế có điểm nào chưa hợp lý so với quy chế công ty của bạn không:

| Tiêu chí thẩm định | Câu hỏi rà soát thực tế | Trạng thái hệ thống hiện tại | Gợi ý điều chỉnh nếu muốn |
| :--- | :--- | :---: | :--- |
| **1. Cơ cấu phòng ban** | 14 phòng ban hiện tại đã đúng tên gọi thực tế trong doanh nghiệp của bạn chưa? | Có sẵn 14 phòng ban chuẩn (`IT`, `HR`, `SALES`, `MKT`,...) | Có thể thêm/sửa trực tiếp trên Tab Phòng ban. |
| **2. Danh mục chức danh** | 5 chức vụ (`HEAD`, `DEPUTY`, `SENIOR`, `SPECIALIST`, `ASSOCIATE`) có cần đổi tên tiếng Việt không? | Đã gắn nhãn tiếng Việt rõ ràng | Có thể bổ sung chức danh riêng trong Tab Chức danh. |
| **3. Tỷ lệ trọng số 100%** | Mẫu phiếu hiện tại bắt buộc đúng $100\%$ có bị quá khắt khe không? | Khóa nút Lưu nếu khác 100% | Rất chuẩn toán học để xếp loại A, B, C, D không bị méo điểm. |
| **4. Thời hạn tự chấm & duyệt** | Thời gian nhân viên tự làm bài thường là bao nhiêu ngày trong quy chế của bạn? | Cho phép tự chọn ngày hoặc dùng Preset (thường 15-20 ngày tự làm, 7 ngày quản lý duyệt) | Có thể chỉnh lại ngày trong Modal tạo kỳ. |
| **5. Cơ chế đôn đốc** | Khi bấm nút "Đôn đốc", bạn muốn hiện thông báo trên web hay muốn tích hợp gửi email tự động? | Hiện thông báo Toast + Log hệ thống thời gian thực | Có thể mở rộng gửi Email SMTP ở các sprint tiếp theo. |
| **6. Giao diện xem trên máy tính** | Bảng Dashboard 14 phòng ban có dễ nhìn và trực quan với bạn không? | 3 trạng thái phân tách rõ ràng kèm thanh màu tiến độ | Bố cục dạng bảng rộng (wide screen) trực quan. |

---
*Tài liệu được tạo tự động bởi PMS Enterprise System Engineering Team.*
