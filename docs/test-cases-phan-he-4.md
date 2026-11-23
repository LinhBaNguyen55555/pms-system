# Test case thủ công – Phân hệ 4: Quản lý Mục tiêu KPI Đầu kỳ (US-07, US-05)

## 1. Chuẩn bị

| Hạng mục | Giá trị |
|---|---|
| Kỳ test | "Đánh giá Hiệu suất Quý 4/2026" (seed): 01/10/2026 – 31/12/2026, `status = OPEN`, `goalDeadline = 30/11/2026 23:59` |
| Nhân viên | `emp_nv0002` (NV0002, phòng FIN, quản lý trực tiếp là `mgr_fin` – MGR002) |
| Quản lý đúng quyền | `mgr_fin` |
| Quản lý KHÔNG thuộc quyền | `mgr_bod` (MGR001) |
| Trưởng bộ phận (không có managerId) | `mgr_fin` khi tự đăng ký KPI của mình |
| Hội đồng Nhân sự | `hr_council` |
| Mật khẩu chung | `password123` |

Chạy `npx prisma db seed` để có kỳ Quý 4/2026. Thao tác qua UI hoặc gọi API (Postman/Thunder Client) sau khi đăng nhập (`POST /api/auth/login`, cookie `pms_token`).

Ký hiệu: **NV** = nhân viên, **QL** = Trưởng bộ phận, **HR** = Hội đồng Nhân sự.

## 2. Danh sách test case

### 2.1. Đăng ký mục tiêu (US-07)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-01 | Tạo mục tiêu hợp lệ | NV đăng nhập → tab "Mục tiêu KPI của tôi" → chọn kỳ Q4 → "Thêm mục tiêu" → Lưu | title="Hoàn thành báo cáo tài chính Q4", expectedOutput="Báo cáo nộp đúng hạn, sai số 0", weight=40, dueDate=15/12/2026 | 200, toast "Đã thêm mục tiêu KPI (bản nháp)", dòng mới trạng thái **Nháp**, thanh tổng = 40/100% (đỏ) |
| TC-02 | Thiếu tên mục tiêu | POST `/api/goals` | title="   ", các trường khác hợp lệ | 400 "Tên mục tiêu không được để trống"; UI chặn ngay trên form |
| TC-03 | Thiếu kết quả đầu ra | POST `/api/goals` | expectedOutput bỏ trống | 400 "Kết quả đầu ra dự kiến là bắt buộc" |
| TC-04 | Tên quá 200 ký tự | POST `/api/goals` | title dài 201 ký tự | 400 "Tên mục tiêu tối đa 200 ký tự" |
| TC-05 | Trọng số = 0 | POST `/api/goals` | weight=0 | 400 "Trọng số phải lớn hơn 0" |
| TC-06 | Trọng số âm | POST `/api/goals` | weight=-5 | 400 "Trọng số phải lớn hơn 0" |
| TC-07 | Trọng số > 100 | POST `/api/goals` | weight=101 | 400 "Trọng số tối đa là 100%" |
| TC-08 | dueDate trước ngày bắt đầu kỳ | POST `/api/goals` | dueDate=2026-09-30 | 400 "Hạn hoàn thành phải nằm trong thời gian của kỳ đánh giá (...)"; UI không cho chọn ngày này |
| TC-09 | dueDate sau ngày kết thúc kỳ | POST `/api/goals` | dueDate=2027-01-05 | 400 như TC-08 |
| TC-10 | Sửa mục tiêu Nháp | Bấm biểu tượng Sửa trên dòng TC-01 → đổi weight=50 → Lưu | weight=50 | 200, tổng cập nhật |
| TC-11 | Xóa mục tiêu Nháp | Bấm Xóa → xác nhận | — | 200, dòng biến mất |
| TC-12 | Sửa mục tiêu của người khác | Đăng nhập NV khác → PUT `/api/goals/{id của NV0002}` | — | **403** "Bạn chỉ được thao tác trên mục tiêu KPI của chính mình" |

### 2.2. Gửi duyệt (BR-04)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-13 | Gửi khi tổng = 100 | Tạo 3 mục tiêu 40 + 30 + 30 → "Gửi duyệt" → xác nhận | — | 200, cả 3 mục tiêu chuyển **Chờ duyệt**, có `submittedAt`; thanh tổng màu xanh 100/100% |
| TC-14 | Gửi khi tổng ≠ 100 | 2 mục tiêu 40 + 30 → POST `/api/goals/submit` | `{ periodId }` | **400** "Tổng trọng số các mục tiêu phải bằng 100% (hiện tại: 70%)", body có `totalWeight: 70`; UI nút "Gửi duyệt" bị disable |
| TC-15 | Gửi khi tổng > 100 | 3 mục tiêu 50 + 40 + 30 → submit | — | 400 "(hiện tại: 120%)" |
| TC-16 | Gửi khi chưa có mục tiêu | Kỳ chưa có mục tiêu → submit | — | 400 "Bạn chưa có mục tiêu KPI nào để gửi duyệt" |
| TC-17 | Gửi lại khi không còn mục tiêu Nháp/Cần sửa | Sau TC-13 gọi submit lần nữa | — | 409 "Không có mục tiêu nào ở trạng thái Nháp hoặc Cần sửa để gửi duyệt" |

### 2.3. Khóa theo trạng thái (BR-03, BR-07)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-18 | Sửa mục tiêu đang Chờ duyệt | Sau TC-13 → PUT `/api/goals/{id}` | — | **409** "Mục tiêu đang chờ duyệt, không thể sửa hoặc xóa"; UI hiện biểu tượng khóa |
| TC-19 | Xóa mục tiêu đang Chờ duyệt | DELETE `/api/goals/{id}` | — | 409 như TC-18 |
| TC-20 | Sửa mục tiêu Đã duyệt | Sau khi QL duyệt → PUT `/api/goals/{id}` | — | **409** "Mục tiêu đã được phê duyệt và bị khóa, không thể sửa hoặc xóa" |
| TC-21 | Xóa mục tiêu Đã duyệt | DELETE `/api/goals/{id}` | — | 409 như TC-20 |

### 2.4. Hạn đăng ký (BR-01)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-22 | Tạo sau goalDeadline | Đặt `goalDeadline` của kỳ Q4 về quá khứ (SQL: `UPDATE "AppraisalPeriod" SET "goalDeadline"='2026-11-01' WHERE name='Đánh giá Hiệu suất Quý 4/2026'`) → POST `/api/goals` | — | **409** "Đã quá hạn đăng ký mục tiêu KPI của kỳ này (hạn chót: ...)"; UI: tag "Đã quá hạn đăng ký", nút Thêm/Sửa/Xóa/Gửi bị ẩn hoặc disable |
| TC-23 | Sửa / xóa / gửi sau goalDeadline | Như TC-22 → PUT, DELETE, submit | — | 409 cho cả 3 thao tác |
| TC-24 | goalDeadline = null dùng hạn tự đánh giá | Set `goalDeadline = NULL` → GET `/api/goals?periodId=` | — | `goalDeadline` trả về = `selfReviewDeadline` (20/12/2026) |
| TC-25 | Kỳ không ở trạng thái OPEN | Set `status='CLOSED'` → POST `/api/goals` | — | 409 "Kỳ đánh giá chưa mở hoặc đã đóng..." |

> Sau TC-22 → TC-25 nhớ khôi phục: `goalDeadline='2026-11-30 23:59:59'`, `status='OPEN'`.

### 2.5. Quản lý duyệt (US-05, BR-05, BR-06)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-26 | QL xem danh sách cấp dưới | `mgr_fin` → tab "Duyệt KPI cấp dưới" → chọn kỳ Q4 | — | Thấy NV0002 với badge "3 chờ duyệt"; mở ra thấy chi tiết 3 mục tiêu; không thấy nội dung bản Nháp |
| TC-27 | Lọc theo trạng thái | Chọn "Chờ duyệt" | status=SUBMITTED | Chỉ hiện nhân viên có mục tiêu chờ duyệt |
| TC-28 | Phê duyệt 1 mục tiêu | Bấm "Phê duyệt" → xác nhận | — | 200, mục tiêu chuyển **Đã duyệt**, có `reviewedBy`, `reviewedAt` |
| TC-29 | Yêu cầu sửa không nhập lý do | Bấm "Yêu cầu sửa" → để trống → Gửi | reviewNote="" | UI báo "Vui lòng nhập lý do yêu cầu sửa"; API trả **400** |
| TC-30 | Yêu cầu sửa lý do < 10 ký tự | Nhập "chua ro" | reviewNote="chua ro" | UI và API báo "Lý do yêu cầu sửa phải có ít nhất 10 ký tự" |
| TC-31 | Yêu cầu sửa hợp lệ | Nhập lý do → Gửi | reviewNote="Kết quả đầu ra chưa đo lường được, cần thêm chỉ số %" | 200, mục tiêu chuyển **Cần sửa** |
| TC-32 | NV thấy lý do & gửi lại thì reviewNote bị xóa | NV mở tab KPI → thấy khung vàng "Yêu cầu sửa từ ..." → Sửa → Gửi duyệt | — | Mục tiêu về **Chờ duyệt**, `reviewNote = null` (khung vàng biến mất) |
| TC-33 | Duyệt / yêu cầu sửa mục tiêu không ở trạng thái Chờ duyệt | POST `/api/manager/goals/{id}/approve` trên mục tiêu đã duyệt | — | **409** "Chỉ có thể xử lý mục tiêu đang ở trạng thái Chờ duyệt" |
| TC-34 | QL duyệt NV không thuộc quyền | `mgr_bod` → POST `/api/manager/goals/{id của NV0002}/approve` | — | **403** "Bạn không có quyền duyệt mục tiêu KPI của nhân viên này" |
| TC-35 | QL yêu cầu sửa NV không thuộc quyền | `mgr_bod` → POST `.../request-revision` | reviewNote hợp lệ | **403** |
| TC-36 | NV gọi API duyệt | `emp_nv0002` → POST `/api/manager/goals/{id}/approve` | — | **403** "Chỉ Trưởng bộ phận hoặc Hội đồng Nhân sự mới có quyền duyệt..." |
| TC-37 | Duyệt tất cả | NV0002 có 3 mục tiêu Chờ duyệt → `mgr_fin` bấm "Duyệt tất cả" → xác nhận | — | 200 "Đã phê duyệt 3 mục tiêu KPI", cả 3 chuyển **Đã duyệt** |
| TC-38 | Duyệt tất cả khi không có gì chờ duyệt | Gọi lại approve-all | `{ employeeId, periodId }` | 409 "Nhân viên này không có mục tiêu nào đang chờ duyệt" |
| TC-39 | Duyệt tất cả NV không thuộc quyền | `mgr_bod` → approve-all cho NV0002 | — | **403** |

### 2.6. Trưởng bộ phận đăng ký KPI – HR duyệt (BR-05)

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-40 | QL tự đăng ký KPI | `mgr_fin` → tab "Mục tiêu KPI của tôi" → tạo mục tiêu tổng 100 → Gửi duyệt | — | Người duyệt hiển thị "Hội đồng Nhân sự & Đánh giá"; mục tiêu **Chờ duyệt** |
| TC-41 | QL khác không duyệt được KPI của QL | `mgr_bod` → approve mục tiêu của MGR002 | — | **403** |
| TC-42 | QL không tự duyệt KPI của mình | `mgr_fin` → approve mục tiêu của chính mình | — | **403** "Bạn không thể tự duyệt mục tiêu KPI của chính mình" |
| TC-43 | HR duyệt KPI Trưởng bộ phận | `hr_council` → tab "Duyệt KPI Trưởng bộ phận" → thấy MGR002 → Duyệt tất cả | — | 200, mục tiêu của MGR002 chuyển **Đã duyệt** |
| TC-44 | HR không duyệt được NV có quản lý trực tiếp | `hr_council` → approve mục tiêu của NV0002 | — | **403** |

### 2.7. Kết hợp & biên

| ID | Mô tả | Bước | Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|
| TC-45 | Tổng tính cả mục tiêu đã duyệt | NV có 2 mục tiêu đã duyệt (60) + 1 cần sửa (40) → sửa thành 30 → gửi | — | 400 "(hiện tại: 90%)"; sửa lại 40 → gửi thành công, chỉ mục tiêu Cần sửa chuyển Chờ duyệt |
| TC-46 | Trọng số thập phân | weight=33.33 ×2 + 33.34 → gửi | — | Tổng = 100, gửi thành công |
| TC-47 | Hai QL/HR thao tác đồng thời | Mở 2 tab cùng duyệt 1 mục tiêu | — | Tab sau nhận 409, không ghi đè |
| TC-48 | Chưa đăng nhập | Xóa cookie → GET `/api/goals?periodId=` | — | **401** |
