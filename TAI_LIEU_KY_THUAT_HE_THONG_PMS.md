# BÁO CÁO KỸ THUẬT & KIẾN TRÚC HỆ THỐNG PMS ENTERPRISE
## Hệ thống Quản lý Hiệu suất & Đánh giá Xếp loại Nhân sự Doanh nghiệp
**Tài liệu đặc tả kỹ thuật chi tiết Phân hệ 1, Phân hệ 2 & Phân hệ 3**  
*Phiên bản kiến trúc: 3.0 (Next.js 16 • React 19 • TypeScript • Prisma 6 • PostgreSQL Neon Serverless)*

---

## MỤC LỤC TỔNG THỂ

1. [TỔNG QUAN KIẾN TRÚC HỆ THỐNG PMS ENTERPRISE](#1-tổng-quan-kiến-trúc-hệ-thống-pms-enterprise)
   - 1.1. Mục tiêu & Phạm vi bài toán
   - 1.2. Tech Stack & Công nghệ nền tảng
   - 1.3. Mô hình quan hệ thực thể tổng thể (Global ERD)
   - 1.4. Ma trận phân quyền 3 cấp (Role-Based Access Control - RBAC)
2. [PHÂN HỆ 1: QUẢN TRỊ CƠ CẤU TỔ CHỨC, NHÂN SỰ & PHÂN CẤP DUYỆT (US-01 & US-09)](#2-phân-hệ-1-quản-trị-cơ-cấu-tổ-chức-nhân-sự--phân-cấp-duyệt-us-01--us-09)
   - 2.1. Nghiệp vụ Quản trị Phòng ban & Chức danh
   - 2.2. Hồ sơ Nhân sự & Định tuyến phân cấp phê duyệt (`managerId`)
   - 2.3. Cây Sơ đồ Tổ chức Động (Dynamic Org Chart)
   - 2.4. Động cơ Nhập / Xuất dữ liệu Excel 3-Sheet tự động
   - 2.5. Bảo mật & Xác thực phiên với JWT HttpOnly Cookie
   - 2.6. Đặc tả danh mục API Endpoints Phân hệ 1
3. [PHÂN HỆ 2: KHO TIÊU CHÍ RUBRIC & MẪU PHIẾU ĐÁNH GIÁ CHUẨN HÓA (US-02)](#3-phân-hệ-2-kho-tiêu-chí-rubric--mẫu-phiếu-đánh-giá-chuẩn-hóa-us-02)
   - 3.1. Kho Tiêu chí Đánh giá Rubric 3 nhóm cốt lõi
   - 3.2. Thư viện mô tả hành vi 5 mức độ (Behavior-Anchored Rubric)
   - 3.3. Thiết lập Mẫu phiếu Đánh giá theo Vị trí & Ràng buộc $\sum \text{weight} = 100\%$
   - 3.4. Chế độ Xem trước Mẫu phiếu (Template Preview)
   - 3.5. Bảng Quy chuẩn Thang điểm & Xếp loại A / B / C / D
   - 3.6. Đặc tả danh mục API Endpoints Phân hệ 2
4. [PHÂN HỆ 3: KHỞI TẠO KỲ ĐÁNH GIÁ & GIÁM SÁT TIẾN ĐỘ TOÀN DIỆN (US-03)](#4-phân-hệ-3-khởi-tạo-kỳ-đánh-giá--giám-sát-tiến-độ-toàn-diện-us-03)
   - 4.1. Khởi tạo Kỳ đánh giá định kỳ & Ràng buộc logic mốc thời hạn
   - 4.2. Bộ công cụ mẫu thiết lập nhanh chu kỳ (Quick Presets Engine)
   - 4.3. Động cơ Quét nhân sự & Phát hành phiếu đánh giá tự động hàng loạt
   - 4.4. Cơ chế Khóa / Mở form tự động theo thời gian thực (Auto-Locking Engine)
   - 4.5. Bảng Dashboard Giám sát Tiến độ Nộp phiếu 14 Phòng ban (3 Trạng thái chuẩn)
   - 4.6. Cơ chế Gửi đôn đốc nộp bài thông minh (Remind Engine)
   - 4.7. Đặc tả danh mục API Endpoints Phân hệ 3
5. [CẨM NANG HỎI - ĐÁP BẢO VỆ DỰ ÁN & ĐỒ ÁN (DEFENSE Q&A CHEAT SHEET)](#5-cẩm-nang-hỏi---đáp-bảo-vệ-dự-án--đồ-án-defense-qa-cheat-sheet)

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG PMS ENTERPRISE

### 1.1. Mục tiêu & Phạm vi bài toán
Hệ thống **PMS (Performance Management System)** được thiết kế và triển khai nhằm giải quyết triệt để các bất cập trong đánh giá nhân sự truyền thống:
- **Xóa bỏ đánh giá cảm tính:** Nhờ vào thang đo hành vi Rubric 5 mức độ rõ ràng, minh bạch.
- **Tự động hóa luồng quy trình:** Tự động phát hành phiếu đánh giá theo đúng mẫu vị trí chuyên môn của từng nhân sự, không cần tạo phiếu thủ công.
- **Kỷ luật thời gian nghiêm ngặt:** Tự động khóa chức năng nộp và duyệt bài khi hết hạn deadline, bảo đảm tiến độ chốt số liệu toàn doanh nghiệp.
- **Giám sát thời gian thực (Real-time Transparency):** Hội đồng Nhân sự (HR Council) nắm bắt chính xác tiến độ của từng phòng ban qua 3 trạng thái chuẩn: **Chưa làm $\to$ Đã tự chấm $\to$ Quản lý đã chấm**.

### 1.2. Tech Stack & Công nghệ nền tảng

| Thành phần | Công nghệ lựa chọn | Lý do kiến trúc & Ưu điểm |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js 16 (App Router) + React 19 | Tối ưu hóa hiệu năng render, Server Components kết hợp Client Components linh hoạt. |
| **Ngôn ngữ** | TypeScript 5 (Strict Mode) | Đảm bảo tính toàn vẹn kiểu dữ liệu (Type Safety) từ Database tới Giao diện người dùng. |
| **Cơ sở dữ liệu** | PostgreSQL (Neon Cloud Serverless) | Hệ quản trị CSDL quan hệ mạnh mẽ, hỗ trợ ACID transactions, tự động mở rộng theo tải. |
| **ORM** | Prisma ORM 6 | Schema khai báo tường minh, hỗ trợ migration an toàn, sinh type TypeScript tự động. |
| **Giao diện & UI** | Tailwind CSS v4 + Ant Design 6 | Hệ thống design system hiện đại, Light Glassmorphism, Responsive hoàn hảo trên mọi thiết bị. |
| **Hiệu ứng đồ họa** | GSAP 3 + Canvas Constellation + Motion | Đồ họa hạt ngọc 3D tương tác chuột, chuyển cảnh mượt mà, physics spring chuyên nghiệp. |
| **Bảo mật** | JWT HS256 (`jose`) + Bcryptjs | Xác thực token lưu trong `httpOnly` cookie, chống tấn công XSS & CSRF triệt để. |
| **Xử lý Excel** | SheetJS (`xlsx`) | Đọc/ghi file bảng tính thuần túy ở tầng nhị phân Buffer, tốc độ xử lý hàng trăm dòng tức thì. |

---

### 1.3. Mô hình quan hệ thực thể tổng thể (Global ERD)

```mermaid
erDiagram
    Role ||--o{ User : "xác thực"
    User ||--|| Employee : "liên kết 1-1"
    Department ||--o{ Employee : "thuộc phòng ban"
    Position ||--o{ Employee : "giữ chức danh"
    Employee ||--o{ Employee : "quản lý trực tiếp (managerId)"
    Department ||--o| Employee : "trưởng bộ phận (head)"

    Position ||--o{ AppraisalTemplate : "áp dụng mẫu phiếu"
    AppraisalTemplate ||--o{ TemplateItem : "bao gồm tiêu chí"
    Criterion ||--o{ TemplateItem : "đo lường bằng"

    AppraisalPeriod ||--o{ EvaluationForm : "thuộc kỳ đánh giá"
    AppraisalTemplate ||--o{ EvaluationForm : "cấu trúc theo mẫu"
    Employee ||--o{ EvaluationForm : "sở hữu phiếu"
    EvaluationForm ||--o{ EvaluationDetail : "chi tiết điểm số"
    Criterion ||--o{ EvaluationDetail : "chấm theo tiêu chí"

    GradingScale {
        int id PK
        string grade "A, B, C, D"
        float minScore
        float maxScore
        string description
    }
```

---

### 1.4. Ma trận phân quyền 3 cấp (Role-Based Access Control - RBAC)

Hệ thống thiết lập 3 vai trò độc lập với phạm vi dữ liệu rõ ràng:

| Quyền hạn / Nghiệp vụ | Nhân viên (`EMPLOYEE`) | Trưởng phòng (`MANAGER`) | Hội đồng Nhân sự (`HR`) |
| :--- | :---: | :---: | :---: |
| **Xem hồ sơ cá nhân & định tuyến duyệt** | ✅ | ✅ | ✅ |
| **Tra cứu Kho tiêu chí Rubric & Thang điểm** | ✅ | ✅ | ✅ |
| **Làm bản tự đánh giá cuối kỳ** | ✅ (Phiếu của mình) | ✅ (Phiếu của mình) | ❌ (Không cần tự chấm) |
| **Duyệt KPI & Chấm điểm cấp dưới (`managerId`)** | ❌ | ✅ (Cấp dưới trực thuộc) | ✅ (Toàn quyền quản trị) |
| **Đôn đốc nhân viên dưới quyền** | ❌ | ✅ (Cấp dưới trực thuộc) | ✅ (Toàn bộ 14 phòng ban) |
| **Quản trị Phòng ban, Chức danh, Nhân sự** | ❌ | ❌ | ✅ |
| **Nhập / Xuất dữ liệu Excel** | ❌ | ❌ | ✅ |
| **Thiết lập Tiêu chí Rubric & Mẫu phiếu** | ❌ | ❌ | ✅ |
| **Khởi tạo Kỳ đánh giá & Phát hành phiếu tự động** | ❌ | ❌ | ✅ |
| **Bảng Dashboard giám sát tiến độ 14 phòng ban** | ❌ | ❌ | ✅ |
| **Gia hạn deadline / Đóng mở khóa sổ kỳ** | ❌ | ❌ | ✅ |

---

## 2. PHÂN HỆ 1: QUẢN TRỊ CƠ CẤU TỔ CHỨC, NHÂN SỰ & PHÂN CẤP DUYỆT (US-01 & US-09)

### 2.1. Nghiệp vụ Quản trị Phòng ban & Chức danh
- **Phòng ban (`Department`):** Quản lý 14 phòng ban chuyên trách trong doanh nghiệp (ví dụ: `IT`, `HR`, `SALES`, `MKT`, `FIN`, `ACC`, `OPS`,...). Mỗi phòng ban có mã định danh duy nhất (`code`), tên phòng (`name`), và liên kết với một Trưởng bộ phận (`head`). Hệ thống tự động tính số lượng nhân sự trực thuộc phòng theo thời gian thực.
- **Chức danh công việc (`Position`):** Danh mục 5 chức vụ chuẩn toàn công ty gồm: `HEAD` (Trưởng phòng/Bộ phận), `DEPUTY` (Phó phòng), `SENIOR` (Chuyên viên chính/Cấp cao), `SPECIALIST` (Chuyên viên), `ASSOCIATE` (Nhân viên/Tập sự).

### 2.2. Hồ sơ Nhân sự & Định tuyến phân cấp phê duyệt (`managerId`)
- Quản trị hồ sơ hơn **134 nhân sự** thực tế với đầy đủ thông tin: Mã nhân viên (`code`), Họ tên (`fullName`), Email doanh nghiệp, Số điện thoại, Phòng ban (`departmentId`), Chức vụ (`positionId`).
- **Khóa ngoại tự tham chiếu `managerId` (Self-referencing Foreign Key):**
  - Mỗi nhân viên được liên kết trực tiếp tới một người quản lý trực tiếp (`managerId -> Employee.id`).
  - Khóa `managerId` đóng vai trò "linh hồn" trong định tuyến nghiệp vụ: xác định chính xác Trưởng phòng nào có thẩm quyền duyệt mục tiêu và chấm điểm đối chiếu cho nhân viên đó.
- **Đồng bộ tài khoản tự động (User Account Synchronization):**
  - Khi thêm mới nhân viên, hệ thống tự động sinh tài khoản đăng nhập `User` tương ứng với username chuẩn hóa (ví dụ: `emp_nv0001`, `mgr_it`, `hr_council`) và băm mật khẩu mặc định bằng thuật toán **Bcrypt (10 salt rounds)**.

```mermaid
flowchart TD
    HR["Hội đồng HR tạo Nhân sự mới"] --> API["POST /api/employees"]
    API --> TX{"Transaction ACID"}
    TX --> Step1["Tạo bản ghi Employee trong CSDL"]
    TX --> Step2["Tạo bản ghi User đăng nhập liên kết 1-1"]
    TX --> Step3["Băm mật khẩu: Bcrypt(password123, 10)"]
    Step3 --> Done["Hoàn tất: Nhân sự có tài khoản ngay lập tức"]
```

---

### 2.3. Cây Sơ đồ Tổ chức Động (Dynamic Org Chart)
Thuật toán đệ quy xây dựng cây phân cấp tổ chức hiển thị trực quan cấu trúc công ty:
1. Gom nhóm danh sách nhân sự theo từng Phòng ban (`departmentId`).
2. Tách riêng Trưởng bộ phận (`position.code === 'HEAD'`).
3. Truy vấn danh sách cấp dưới trực thuộc có `managerId === head.id`.
4. Bóc tách danh sách cảnh báo: Những nhân sự chưa được gán người quản lý trực tiếp (`managerId === null`), giúp HR kịp thời chuẩn hóa dữ liệu trước khi mở kỳ đánh giá.

---

### 2.4. Động cơ Nhập / Xuất dữ liệu Excel 3-Sheet tự động
- **Xuất Template mẫu chuẩn (`/api/employees/export-template`):**
  - **Sheet 1 (`Danh sách nhân sự mẫu`):** Bảng biểu có sẵn tiêu đề cột và các dòng dữ liệu mẫu chuẩn chỉn.
  - **Sheet 2 (`Danh mục Phòng ban`):** Xuất toàn bộ 14 mã phòng ban và tên phòng ban hiện có trong database để người dùng tra cứu, tránh gõ sai mã.
  - **Sheet 3 (`Danh mục Chức danh`):** Xuất danh mục 5 mã chức vụ chuẩn.
- **Đọc và Thẩm định dữ liệu (Excel Import Validation Engine):**
  - Nhận file nhị phân buffer, xử lý trực tiếp trên RAM bằng `xlsx`.
  - Kiểm tra tính hợp lệ từng dòng: Chặn trùng mã NV trong file, chặn trùng mã NV đã tồn tại trong CSDL, kiểm tra format email hợp lệ, kiểm tra mã phòng ban và mã chức vụ có tồn tại hay không.
  - Áp dụng kỹ thuật **Database Transaction**: Nếu có bất kỳ lỗi nào, toàn bộ quá trình rollback an toàn và xuất báo cáo chi tiết từng dòng bị lỗi cho người dùng.

---

### 2.5. Bảo mật & Xác thực phiên với JWT HttpOnly Cookie
- Cơ chế xác thực hoàn toàn không lưu trữ token tại `localStorage` hay `sessionStorage` để triệt tiêu nguy cơ tấn công **XSS (Cross-Site Scripting)**.
- Token được ký bằng thư viện `jose` với thuật toán **HMAC-SHA256 (HS256)**, chứa `userId`, `username`, `role`, `employeeId`.
- Gắn vào Response Header qua chỉ thị cookie:
  `Set-Cookie: token=...; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400; Secure`
- Cung cấp tính năng **Đổi mật khẩu cá nhân** và quyền của HR được **Cấp lại mật khẩu mặc định (Reset Password)** về `password123`.

---

### 2.6. Đặc tả danh mục API Endpoints Phân hệ 1

| Method | Endpoint | Quyền hạn | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | Public | Đăng nhập tài khoản, xác thực Bcrypt, cấp JWT Cookie |
| `POST` | `/api/auth/logout` | Public | Đăng xuất, hủy JWT Cookie |
| `GET` | `/api/auth/me` | Public | Kiểm tra thông tin phiên làm việc hiện tại |
| `POST` | `/api/auth/change-password` | Authenticated | Đổi mật khẩu cá nhân của người dùng |
| `POST` | `/api/auth/reset-password` | HR Only | Cấp lại mật khẩu mặc định cho nhân sự |
| `GET` | `/api/departments` | Authenticated | Lấy danh sách 14 phòng ban kèm số lượng nhân sự |
| `POST` | `/api/departments` | HR Only | Thêm mới phòng ban |
| `PUT` | `/api/departments/[id]` | HR Only | Cập nhật thông tin phòng ban & bổ nhiệm Trưởng phòng |
| `DELETE`| `/api/departments/[id]` | HR Only | Xóa phòng ban (chặn nếu còn nhân sự) |
| `GET` | `/api/positions` | Authenticated | Lấy danh mục chức danh công việc |
| `GET` | `/api/employees` | Authenticated | Lấy danh sách toàn bộ nhân sự kèm quan hệ phân cấp |
| `POST` | `/api/employees` | HR Only | Thêm mới nhân sự (tự động tạo tài khoản User) |
| `PUT` | `/api/employees/[id]` | HR Only | Cập nhật hồ sơ nhân sự, chức danh, gán `managerId` |
| `DELETE`| `/api/employees/[id]` | HR Only | Xóa hồ sơ nhân sự và thu hồi tài khoản |
| `GET` | `/api/employees/export-template` | HR Only | Tải file Excel mẫu 3-Sheet chuẩn hóa |
| `POST` | `/api/employees/import` | HR Only | Tải lên file Excel, validate nhiều tầng và nạp dữ liệu |
| `GET` | `/api/org-chart` | Authenticated | Lấy cây sơ đồ tổ chức định tuyến phân cấp duyệt |

---

## 3. PHÂN HỆ 2: KHO TIÊU CHÍ RUBRIC & MẪU PHIẾU ĐÁNH GIÁ CHUẨN HÓA (US-02)

### 3.1. Kho Tiêu chí Đánh giá Rubric 3 nhóm cốt lõi
Hệ thống thiết lập 9 tiêu chí đánh giá chuẩn hóa, phân loại thành 3 nhóm cốt lõi:
1. **Kết quả công việc (`KPI`):**
   - Hoàn thành khối lượng và tiến độ công việc được giao.
   - Chất lượng và độ chính xác của sản phẩm đầu ra.
   - Khả năng xử lý vấn đề phát sinh và cải tiến quy trình.
2. **Năng lực chuyên môn (`NĂNG LỰC`):**
   - Kiến thức chuyên môn và kỹ năng nghiệp vụ.
   - Kỹ năng giao tiếp, phối hợp và làm việc nhóm liên phòng ban.
   - Năng lực lập kế hoạch, quản lý thời gian và tổ chức công việc.
3. **Thái độ & Văn hóa kỷ luật (`THÁI ĐỘ`):**
   - Ý thức tuân thủ kỷ luật lao động và nội quy doanh nghiệp.
   - Tinh thần trách nhiệm, chủ động nhận việc và hỗ trợ đồng nghiệp.
   - Đóng góp vào văn hóa chung và các hoạt động phong trào tập thể.

---

### 3.2. Thư viện mô tả hành vi 5 mức độ (Behavior-Anchored Rubric)
Mỗi tiêu chí được cấu hình thang mô tả hành vi chi tiết lưu dưới dạng JSON trong trường `behaviorGuide`:
- ⭐ **Mức 1 (Chưa đạt / Kém):** Không hoàn thành công việc, thường xuyên chậm trễ, vi phạm quy định.
- ⭐⭐ **Mức 2 (Cần cải thiện):** Cần sự kèm cặp và nhắc nhở thường xuyên, kết quả chưa ổn định.
- ⭐⭐⭐ **Mức 3 (Đạt yêu cầu / Chuẩn):** Hoàn thành đầy đủ trách nhiệm công việc đúng tiến độ và chất lượng quy định.
- ⭐⭐⭐⭐ **Mức 4 (Tốt / Vượt mong đợi):** Chủ động xử lý tình huống khó, chất lượng vượt trội, có tinh thần chia sẻ.
- ⭐⭐⭐⭐⭐ **Mức 5 (Xuất sắc / Hình mẫu):** Đóng góp sáng kiến đột phá, dẫn dắt đồng nghiệp, tấm gương văn hóa tổ chức.

---

### 3.3. Thiết lập Mẫu phiếu Đánh giá theo Vị trí & Ràng buộc $\sum \text{weight} = 100\%$
Hệ thống thiết lập 4 Mẫu phiếu đánh giá chuẩn hóa tương ứng với các nhóm vị trí:
1. Mẫu phiếu dành cho Cấp Quản lý / Trưởng bộ phận (`HEAD`).
2. Mẫu phiếu dành cho Chuyên viên cấp cao (`SENIOR`).
3. Mẫu phiếu dành cho Chuyên viên chuyên trách (`SPECIALIST`).
4. Mẫu phiếu dành cho Nhân viên / Tập sự (`ASSOCIATE`).

#### Ràng buộc nghiệp vụ bất biến:
$$\sum_{i=1}^{m} \text{weight}_i = 100.0\%$$
- **Cơ chế kiểm soát 2 tầng:**
  - **Tầng Client (UI):** Hiển thị thanh tiến độ trọng số theo thời gian thực. Nếu $\text{totalWeight} \ne 100\%$, thanh tiến độ chuyển màu đỏ/vàng và nút "Lưu mẫu phiếu" bị vô hiệu hóa (`disabled`).
  - **Tầng Server (API):** Kiểm tra điều kiện `Math.abs(totalWeight - 100) <= 0.01`. Nếu sai lệch sẽ từ chối lưu và trả về mã lỗi HTTP 400.
- **Tiện ích "Cân đối đều trọng số" (Auto-Balance):** Tự động chia đều $100\%$ cho danh sách các tiêu chí được chọn chỉ với 1 cú click.

---

### 3.4. Chế độ Xem trước Mẫu phiếu (Template Preview)
Cung cấp màn hình Preview hiển thị mẫu phiếu đánh giá hoàn chỉnh như bản in văn bản hành chính thực tế:
- Tiêu đề Quốc hiệu & Tên công ty.
- Thông tin nhân viên, chức danh, kỳ đánh giá.
- Bảng tiêu chí có phân nhóm, tỷ lệ trọng số, hiển thị 5 sao Rubric, ô chấm điểm của Nhân viên và ô chấm điểm của Quản lý.
- Khung ký tên xác nhận 3 bên: **Nhân viên $\to$ Trưởng phòng $\to$ Hội đồng Nhân sự (HR)**.

---

### 3.5. Bảng Quy chuẩn Thang điểm & Xếp loại A / B / C / D
Hệ thống cài đặt bảng quy đổi xếp loại chuẩn doanh nghiệp:

| Xếp hạng | Tên danh hiệu | Khoảng điểm số | Ý nghĩa & Tiêu chuẩn đánh giá |
| :---: | :--- | :---: | :--- |
| **A** | **Xuất sắc (Excellent)** | $90.0 \to 100.0$ | Hoàn thành vượt bậc mục tiêu, có sáng kiến nổi bật đóng góp cho tổ chức. |
| **B** | **Tốt (Good)** | $75.0 \to 89.9$ | Đạt và vượt hầu hết các chỉ tiêu công việc với chất lượng cao. |
| **C** | **Hoàn thành (Satisfactory)** | $50.0 \to 74.9$ | Đáp ứng cơ bản các yêu cầu công việc được giao đúng hạn. |
| **D** | **Chưa đạt (Unsatisfactory)** | $0.0 \to 49.9$ | Không hoàn thành nhiệm vụ trọng tâm, cần kế hoạch đào tạo lại hoặc bố trí lại. |

---

### 3.6. Đặc tả danh mục API Endpoints Phân hệ 2

| Method | Endpoint | Quyền hạn | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/criteria` | Authenticated | Lấy danh mục 9 tiêu chí Rubric kèm hướng dẫn hành vi 5 cấp |
| `POST` | `/api/criteria` | HR Only | Tạo mới tiêu chí đánh giá và thiết lập mô tả 5 sao |
| `PUT` | `/api/criteria/[id]` | HR Only | Cập nhật thông tin tiêu chí và thang đo hành vi |
| `DELETE`| `/api/criteria/[id]` | HR Only | Xóa tiêu chí (chặn nếu đang được dùng trong Mẫu phiếu) |
| `GET` | `/api/templates` | Authenticated | Lấy danh sách Mẫu phiếu đánh giá theo từng chức danh |
| `POST` | `/api/templates` | HR Only | Tạo mẫu phiếu mới (kiểm tra nghiêm ngặt $\sum \text{weight} = 100\%$) |
| `GET` | `/api/templates/[id]` | Authenticated | Lấy chi tiết mẫu phiếu kèm danh sách tiêu chí con |
| `PUT` | `/api/templates/[id]` | HR Only | Chỉnh sửa mẫu phiếu và danh mục tiêu chí |
| `DELETE`| `/api/templates/[id]` | HR Only | Xóa mẫu phiếu (chặn nếu đã có phiếu đánh giá sử dụng) |
| `GET` | `/api/grading-scales` | Authenticated | Lấy bảng thang điểm xếp loại 4 bậc A, B, C, D |
| `PUT` | `/api/grading-scales/[id]`| HR Only | Chỉnh sửa khoảng điểm tối thiểu/tối đa và mô tả xếp loại |

---

## 4. PHÂN HỆ 3: KHỞI TẠO KỲ ĐÁNH GIÁ & GIÁM SÁT TIẾN ĐỘ TOÀN DIỆN (US-03)

### 4.1. Khởi tạo Kỳ đánh giá định kỳ & Ràng buộc logic mốc thời hạn
Phân hệ 3 là trung tâm điều phối chu kỳ đánh giá của toàn hệ thống PMS.
Hội đồng Nhân sự có thể thiết lập các kỳ đánh giá theo chu kỳ: **Tháng**, **Quý**, **6 Tháng (Bán niên)**, hoặc **Cả Năm**.

```mermaid
flowchart LR
    Start["1. Ngày mở kỳ<br/>(startDate)"] --> D1["2. Hạn NV tự nộp<br/>(selfReviewDeadline)"]
    D1 --> D2["3. Hạn QL duyệt<br/>(managerReviewDeadline)"]
    D2 --> End["4. Ngày kết thúc kỳ<br/>(endDate)"]
```

#### Ràng buộc nghiệp vụ toán học bắt buộc:
$$\text{startDate} < \text{selfReviewDeadline} < \text{managerReviewDeadline} \le \text{endDate}$$
- Nếu người dùng nhập sai logic thời gian (ví dụ: hạn nhân viên nộp sau hạn quản lý duyệt), hệ thống sẽ cảnh báo đỏ trực tiếp trên giao diện và API từ chối lưu.

---

### 4.2. Bộ công cụ mẫu thiết lập nhanh chu kỳ (Quick Presets Engine)
Nhằm giảm thiểu thao tác nhập liệu thủ công cho HR, hệ thống tích hợp sẵn 5 mẫu preset tính toán ngày tự động:
- **Tháng này:** Tự động lấy ngày 1 đầu tháng, hạn tự chấm ngày 20, hạn quản lý duyệt ngày 27, kết thúc vào ngày cuối tháng.
- **Tháng tới:** Tự động tính toán ngày của tháng kế tiếp (xử lý chuẩn xác cả chuyển giao năm mới từ tháng 12 sang tháng 1).
- **Quý này:** Tự động xác định Quý hiện tại (Quý 1, 2, 3, 4) và điền mốc ngày bắt đầu/kết thúc quý.
- **6 Tháng (Bán niên):** Tự động nhận diện Đợt 1 (01/01 $\to$ 30/06) hoặc Đợt 2 (01/07 $\to$ 31/12).
- **Tổng kết Năm:** Cấu hình chu kỳ cả năm từ 01/01 đến 31/12.

---

### 4.3. Động cơ Quét nhân sự & Phát hành phiếu đánh giá tự động hàng loạt
Khi HR bấm nút **🚀 "Phát hành phiếu đánh giá"**:
1. Hệ thống tự động quét toàn bộ danh sách nhân sự đang hoạt động tại 14 phòng ban.
2. Đối chiếu chức danh công việc (`positionId`) của từng nhân sự với bảng Mẫu phiếu đánh giá chuẩn (`AppraisalTemplate`).
3. Khởi tạo bản ghi `EvaluationForm` với trạng thái ban đầu là `NOT_STARTED` (Chưa làm).
4. Tự động sao chép các tiêu chí đánh giá từ mẫu phiếu sang các dòng `EvaluationDetail` tương ứng với tỷ lệ trọng số chuẩn (`weight`), để trống điểm số để sẵn sàng cho các vòng chấm.
5. Nếu kỳ đang ở trạng thái `DRAFT`, hệ thống tự động kích hoạt chuyển sang `OPEN`.

---

### 4.4. Cơ chế Khóa / Mở form tự động theo thời gian thực (Auto-Locking Engine)
Để bảo đảm tính kỷ luật và công bằng, hệ thống áp dụng cơ chế tự động khóa 2 cấp:

```mermaid
stateDiagram-v2
    [*] --> NOT_STARTED: Phát hành phiếu
    NOT_STARTED --> DRAFT: Nhân viên bắt đầu nhập
    DRAFT --> SELF_SUBMITTED: Nhân viên nộp bài
    
    state "Kiểm tra hạn tự nộp" as CheckSelf
    SELF_SUBMITTED --> CheckSelf
    CheckSelf --> LockSelf: Quá hạn selfReviewDeadline
    LockSelf: Khóa quyền sửa của Nhân viên

    SELF_SUBMITTED --> MANAGER_REVIEWED: Trưởng phòng chấm điểm
    state "Kiểm tra hạn QL duyệt" as CheckMgr
    MANAGER_REVIEWED --> CheckMgr
    CheckMgr --> LockMgr: Quá hạn managerReviewDeadline
    LockMgr: Khóa quyền sửa của Quản lý

    MANAGER_REVIEWED --> COMPLETED: Hội đồng HR duyệt & khóa sổ kỳ
    COMPLETED --> [*]
```

- **Quy tắc Khóa quyền tự chấm (`isSelfReviewLocked`):**
  - Kích hoạt khi: $\text{Thời gian hiện tại} > \text{selfReviewDeadline}$ HOẶC Kỳ chuyển sang `CLOSED` HOẶC Phiếu đã ở trạng thái `SELF_SUBMITTED` / `MANAGER_REVIEWED` / `COMPLETED`.
  - Hiệu lực: Nhân viên không thể sửa đổi điểm tự chấm hay ghi chú.
- **Quy tắc Khóa quyền Quản lý chấm (`isManagerReviewLocked`):**
  - Kích hoạt khi: $\text{Thời gian hiện tại} > \text{managerReviewDeadline}$ HOẶC Kỳ chuyển sang `CLOSED` HOẶC Phiếu đã `COMPLETED`.
  - Hiệu lực: Trưởng phòng không thể sửa đổi điểm đã chấm.
- **Quyền can thiệp của HR:**
  - Hội đồng HR có thẩm quyền **Gia hạn thời gian** (kéo dài deadline), **Đóng/Khóa sổ kỳ** (`CLOSED`), hoặc **Mở lại kỳ** bất kỳ lúc nào nếu có trường hợp đặc biệt.

---

### 4.5. Bảng Dashboard Giám sát Tiến độ Nộp phiếu 14 Phòng ban (3 Trạng thái chuẩn)
Cung cấp góc nhìn giám sát thời gian thực toàn diện cho Hội đồng Nhân sự:
- **4 Thẻ chỉ số tổng quan doanh nghiệp:**
  1. Tổng số phiếu phát hành (ví dụ: 134 phiếu).
  2. ⏳ **Chưa làm bài** (`NOT_STARTED`): Nhân viên chưa nộp bài.
  3. 📝 **Đã tự chấm** (`SELF_SUBMITTED`): Đã nộp tự đánh giá, đang chờ Trưởng phòng duyệt.
  4. ✅ **Quản lý đã chấm** (`MANAGER_REVIEWED`): Đã hoàn thành chấm điểm cả 2 cấp.
- **Đồng hồ đếm ngược Deadline:** Hiển thị trực quan số ngày còn lại để Nhân viên nộp và số ngày còn lại để Trưởng phòng duyệt kèm thẻ tag cảnh báo đỏ nếu đã quá hạn.
- **Bảng giám sát 14 Phòng ban:**
  - Tên phòng ban & Mã phòng ban.
  - Tên Trưởng bộ phận phụ trách.
  - Tổng số lượng nhân sự phòng.
  - **3 Cột trạng thái rõ ràng:** **Chưa làm $\to$ Đã tự chấm $\to$ Quản lý đã chấm**.
  - **Thanh tỷ lệ % nộp bài phân loại màu sắc:**
    - 🟢 **Xanh lá:** Tỷ lệ $\ge 80\%$ (Tiến độ tốt / Hoàn tất).
    - 🟡 **Vàng cam:** Tỷ lệ từ $50\% \to 79\%$ (Cần đôn đốc).
    - 🔴 **Đỏ:** Tỷ lệ $< 50\%$ (Chậm tiến độ khẩn).
- **Ngăn kéo chi tiết (Staff Drawer):** Bấm "Xem danh sách" để mở danh sách chi tiết toàn bộ nhân sự trong phòng ban đó, hiển thị điểm tự chấm, điểm quản lý, xếp loại và nút đôn đốc riêng cho từng người.

---

### 4.6. Cơ chế Gửi đôn đốc nộp bài thông minh (Remind Engine)
Hỗ trợ 3 cấp độ đôn đốc qua API `/api/periods/[id]/remind`:
1. **Đôn đốc toàn công ty:** Quét tất cả nhân sự đang ở trạng thái `NOT_STARTED` hoặc `DRAFT` trên toàn bộ 14 phòng ban và phát lệnh nhắc nhở hàng loạt.
2. **Đôn đốc theo phòng ban:** Gửi nhắc nhở riêng cho Trưởng phòng và các nhân viên chưa nộp của phòng ban đó.
3. **Đôn đốc từng cá nhân:** Trưởng phòng hoặc HR bấm nút đôn đốc trực tiếp trên dòng của nhân viên cụ thể.

---

### 4.7. Đặc tả danh mục API Endpoints Phân hệ 3

| Method | Endpoint | Quyền hạn | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/periods` | Authenticated | Lấy danh sách kỳ đánh giá, tự động tính phase và deadline |
| `POST` | `/api/periods` | HR Only | Khởi tạo kỳ mới, kiểm tra ràng buộc 4 mốc thời gian |
| `GET` | `/api/periods/[id]` | Authenticated | Lấy chi tiết một kỳ đánh giá |
| `PUT` | `/api/periods/[id]` | HR Only | Cập nhật kỳ, gia hạn deadline, thay đổi trạng thái đóng/mở |
| `DELETE`| `/api/periods/[id]` | HR Only | Xóa kỳ (chỉ cho phép khi chưa có dữ liệu chấm điểm) |
| `POST` | `/api/periods/[id]/publish-forms` | HR Only | Quét 134 nhân sự và phát hành phiếu đánh giá theo mẫu vị trí |
| `GET` | `/api/periods/[id]/progress` | Authenticated | Trả về số liệu Dashboard thời gian thực tổng và 14 phòng ban |
| `POST` | `/api/periods/[id]/remind` | HR / Manager | Phát lệnh đôn đốc nộp bài tới toàn công ty, phòng ban hoặc cá nhân |
| `GET` | `/api/evaluations/my-form` | Employee / Mgr | Lấy phiếu của tài khoản đang đăng nhập kèm trạng thái khóa tự động |

---

## 5. CẨM NANG HỎI - ĐÁP BẢO VỆ DỰ ÁN & ĐỒ ÁN (DEFENSE Q&A CHEAT SHEET)

#### Q1: Tại sao hệ thống lại phân tách quan hệ giữa `User` và `Employee` thành 2 bảng riêng biệt thay vì gộp chung?
> **Trả lời:**  
> "Đây là nguyên lý chuẩn **Separation of Concerns (Tách bạch trách nhiệm)** trong kiến trúc phần mềm:
> - Bảng `User` chỉ chịu trách nhiệm về **Xác thực & Bảo mật (Authentication & Security)**: username, password_hash, role, trạng thái hoạt động.
> - Bảng `Employee` chịu trách nhiệm về **Nghiệp vụ Nhân sự & Phân cấp (HR Business Logic)**: mã nhân viên, phòng ban, chức danh, người quản lý trực tiếp (`managerId`), số điện thoại.  
> Việc tách bạch giúp hệ thống dễ dàng mở rộng trong tương lai (ví dụ: đổi phương thức xác thực sang OAuth2/SSO/Google Login) mà hoàn toàn không ảnh hưởng tới dữ liệu hồ sơ nhân sự."

#### Q2: Khóa tự tham chiếu `managerId` hoạt động như thế nào trong bài toán phân cấp duyệt KPI?
> **Trả lời:**  
> "`managerId` là một khóa ngoại trỏ ngược lại chính khóa chính `id` của bảng `Employee` (`Employee.managerId -> Employee.id`).  
> Khi nhân viên nộp bài tự đánh giá, hệ thống căn cứ vào `managerId` để định tuyến phiếu trực tiếp về màn hình làm việc của Trưởng phòng tương ứng. Điều này đảm bảo mỗi Trưởng bộ phận chỉ nhìn thấy và chỉ có quyền chấm điểm cho các nhân sự thuộc thẩm quyền phê duyệt của mình, không xem chéo dữ liệu của phòng ban khác."

#### Q3: Tại sao lại bắt buộc tổng trọng số của Mẫu phiếu đánh giá phải bằng đúng 100%?
> **Trả lời:**  
> "Điểm tổng kết cuối kỳ của một nhân viên được tính bằng công thức trung bình có trọng số chuẩn:
> $$\text{Score}_{\text{final}} = \sum_{i=1}^{n} (\text{Score}_i \times \text{Weight}_i)$$
> Nếu tổng trọng số khác $100\%$ (ví dụ $80\%$ hoặc $120\%$), thang điểm cuối cùng sẽ bị co giãn sai lệch, dẫn tới việc quy đổi sang các thứ hạng A, B, C, D bị mất tính chính xác và không công bằng giữa các chức danh. Vì vậy, hệ thống bắt buộc kiểm tra $\sum \text{weight} = 100.0\%$ ở cả giao diện người dùng và tầng API máy chủ."

#### Q4: Cơ chế tự động khóa form theo thời gian (Auto-Locking) được xử lý ở tầng nào?
> **Trả lời:**  
> "Cơ chế khóa tự động được thiết kế **phòng thủ theo chiều sâu (Defense in Depth)** trên cả 2 tầng:
> 1. **Tầng Giao diện (Frontend):** Dựa vào mốc `selfReviewDeadline` và `managerReviewDeadline` so với thời gian hiện tại (`new Date()`) để tự động ẩn/khóa các nút bấm 'Lưu', 'Nộp bài', 'Chấm điểm' và hiển thị cảnh báo đỏ trực quan.
> 2. **Tầng Máy chủ (Backend API):** Khi nhận Request nộp bài hoặc chấm điểm, API độc lập so sánh lại mốc thời gian thực của máy chủ (`now > period.selfReviewDeadline`). Nếu đã quá hạn, API lập tức từ chối và trả về HTTP 403 Forbidden. Điều này đảm bảo người dùng không thể can thiệp hay vượt rào bằng công cụ bên ngoài như Postman/cURL."

#### Q5: Khi phát hành phiếu tự động cho 134 nhân sự, hệ thống xử lý bài toán hiệu năng và tính toàn vẹn dữ liệu như thế nào?
> **Trả lời:**  
> "Hệ thống tối ưu hóa qua các giải pháp kỹ thuật:
> - Tải trước (pre-fetch) toàn bộ Mẫu phiếu và Tiêu chí vào RAM và tạo bảng Index Map `templateByPos[positionId]`, tránh việc truy vấn CSDL trong vòng lặp (giải quyết triệt để vấn đề truy vấn N+1).
> - Sử dụng hàm `upsert` kết hợp kiểm tra bộ khóa duy nhất `@@unique([employeeId, periodId])` trong Prisma Schema, đảm bảo tính chất **Idempotency** (phát động nhiều lần cũng không bị sinh trùng phiếu).
> - Mỗi phiếu tự động tạo kèm các bản ghi `EvaluationDetail` theo đúng tiêu chí con của mẫu vị trí, đảm bảo tính toàn vẹn dữ liệu 100%."

---
*Tài liệu kỹ thuật được biên soạn chi tiết và chuẩn hóa cho Hệ thống Đánh giá Nhân sự PMS Enterprise.*
