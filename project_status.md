# PROJECT STATUS · WebApp_BDTT & Cổng quản lý Xưởng Điều khiển

> **Tài liệu sống (Living Document):** Tổng hợp toàn bộ lịch sử, mục tiêu, công nghệ, cấu trúc mã nguồn, lược đồ dữ liệu, hiện trạng và hướng dẫn nhập môn cho bất kỳ thành viên hoặc AI agent mới nào tiếp nhận dự án.  
> **Cập nhật lần cuối:** 18/12/2026 (kế hoạch làm việc tháng 12 theo 5 phụ lục)
> **Quy tắc bắt buộc:** Mọi agent trước khi bắt đầu việc phải đọc file này, và sau khi hoàn tất bất kỳ thay đổi nào (tính năng, sửa lỗi lớn, migration, đổi cấu trúc/UI) **bắt buộc cập nhật lại file này** trước khi tạo PR.

---

## 1. Thông tin định danh & Mục tiêu từ ban đầu

- **Đơn vị sử dụng:** Xưởng Điều khiển — Nhà máy Đạm Cà Mau (PVCFC), quy mô **55 CBCNV** thuộc **5 đơn vị** (`nvx`: Nhân viên Xưởng/Ban lãnh đạo, `tbch`: Đội TB Chấp hành, `tbhtdk`: Đội TB Hệ thống điều khiển, `tbdl`: Đội TB Đo lường, `tructa`: Tổ Trực ca điều khiển).
- **Chủ dự án / Admin kỹ thuật:** Lâm Phùng Phước Vinh (`001496`, tài khoản `vinhlpp`).
- **Kiến trúc tổng thể "Một repo — Hai lớp":**
  1. **Lớp 1 — Nền WebApp_BDTT (đang chạy Production):** Phục vụ **Bảo dưỡng tổng thể (BDTT)** đa kỳ chiến dịch (quản lý Work Order, nhập tiến độ công nhân, duyệt/nhập liệu nhóm trưởng, ghi nhận bất thường + ảnh, đồng bộ Google Sheets, xuất Excel) và **Công tác AM** (`/am`).
  2. **Lớp 2 — Cổng quản lý Xưởng Điều khiển (`/xuong/*`, đang xây chồng lên nền sẵn có):** Hợp nhất các công tác quản trị & tác nghiệp của Xưởng trên **cùng hạ tầng Auth, Supabase và Vercel**, theo triết lý cốt lõi:
     > *"Mỗi việc chỉ nhập một lần, tại người làm; mọi báo cáo là góc nhìn của cùng một dữ liệu."* (`docs/cong-quan-ly-xuong/docs/00-tong-quan.md`)
- **Ràng buộc bất biến:**
  - **Không làm hỏng BDTT/AM:** Không tự ý đổi hành vi, route, hay bảng của BDTT khi triển khai Cổng Xưởng.
  - **Tách quyền kỹ thuật và quyền nghiệp vụ:** Vai trò `admin` quản trị tài khoản/mật khẩu/vai trò/cấu hình; quyền duyệt nghiệp vụ thuộc về Quản đốc (`manager`), Phó Quản đốc (`deputy_manager`), Đội trưởng/Trưởng đơn vị (`unit_head`), Tổng hợp (`coordinator`).
  - **An toàn Production:** Tuyệt đối không chạy migration hoặc seed lên DB production khi chưa có backup đã kiểm chứng khôi phục và chưa có xác nhận của anh Vinh.

---

## 2. Công nghệ & Hạ tầng (Tech Stack)

Lấy đúng theo `package.json`:

| Thành phần | Công nghệ / Phiên bản | Vai trò |
|---|---|---|
| **Framework** | Next.js `16.2.7` (App Router · Turbopack) | SSR/CSR, API Route Handlers |
| **UI Library** | React `19.2.7` · TypeScript `6.0.3` | Strict typing (`tsc --noEmit`) |
| **Styling & Motion** | Tailwind CSS `4.3.0` (`@tailwindcss/postcss`) · Framer Motion (`motion` `15.0.2`) | Ngôn ngữ giao diện V10 Glassmorphism (Light & Dark) |
| **Biểu đồ & Icon** | ECharts `6.1.0` · Lucide React `1.18.0` · Sonner `2.0.8` | KPI Sparklines, biểu đồ cột/tròn, toast kính mờ |
| **Database & Storage** | Supabase (`@supabase/supabase-js` `2.107.0` — Postgres + Storage) | Lưu trữ dữ liệu & ảnh hiện trường (`BDTT_WebApp`) |
| **Google Sheets & Excel** | Google Sheets Service Account API · SheetJS (`xlsx` `0.18.5`) | Đọc/đồng bộ Google Sheets, xuất Excel báo cáo & phụ lục |
| **Hosting & Monitoring** | Vercel · `@vercel/speed-insights` `2.0.0` | Triển khai & theo dõi tốc độ |
| **Kiểm thử** | Vitest `4.1.8` · Playwright `1.65.2` · ESLint `9.39.4` | Unit/API tests (`npm test`), E2E, lint |

### Kiến trúc Auth, Bảo mật & Chế độ Test
- **Xác thực tùy biến (không dùng Supabase Auth):** Mật khẩu hash `scrypt` lưu trong `public.profiles`; phiên đăng nhập qua HTTP-only cookie `bdtt-auth-session` ký HMAC.
- **Truy cập DB:** Toàn bộ đọc/ghi Supabase đi qua Next.js server API dùng Service Role Key (`createSupabaseAdminClient`), không để lộ service key xuống browser.
- **Chống CSRF:** Các route ghi dùng `isAllowedRequestOrigin` kiểm tra origin hợp lệ.
- **Chế độ Test (`/xuong/test`, `XuongTestBar` & tài khoản `test` / `test`):** Chỉ bật trong dev (`NODE_ENV !== "production"`) hoặc khi đặt `NEXT_PUBLIC_XUONG_TEST_MODE=1` (Vercel preview cần đặt biến này). Tài khoản `test` / `test` chỉ hoạt động khi cờ đã bật; trên production không đặt cờ, `test` đi đường đăng nhập thường và bị từ chối (từ 15/12/2026). Hỗ trợ chọn đóng vai **toàn bộ 55 CBCNV** chia theo 5 đơn vị trên dropdown list, chặn `fetch` sang `/api/xuong/*`, `/api/modules`, `/api/notifications`, `/api/auth/logout` và lưu cục bộ **mà tuyệt đối không chạm DB Supabase**. **16/12/2026: anh Vinh cho bật cờ trên Production + Preview** (biến Vercel `NEXT_PUBLIC_XUONG_TEST_MODE=1`; tắt = xoá biến rồi redeploy). Từ 16/12 Chế độ Test có cả module FI (`lib/xuong/testFiStore.ts`): sáng kiến mẫu giả lập, vai FI theo vai đóng (Tổng hợp = `fi_admin`, Quản đốc = `fi_coordinator`, còn lại `staff`), ảnh/tài liệu tải lên chỉ giữ trong bộ nhớ trình duyệt; nút Tải Excel không chạy trong Chế độ Test.

---

## 3. Cấu trúc thư mục & Tuyến trang (Project Structure)

```text
BDTT_Webapp/
├── project_status.md                  # Tài liệu sống mô tả toàn dự án (đọc đầu tiên)
├── CLAUDE.md                          # Quy tắc repo cho mọi agent (track Git)
├── docs/cong-quan-ly-xuong/           # Bộ đặc tả v2 đầy đủ (00..13), mẫu phụ lục, dữ liệu test
│   ├── CLAUDE.md                      # Hướng dẫn kỹ thuật chi tiết cho Cổng Xưởng
│   ├── docs/00-tong-quan.md .. 13-quy-uoc-du-lieu.md
│   └── reference/                     # Mẫu Excel báo cáo tuần, tờ trình 12/2026
├── supabase/migrations/               # 43 file migration (BDTT + AM + Cổng Xưởng)
├── app/                               # App Router pages & 63 API route handlers
│   ├── page.tsx                       # Trang chủ gộp đăng nhập (style Facebook V10) / điều hướng vào Xưởng
│   ├── login/, change-password/, help/
│   ├── admin/                         # BDTT Admin: /admin, /admin/personnel, /admin/tasks, /admin/upload
│   ├── worker/, task-info/            # BDTT công nhân thực hiện & chi tiết đầu việc
│   ├── am/                            # Công tác AM
│   ├── xuong/                         # Cổng quản lý Xưởng Điều khiển (V10 Workspace)
│   │   ├── page.tsx                   # /xuong — Tổng quan Xưởng (KPI 2x2 trên mobile)
│   │   ├── cong-cu/page.tsx           # /xuong/cong-cu — App Launcher lưới khối icon toàn bộ module + Tài khoản
│   │   ├── cai-dat/page.tsx           # /xuong/cai-dat — Cài đặt giao diện (sáng/tối/theo máy, cỡ chữ, chuyển động, menu, trang mở đầu)
│   │   ├── bao-cao-tuan/page.tsx      # /xuong/bao-cao-tuan — Báo cáo đội · Tổng quan Xưởng · Báo cáo gửi GĐNM · Nguồn Sheet
│   │   ├── nghi-phep/page.tsx         # /xuong/nghi-phep — Kế hoạch làm việc: Bảng tháng · Duyệt · Phụ lục · Quỹ phép
│   │   ├── nhan-su/page.tsx           # /xuong/nhan-su — Danh sách 55 nhân sự & trạng thái tài khoản
│   │   ├── quan-tri/vai-tro/page.tsx  # /xuong/quan-tri/vai-tro — Phân quyền vai trò & khóa/reset MK
│   │   ├── quan-tri/nhat-ky/page.tsx  # /xuong/quan-tri/nhat-ky — Audit log (đối chiếu giá trị cũ/mới)
│   │   ├── bdtt/, am/                 # Lối nhúng/chuyển tiếp BDTT & AM trong khung Xưởng
│   │   └── test/page.tsx              # /xuong/test — Bảng bật/tắt & chọn vai kiểm thử cục bộ
│   └── api/                           # 63 route.ts (39 route BDTT/AM/Auth/Notif + 24 route /api/xuong/*)
│       └── xuong/
│           ├── me/                    # Hồ sơ nhân sự, quyền, phạm vi & vai trò hiện hành
│           ├── nhan-su/               # Danh sách nhân sự theo phạm vi quyền
│           ├── nghi-phep/             # bang, bang/hanh-dong, duyet, de-nghi-doi, dot-xuat, tra-cuu, quy-phep, ngay-le, danh-muc
│           ├── bao-cao-tuan/          # index, so-lieu, cong-viec, hanh-dong, xuong, dong-bo, nguon, tai-file
│           └── quan-tri/              # vai-tro, tai-khoan, nhat-ky
├── components/
│   ├── ui/                            # Hệ component chuẩn: Alert, Badge, Button, Dialog, Icon, Widget...
│   ├── v10/                           # Hệ thống giao diện V10 Glassmorphism (V10Visuals.tsx, v10.css)
│   ├── auth/, admin/, worker/, tasks/, task-info/, GlobalNotifications.tsx
│   └── xuong/
│       ├── XuongWorkspace.tsx         # Khung Xưởng: Sidebar sticky (Desktop) + Header thoáng & Floating Pill 3 mục (Mobile)
│       ├── XuongShell.tsx             # V10TopBar + PageHeader + nội dung chính
│       ├── XuongModuleIcon.tsx        # Bộ icon phân hệ SVG V10: Bộ A (Trắng sứ 3D sáng) & Bộ B (Kính xanh ngọc tối)
│       ├── XuongTestBar.tsx           # Thanh chuyển vai test dạng dropdown 55 CBCNV theo 5 đơn vị (Desktop & Mobile)
│       ├── leave/                     # LeavePlanTab, LeaveGrid, LeaveMobileCalendar, LeaveApprovalTab, LeaveLookupTab, LeaveAnnexTab, LeaveConfigTab
│       └── weekly/                    # WeeklyTeamTab, WeeklyXuongTab, WeeklySourcesTab, WeeklyNumbersCard, WeeklyTaskSection, WeeklyEditor, WeeklyHistoryLedger, DirectorReport, DirectorSheet, ReportCharts, PrintCharts, chartOptions, ProjectPhoto
├── hooks/                             # useAppData.ts, useAmData.ts, usePortalModules.ts, useXuongMe.ts, useUiPrefs.ts
├── lib/
│   ├── api/, supabase/, google/, excel/
│   ├── theme.ts, uiPrefs.ts            # Sáng/tối/theo máy; cài đặt giao diện lưu localStorage `xuong-ui-prefs`
│   └── xuong/
│       ├── actor.ts, permissions.ts, navigation.ts, approvals.ts, audit.ts, personnel.ts, types.ts
│       ├── testPersonas.ts, testStore.ts, testLeaveStore.ts, testAdminStore.ts, testWeeklySeed.json
│       ├── leave/                     # annex.ts, balancePaste.ts, calendar.ts, checks.ts, codes.ts, http.ts, server.ts, sums.ts, vnHolidays.ts, workflow.ts
│       └── weekly/                    # access.ts, bookServer.ts, compute.ts, export.ts, leaves.ts, parse.ts, photo.ts, prServer.ts, reportPng.ts, server.ts, tasks.ts, template.ts, view.ts, week.ts, xlsx.ts
└── tests/                             # 68 file unit/API test (Vitest)
```

---

## 4. Lược đồ dữ liệu (Data Schema — 43 migration trong repo, 63 bảng public trên production)

Toàn bộ schema nằm trong `supabase/migrations/` (43 file, chuẩn hóa quy ước trạng thái/vai trò tiếng Anh; ngoại lệ `cv_*`/`pr_*` xem 4.6).

> **Production (`BDTT_WebApp`) so với repo (rà 15/12/2026):** production đã có đủ bảng Xưởng `core_*`, `lv_*`, `wr_*`, `cv_*`, `pr_*`. 3 migration chạy trên production 14/12 trước đây không có file trong repo, nay đã thêm đúng version: `20261214082624_xuong_weekly_compat_columns`, `20261214082653_xuong_weekly_status_check_compat`, `20261214084312_fix_pr_reports_rls_english_roles`. Các file `20261209*`, `20261214000100..000300` trong repo mang version khác với lịch sử migration của production (production ghi theo giờ chạy). Production còn bảng cũ `wr_month_numbers` (đã thay bằng `wr_pm_monthly`).

### 4.1. Nền tảng chung & Cổng (4 bảng)
- `profiles`: Tài khoản đăng nhập, `password_hash` (`scrypt`), trạng thái hoạt động, cờ đổi mật khẩu, vai trò tổng.
- `app_modules`, `app_module_memberships`: Khai báo các công tác trong cổng chung (`bdtt`, `am`, `xuong`) và thành viên được truy cập.
- `app_notifications`: Thông báo dùng chung toàn app (đã lọc ẩn nhóm nhắc trễ BDTT `bdtt_reporter_reminder`, `bdtt_admin_missing_report_summary`, `bdtt_group_missing_report_summary` ở API hiển thị).

### 4.2. Module BDTT (23 bảng — giữ nguyên, không phá vỡ)
- **Chiến dịch & Tổ chức BDTT:** `bdtt_campaigns`, `bdtt_campaign_groups`, `bdtt_campaign_subgroups`, `bdtt_campaign_members`, `bdtt_campaign_member_scopes`, `bdtt_campaign_plan_points`, `bdtt_campaign_schedule_events`, `bdtt_campaign_events`, `bdtt_campaign_archive_revisions`, `bdtt_team_roles`, `bdtt_personnel_org_audit`.
- **Công việc & Tiến độ:** `import_batches`, `tasks`, `progress`, `daily_snapshots`, `bdtt_task_events`, `data_issue_reports`, `google_sheet_sync_runs`.
- **Bất thường hiện trường & Dùng thử:** `bdtt_abnormalities`, `bdtt_abnormality_photos`, `bdtt_abnormality_events`, `bdtt_trial_runs`, `bdtt_trial_task_backups`.

### 4.3. Module AM (5 bảng)
- `am_module_roles`, `am_tasks`, `am_task_assignees`, `am_task_photos`, `am_task_events`.

### 4.4. Core Cổng Xưởng (`core_*` — 8 bảng)
- `core_org_units`: 5 đơn vị thuộc Xưởng (`nvx`, `tbch`, `tbhtdk`, `tbdl`, `tructa`).
- `core_employees`: Hồ sơ chuẩn 55 CBCNV (liên kết tài khoản `profiles` qua migration `20261209000300`).
- `core_employee_assignments`: Lịch sử điều động / kíp / chế độ làm việc (`office` / `shift`, `crew` 1–4).
- `core_role_assignments`: Gán vai trò có hiệu lực & ủy quyền có thời hạn (`valid_from`, `valid_to`, `scope_unit_id`, `delegated_by`). Các vai trò chuẩn:
  - `manager` (Quản đốc), `deputy_manager` (Phó Quản đốc), `unit_head` (Trưởng đơn vị/Đội trưởng), `coordinator` (Người tổng hợp), `admin` (Admin kỹ thuật), `crew_head` (Tổ trưởng kíp trực ca, cột `scope_crew` 1–4; migration `20261217020000_xuong_crew_head`, **chưa áp production**).
  - **Ủy quyền (17/12/2026):** dòng `unit_head` có `delegated_by` + hạn = toàn quyền Đội/Tổ trưởng trong hạn. Trang `/xuong/uy-quyen`, API `/api/xuong/uy-quyen`, luật ở `lib/xuong/delegation.ts` (docs/02 mục 3a). Thao tác của người được ủy quyền ghi `core_audit_log.new_value.uyQuyen`.
- `core_settings`: Cấu hình động (vd: lịch mở bảng phép, nhóm BDĐK, đơn vị kích hoạt báo cáo tuần).
- `core_approvals`, `core_audit_log`, `core_files`, `core_notifications`: Lịch sử duyệt dùng chung, nhật ký kiểm toán không sửa/xóa, đính kèm, thông báo nội bộ Xưởng.

### 4.5. Module Kế hoạch nghỉ phép (`lv_*` — 9 bảng)
- `lv_codes`: 17 mã chấm công chuẩn (`NM`, `N`, `Đ`, `HT`, `CT`, `VP`, `P`, `NB`, `H`, `O`, `O/H`, ...) + hỗ trợ mã ghép trực thay.
- `lv_holidays`: Ngày nghỉ lễ chính thức VN (đã seed 2026–2028 từ Luật Lao động 2019: Dương lịch + Tết Âm lịch + Giỗ Tổ + nghỉ bù).
- `lv_shift_patterns`: Chu kỳ ca kíp trực ca 4 kíp (`TCDK`) để tự điền mặc định tháng.
- `lv_plans`, `lv_plan_rows`: Bảng tháng theo đơn vị (`status`: `draft` | `pending` | `approved` | `returned`) và dòng từng nhân sự (`cells[31]`, `note`, `confirmed_at`).
- `lv_balances`, `lv_balance_adjustments`: Tồn phép năm, giờ nghỉ bù và điều chỉnh quỹ phép.
- `lv_change_requests`, `lv_adhoc_logs`: Đề nghị đổi phép sau khi bảng đã duyệt & nhật ký nghỉ đột xuất.

### 4.6. Báo cáo tuần & Sổ công việc sống (`wr_*`, `cv_*`, `pr_*` — 6 bảng)
- `wr_reports`: Báo cáo tuần theo đội + tuần ISO (`wr_reports.bddk_groups`, `next_week_leaves`, trạng thái duyệt).
- `wr_pm_monthly`: Số liệu BDĐK kế hoạch / thực hiện tháng theo từng đội & tổ chuyên môn.
- `wr_gsheet_sources`: Cấu hình nguồn Google Sheet dự phòng cho đội.
- `cv_tasks`, `cv_task_updates`: Sổ công việc sống (8 loại việc Mục 3–9: SCĐX, tồn đọng BDĐK, mua sắm, dự án, cải tiến...), cập nhật tiến độ `%`, lịch sử hoàn thành năm.
- `pr_reports`: Báo cáo tuần cấp Xưởng tổng hợp từ các đội (`nhap` Đang tổng hợp → `cho_qd` Chờ Quản đốc → `da_gui` Đã duyệt chốt).
- Trên nhánh PNG, dùng JSON hiện có cho `info.cmCarry`, `cause`, `outcome`, `photo_link` và bản chốt `pr_reports.snapshot` gồm số liệu, ảnh, kế hoạch và thẻ đội. Không cần migration.
- **Ngoại lệ đặt tên (anh Vinh chốt 15/12/2026):** `cv_*`, `pr_*` giữ tên và giá trị đang chạy, không đổi sang `task_items`/`wr_workshop_reports`. Chi tiết ở `docs/cong-quan-ly-xuong/docs/13-quy-uoc-du-lieu.md` mục 4a; docs 05–08 đã ghi chú tên thật.

### 4.7. Sáng kiến cải tiến FI

Production đã tiếp nhận `fi_sk`, `fi_sk_images`, `fi_sk_code_sequences`, `fi_team_month_assessments`, `fi_monthly_allocations` và `fi_legacy_audit`. Ảnh minh chứng lưu trong bucket riêng tư `fi-images`. Xem kết quả đối chiếu ở mục FI của [tài liệu triển khai](docs/cong-quan-ly-xuong/docs/10-trien-khai-nghiem-thu.md).

Nhánh FI bổ sung trang `/xuong/fi`, API `/api/xuong/fi`, khóa kỳ, hàng đợi dọn ảnh và các hàm SQL ghi sáng kiến, cấp mã và phân bổ tháng. Ngày 16/12/2026 đã áp 3 migration phần B lên production và bật module FI để thử trên preview; giao diện chưa vào `main`.

Giao diện FI đã chuẩn hoá theo v10 (16/12): tab Sáng kiến của tôi · Duyệt sáng kiến (chỉ `fi_admin`, `fi_coordinator`) · Tất cả sáng kiến · FI Dashboard, tab và năm nằm trên URL (`?tab=`, `?nam=`); nút Đăng ký sáng kiến mở pop-up; danh sách có chip trạng thái kèm số, bảng v10 trên máy tính và thẻ trên điện thoại; Dashboard có 4 KPI và ma trận tô màu theo phân bổ; pop-up chi tiết 2 cột, ảnh dạng lưới. Tác giả sửa/hủy được khi sáng kiến còn ở Bản nháp, Chờ xét duyệt, Cần bổ sung (chưa qua thẩm định). Form đăng ký có ảnh (tối đa 10, tự thu nhỏ cạnh dài 1600 px) và nút Lưu và gửi xét duyệt. Nhật ký và lịch sử hiện tiếng Việt. Đính kèm tài liệu PDF/Word/Excel/PowerPoint ≤ 10 MB (lưu chung bucket `fi-images`, `stage='document'`); migration `20261216021539_fi_documents` đã áp production 16/12. Form đăng ký theo trang cũ: gọi là SK-CTKT, tác giả gõ tìm (khác người tạo = đăng ký hộ), hiện đội/tổ tác giả (nvx hiển thị "Xưởng"), tiến độ Đang thực hiện/Đã hoàn thành kèm ngày (lưu vào `completion_plan` dạng "Dự kiến/Đã hoàn thành dd/mm/yyyy"), danh sách hiện ngày dự kiến/hoàn thành. Pop-up chi tiết: chọn ảnh/tài liệu là tải lên ngay (ô "Thêm ảnh" nằm cuối lưới ảnh, ô "Thêm tài liệu"), không còn nút Tải lên riêng.

---

## 5. Tình trạng hiện tại (cập nhật 17/12/2026)

| Phân hệ / Giai đoạn | Trạng thái | Chi tiết thực tế đã triển khai | Phần chưa làm / Tiếp theo |
|---|---|---|---|
| **BDTT & AM** | Đang chạy Production | Đa kỳ chiến dịch, báo cáo công nhân/nhóm trưởng, bất thường, Google Sheets sync, xuất Excel | Giữ ổn định, không thay đổi hành vi |
| **GĐ 0: Nền tảng & Phân quyền** | Hoàn thiện lõi + UI Quản trị | 55 CBCNV, 5 đơn vị, `core_role_assignments`, tách `admin` kỹ thuật khỏi quyền duyệt; đã có 2 trang `/xuong/quan-tri/vai-tro` & `/xuong/quan-tri/nhat-ky`; khóa reset MK chỉ cho `admin` | Checklist backup & nghiệm thu go-live Production chính thức cho phần Xưởng |
| **GĐ 1: Nghỉ phép** | Xong đầy đủ code, sẵn sàng thí điểm | Bảng tháng giống Excel (17 mã, mã ghép, kiểm tra lỗi, lịch sử), duyệt 2 cấp (`NVX` 4 bước, Đội 5 bước), phụ lục A4 PDF chuẩn tờ trình, tra cứu khi duyệt, tự điền lễ VN 2026–2028, chế độ **Lịch của tôi** 7 cột trên Mobile | Thí điểm chạy thật tháng tiếp theo cùng các đội |
| **GĐ 1T & GĐ 2: Báo cáo tuần + Sổ sống** | Đã merge lõi lên `main` | Sổ công việc sống `cv_tasks`, bảng BDĐK theo Tổ chuyên môn, đồng bộ 3 tab Tổng quan/Nhập tuần/Chi tiết, tự kéo người nghỉ phép tuần tới từ `lv_*`, lịch sử năm + xuất Excel | Tự động nhắc hạn T5 17:00 (cron/email/PNG), mở biểu mẫu riêng Tổ Trực ca (`tructa`), chuẩn hóa quyền Tổ trưởng qua `core_role_assignments` |
| **GĐ 3: Báo cáo Xưởng tự gộp** | Hoàn thiện trên nhánh từ PR #26 | Tổng hợp, duyệt chốt, biểu đồ cột, đường tỷ lệ và biểu đồ tròn bằng ECharts, chi tiết chưa đạt, ảnh dự án, kế hoạch tuần tới, xem trước và xuất một PNG rộng 2.560 px | Đối chiếu lũy kế với dữ liệu lịch sử khi thí điểm |
| **Sáng kiến FI** | Đã chuyển dữ liệu production, phần B trên nhánh FI | 192 sáng kiến, 95 ảnh, 55 quyền. Giao diện có đăng ký, xét duyệt, lịch sử, theo dõi tiến độ và ma trận KHMT | 3 migration phần B đã lên production, module đã bật (16/12). Lịch tự hoàn thành đã khai báo trong `vercel.json`, cần đặt `CRON_SECRET` trên Vercel. Còn: nghiệm thu, merge PR #18 |
| **Cài đặt giao diện** | Đợt 1 trên PR #20 | `/xuong/cai-dat`: Sáng · Tối · Theo máy (áp cả BDTT như nút cũ); Cỡ chữ Vừa/Lớn/Rất lớn (112,5%/125%), Giảm chuyển động, Thu gọn menu bên (máy tính), Trang mở đầu — chỉ áp trang `/xuong/*`, BDTT giữ nguyên. Lưu trên từng máy (localStorage), đọc trước khi vẽ trang | Đợt 2: Tăng tương phản, Mật độ hiển thị; lưu theo tài khoản (bảng `core_user_settings`) khi anh Vinh cần |
| **GĐ 4: KHMT** | Chưa làm | Đã khóa mục trên điều hướng | Thiết kế bảng & giao diện mục tiêu năm |
| **GĐ 5: Module khác & nối BDTT** | Chưa làm | Đã gom BDTT & AM vào nhóm `Nhiệm vụ Xưởng` trên điều hướng | Nối dữ liệu xuyên suốt BDĐK/phiếu bất thường/dự án |
| **Giao diện V10 & Mobile UX** | Đã lên `main` (PR #10–#16) | Glassmorphism Light/Dark, gộp Login kiểu Facebook (+ tài khoản `test`/`test`), logo PVCFC tách nền, `V10WorkflowStepper` timeline, thông báo gọn kiểu Facebook; Mobile Floating Pill 3 mục (`Tổng quan`, `Việc của tôi` làm mờ, `Công cụ` -> lưới icon 4 cột `/xuong/cong-cu`), **Bộ icon phân hệ V10** (`XuongModuleIcon.tsx`: Bộ A Trắng sứ 3D sáng & Bộ B Kính xanh ngọc tối), Mobile App Icon bo tròn 3D + bóng đổ (`sw.js` v5), ẩn nút `Mở Báo cáo tuần` trên mobile, dropdown 55 CBCNV ở Chế độ Test | Mở khóa `Việc của tôi`, `BDTT`, `AM` khi sẵn sàng |

---

## 6. Lịch sử các cột mốc & PR gần đây

| Thời điểm | Commit / PR | Nội dung chính |
|---|---|---|
| 14/12/2026 | PR `#7`, `#8`, `#9` | Tinh gọn Cổng Xưởng (mở 3 chức năng), cố định thanh điều hướng giữa các công tác, mẫu báo cáo tuần bản 2 & hạn gửi đội T5 17:00 |
| 14–15/12/2026 | `15ff949` | Đưa GĐ2 Sổ công việc sống (`cv_tasks`, `pr_reports`), kiểm CSRF cho API Xưởng và khóa Test Mode lên `main` |
| 15/12/2026 | PR `#10`, `#11` | Tái thiết kế toàn diện giao diện **V10 Glassmorphism** (Light/Dark, SVG sparklines, animation mượt, khoảng cách block thoáng) |
| 15/12/2026 | PR `#12` (`795c371`) | Gộp trang chủ/đăng nhập kiểu Facebook + logo tách nền; đồng bộ Nghỉ phép V10; `V10WorkflowStepper` động; thông báo kiểu Facebook & tắt nhắc trễ BDTT; chuẩn hóa phân quyền `admin` + 2 trang `/xuong/quan-tri/*`; sửa tự xóa `?donVi` cũ khi đổi vai |
| 15/12/2026 | PR `#13` (`064d4de`) | Tối ưu Mobile UX (P0+P1+P2): Mobile Card List `Vai trò`/`Nhật ký`, `V10WorkflowStepper` gọn 1 dòng, **`Lịch của tôi` 7 cột T2–CN** + **Sticky Bottom Code Picker** (Portal), và tạo `project_status.md` |
| 15/12/2026 | PR `#14` (`5a9a16a`) | Thiết kế lại Mobile 3 tab Floating Pill (`Tổng quan`, `Việc của tôi` làm mờ, `Công cụ`), trang App Launcher `/xuong/cong-cu` dạng lưới khối icon, Header mobile 1 dòng thoáng kiểu *Revixo*, KPI 2×2 trên `/xuong`, làm mờ chưa cho bấm `Việc của tôi`, `BDTT`, `AM` trên cả Mobile & Desktop sidebar |
| 15/12/2026 | PR `#15`, `#16` (`e5950d6`) | Bộ icon phân hệ 2 theme (`XuongModuleIcon.tsx`: Bộ A Trắng sứ 3D cho theme sáng, Bộ B Kính xanh ngọc phát sáng cho theme tối), làm lại Mobile App Icon bo tròn 3D + bóng đổ (`app-icon-192/512.png`, `app-icon-maskable-512.png`, `apple-touch-icon.png`, `sw.js` v5), thu gọn `/xuong/cong-cu` thành 4 icon 1 hàng, thẻ tài khoản 3 dòng (`nvx` ghi `Xưởng Điều khiển`), ẩn nút `Mở Báo cáo tuần` trên mobile, hỗ trợ đăng nhập tài khoản `test`/`test` mặc định Chế độ Test lưu `localStorage`, và đổi bộ chọn vai trò test sang dropdown 55 CBCNV chia 5 đơn vị |
| 15/12/2026 | `xuong/chung-dong-bo-prod-tai-lieu` | Đưa 3 migration chỉ có trên production vào repo (đúng version), chốt giữ tên `cv_*`/`pr_*` (sửa docs 05–08, 13 mục 4a), khóa tài khoản `test`/`test` chỉ chạy khi bật `NEXT_PUBLIC_XUONG_TEST_MODE=1` |
| 16/12/2026 | `claude/project-thread-nsliia` | Chế độ Test giả lập module FI (dữ liệu mẫu cục bộ); bật `NEXT_PUBLIC_XUONG_TEST_MODE=1` trên Vercel Production + Preview theo yêu cầu anh Vinh |
| 16/12/2026 | `claude/project-thread-nsliia` | Gỡ pop-up "Hướng dẫn nhanh · Bắt đầu làm việc với BDTT" (`components/FirstRunOnboarding.tsx`) theo yêu cầu anh Vinh; trang `/help` giữ nguyên |
| 16/12/2026 | `claude/project-thread-nsliia` | Báo cáo tuần: số mục (1–10) trong khung `Box` thành nhãn tô màu, tên mục 16px đậm; áp cho trang xem, tab Nhập tuần và Tổng quan Xưởng |
| 16/12/2026 | `claude/project-thread-nsliia` | Chuẩn hoá giao diện FI theo v10 (tab mới, pop-up đăng ký, bộ lọc chip, KPI, ma trận màu, chi tiết 2 cột) |
| 16/12/2026 | `xuong/fi-migration` | Hoàn tất đối chiếu FI trên production, bổ sung module Next.js trên nhánh cục bộ |
| 16/12/2026 | `claude/project-thread-nsliia` (PR #20) | Cài đặt giao diện đợt 1 (`/xuong/cai-dat`, `lib/uiPrefs.ts`); đổi cỡ chữ px → rem trong trang Xưởng (giữ nguyên ở mức Vừa) |
| 16/12/2026 | `claude/project-thread-nsliia` (PR #20) | Sửa lỗi tài khoản `test` mở tab Quỹ phép báo hết phiên (giả lập `/api/xuong/nghi-phep/danh-muc`); bỏ tab Tra cứu khi duyệt (API giữ); đổi tên: "Danh mục & quỹ phép" → Quỹ phép, "Kế hoạch nghỉ phép" → **Kế hoạch làm việc**, nhãn ngắn "Báo cáo" → Báo cáo tuần; menu Vai trò & Nhật ký chỉ hiện cho Quản trị viên (vai trò `admin`) |
| 16/12/2026 | `claude/project-thread-nsliia` (PR #20) | Kế hoạch làm việc: chức danh Đội trưởng / Tổ trưởng TC (`unitHeadTitle`); QĐ không cần xác nhận đã điền; QĐ duyệt kèm nhận xét / trả lại kèm lý do, gửi thông báo chuông cho Đội/Tổ trưởng (`lib/xuong/leave/notify.ts`, `/api/notifications` hiện thêm module `xuong`) |
| 16/12/2026 | `claude/bao-cao-tuan-chon-doi-*` | Sửa lỗi không chuyển được đội/tab ở Báo cáo tuần khi trang mở sẵn với `?donVi=` (bản build: `router.replace` kẹt) → đổi tham số URL bằng `window.history.replaceState` (cả trang Kế hoạch làm việc). Tài khoản test: tuần hiện tại cả 3 đội ở bước "Cập nhật sổ việc" (khóa dữ liệu `xuong_test_db_v4`, tự nạp lại mẫu) |
| 16/12/2026 | `claude/bao-cao-tuan-chon-doi-*` (PR #21) | Báo cáo tuần đội bỏ bước QĐ duyệt / trả lại (anh Vinh chốt): Gửi → chuông QĐ, PQĐ; QĐ mở xem lần đầu → ghi "đã xem" (core_approvals approve, không đổi status) + chuông Đội trưởng; Đội trưởng bấm **Cập nhật** → về `draft`, bản đã gửi lưu nhật ký, **Gửi lại** → chuông "đã cập nhật". Kế hoạch làm việc: Đội trưởng duyệt cấp 1 → chuông QĐ. Helper `lib/xuong/notify.ts`; Chế độ Test có chuông giả lập (`lib/xuong/testNotifyStore.ts`). Không đổi bảng |
| 17/12/2026 | `claude/project-thread-n0dl7b` | Kế hoạch làm việc, bảng tháng: chép dòng người khác (chỉ đọc) sang dòng mình. Bấm tên = chọn cả dòng (kéo/Shift+bấm chọn nhiều dòng, Shift+Space), Ctrl+C chép được mọi dòng, Ctrl+V dán vào dòng có quyền (vẫn kiểm quyền ở client + server như cũ, dòng người khác "Bỏ qua N ô"); chép 1 dòng rồi chọn nhiều dòng → dán lặp như Excel; giữ bản chép trong bảng khi trình duyệt không đưa clipboard. Helper `lib/xuong/leave/clipboard.ts`. Sửa e2e điện thoại (mở "Bảng đơn vị" trước khi tìm bảng). Không đổi bảng |
| 17/12/2026 | `claude/project-thread-k4tvmw` | Quyền xem báo cáo tuần (anh Vinh chốt, docs/02 mục 4): mọi CBCNV thấy tab **Tổng quan Xưởng** chỉ đọc, chỉ tuần QĐ đã *Duyệt & chốt* (`pr_reports.status = da_gui`, số liệu từ `snapshot.view`); CBCNV xem báo cáo đội mình chỉ các tuần Đội trưởng đã gửi (`pending`/`approved`). Helper `canReadApprovedXuongWeekly`, `weeklySentOnly`; Chế độ Test cùng luật. Không đổi bảng, không migration |
| 17/12/2026 | `claude/project-thread-lgc1jv` | **Ủy quyền Đội trưởng / Tổ trưởng TC** (anh Vinh chốt, docs/02 mục 3a): Đội/Tổ trưởng chính thức, QĐ, admin ủy quyền 1 thành viên cùng đơn vị, ≤ 30 ngày, 1 người/đơn vị cùng lúc; người ủy quyền vẫn giữ quyền; thu hồi → hết quyền từ hôm sau. Dùng dòng `unit_head` có `delegated_by` (không thêm bảng). Trang `/xuong/uy-quyen` (menu Nhân sự), dải báo "Bạn đang được ủy quyền …", chuông cho người được ủy quyền + QĐ. Nhật ký ghi `uyQuyen` và hiện "Tên (thay …)" ở nhật ký kế hoạch tháng, báo cáo tuần, trang Nhật ký. Bổ sung `core_audit_log` cho tạo/sửa việc trong sổ việc (`cv_tasks`, trước đây chỉ có `cv_task_updates`). **Tổ trưởng kíp** (`crew_head`): sửa dòng kế hoạch tháng thành viên kíp mình khi bảng đang nhập/bị trả lại; Lợi giữ `unit_head` tructa (sửa cả tổ, duyệt cấp 1). Migration `20261217020000_xuong_crew_head` (thêm vai trò + cột `scope_crew`, phân kíp thật, gán 4 Tổ trưởng kíp; chạy lại được) — **chưa áp production**. Code đọc được DB chưa có cột `scope_crew`. Chế độ Test có ủy quyền (`lib/xuong/testDelegationStore.ts`) và phân kíp thật |
| 17/12/2026 | `xuong/gd1-ngay-le` | Sửa lỗi Chế độ Test: bảng Kế hoạch làm việc điền sẵn không có ngày lễ (01/01/2027 vẫn NM, cột không tô màu lễ) vì dữ liệu mẫu cục bộ truyền tập ngày lễ rỗng. Nay tính ngày lễ bằng code (`officialVnHolidaysForYear`) như bảng thật; đổi khóa `xuong_test_leave_v2` để bỏ bảng mẫu cũ trong trình duyệt. Cập nhật ngày lễ 2027 theo lịch chính thức (TB 11483/TB-BNV: Tết 04–10/02; Luật sửa đổi BLLĐ 21/11/2026: thêm 27/7 và 24/11 từ 2027) trong `lib/xuong/leave/vnHolidays.ts`; docs/11 #11 chuyển Chốt. Không đổi bảng, không migration |
| 17/12/2026 | `xuong/gd1-ngay-le` (PR #25) | **Quỹ phép 2026 thật 55 CBCNV** (bảng anh Vinh gửi): `lib/xuong/leave/balances2026.ts` + file SQL `docs/cong-quan-ly-xuong/supabase/seed/03_quy_phep_2026.sql` (upsert `lv_balances`, năm 2026, mốc 12/2026, số dư = còn lại hết T11; ghi `core_audit_log`) — **đã nạp production 17/12/2026 09:52** (bảng trước đó trống; khôi phục = xóa 55 dòng năm 2026). Chế độ Test dùng số thật (khóa `xuong_test_leave_v3`). Anh Vinh chốt: số liệu gửi cuối T11 đã trừ KH T12 (TBĐL: số dư hết T11 = Còn lại + nghỉ T12); giờ off ca của Tổ trực ca không phải phép, chưa đưa vào (chỉ nạp giờ NBNB); quỹ 2027 anh cập nhật sau; Nguyễn Văn Vũ = 000172 |
| 17/12/2026 | `claude/project-thread-tok9hl` | Báo cáo tuần đội theo góp ý Đội/Tổ trưởng (docs/06 mục 3): **Tổng quan** xếp đúng mục 1 → 10, chia 4 nhóm có dải tô xanh đậm (Ⅰ BDĐK 1–3 · Ⅱ Sửa chữa & phát sinh 4–5b · Ⅲ KHMT, dự án, chuyên ngành 6–8 · Ⅳ Tuần tới & nhận xét 9–10), mục lục 1–10 dính đầu trang, mục 4 gộp biểu đồ + danh sách. Thanh tiêu đề thẻ (`Box`) nền nhạt + vạch trái, số mục ô đặc, thẻ cảnh báo đổi dải đỏ/vàng kèm nhãn chữ (áp cả Tổng quan Xưởng). **Nhập tuần** đi từng mục 1 → 10 với nút Trước/Sau: cột trái (≥ 1536 px), thanh mục ngang (1024–1535 px), ô chọn + thanh 10 vạch (điện thoại); mục 2 Lũy kế năm thành mục riêng, số liệu SCĐX nằm trong mục 4. Chỉ sửa giao diện `components/xuong/weekly/*`, không đổi bảng/API/quyền |
| 17/12/2026 | `xuong/bao-cao-gdnm-png` từ PR #26 (`6e10287`) | Bổ sung [Báo cáo gửi GĐNM](docs/cong-quan-ly-xuong/docs/07-bao-cao-xuong.md), xuất ảnh theo chiều dài nội dung và giữ bản đã duyệt cho mọi vai. Báo cáo đội mới ghi rõ `draft` khi nhập web hoặc đồng bộ. Chưa triển khai production. |
| 17/12/2026 | PR #26 · ECharts | Báo cáo đội và Xưởng dùng thư viện ECharts 6.1.0 có sẵn. Tổng quan ghép biểu đồ tuần và năm, tự thu gọn kỳ trống ở hai đầu, hỗ trợ sáng/tối và đổi sang bảng. Bản gửi GĐNM nhúng đồ thị SVG vào PNG. Không đổi API hay bảng dữ liệu. |
| 18/12/2026 | `xuong/ke-hoach-thang-12-2026` | Nạp kế hoạch tháng 12/2026 vào 5 bảng nháp và bổ sung dữ liệu cho Chế độ Test. Có 56 dòng, 55 người, gồm 1 dòng tăng cường với 5 ca ngày. Dùng ô ngày làm nguồn khi cột tổng trên ảnh lệch. Dữ liệu thật giữ hai ô đã xác nhận của 000101 trong khi chờ đối chiếu. |

---

## 7. Các điểm mở & Việc cần làm tiếp theo

Tham chiếu chi tiết thêm ở [11-cac-diem-can-chot.md](docs/cong-quan-ly-xuong/docs/11-cac-diem-can-chot.md):
1. **Kiểm thử thực tế Mobile:** Test thực tế trên điện thoại iOS/Android của CBCNV; kích hoạt lại `Việc của tôi`, `BDTT`, `AM` khi hoàn thiện tích hợp.
2. **Các điểm nghiệp vụ cần chốt (#1, #14, #16, #17):** Chốt người tổng hợp chính, danh sách email CC khi gửi báo cáo, biểu mẫu báo cáo tuần cho **Tổ Trực ca (`tructa`)**, và luồng đồng bộ Work Order.
3. **Nợ kỹ thuật nhỏ cần dọn dần:**
   - Chuyển kiểm tra quyền `Tổ trưởng` từ so khớp chuỗi `title === "Tổ trưởng"` sang bản ghi trong `core_role_assignments` (Tổ trực ca đã có `crew_head` từ 17/12).
   - Migration `20261217020000_xuong_crew_head` chờ anh Vinh đồng ý + backup đã thử khôi phục rồi mới áp production. Trước khi áp: bảng tháng Tổ trực ca đã tạo theo kíp giả định giữ nguyên ô đã điền; chỉ dòng mới/điền sẵn tháng sau theo kíp thật.
   - `cv_*`/`pr_*` giữ tên đang chạy (đã chốt, `13-…` mục 4a). Dọn bảng cũ `wr_month_numbers` và cột tương thích của `wr_reports` khi anh Vinh đồng ý (cần backup).
   - Nhánh PNG đã gửi rõ trạng thái `draft` khi tạo báo cáo đội. Khi thí điểm cần rà các dòng cũ có thể mang mặc định `nhap` trong `wr_reports` do migration `20261214082653`.
   - Quỹ phép 2026 đã nạp production (17/12). Chưa có quỹ năm 2027 (bảng 01/2027 hiện "—"): chờ số phép 2027 và cách chuyển phép 2026 còn lại.
   - Tên 55 CBCNV của Chế độ Test (`lib/xuong/testPersonas.ts`) vẫn nằm trong bundle JS phía trình duyệt dù đã khóa đăng nhập `test`.
   - Bổ sung cron/email tự động nhắc hạn báo cáo tuần.
4. **Lộ trình tiếp theo:** Thí điểm Nghỉ phép & Báo cáo tuần GĐ2 trên Production → Triển khai GĐ4 (KHMT) → GĐ5 (nối BDTT & bất thường).

---

## 8. Hướng dẫn nhập môn nhanh cho Agent mới (Onboarding & Lưu ý kỹ thuật)

1. **Đọc trước khi code:** Đọc [project_status.md](project_status.md) → [CLAUDE.md](CLAUDE.md) → [docs/cong-quan-ly-xuong/CLAUDE.md](docs/cong-quan-ly-xuong/CLAUDE.md) → [12-khao-sat-webapp-bdtt.md](docs/cong-quan-ly-xuong/docs/12-khao-sat-webapp-bdtt.md).
2. **Quy trình Git bắt buộc (Feature Branch → PR → Merge):**
   - Luôn `fetch origin main` rồi tách nhánh mới (`feature/<ten>` hoặc `xuong/<giai-doan>-<ten>`). **Không sửa/commit/push thẳng lên `main`.**
   - Không stage các file bí mật/local chưa track nếu có trong workspace: `.env.local`, `.env.development.local.bak`, `bdtt-sheet-api-*.json`, `AGENTS.md`, `GEMINI.md`, `.agents/`, `app/mockup-glass/`, `cong-quan-ly-xuong_v2*`, `*.bundle`, `mockup_glass.html`.
   - Nếu `next dev` / `next build` làm thay đổi `next-env.d.ts`, chạy `git checkout -- next-env.d.ts` trước khi commit.
3. **Bộ lệnh kiểm định chuẩn (phải pass 100% trước khi push PR):**
   - `npm run typecheck` (kỳ vọng 0 lỗi)
   - `npm run lint` (kỳ vọng 0 lỗi / 0 cảnh báo)
   - `npm test` / `npx vitest run` (hiện **68 file / 519 tests pass**)
   - `npm run build` (hiện **51/51 trang được tạo khi build**; trên Windows phải dừng `npm run dev` trước khi chạy `npm run build` để tránh khóa `.next`; cần mạng để Next.js tải Google Font `Plus Jakarta Sans`)
4. **Cạm bẫy CSS/UI V10 cần tránh:**
   - **`overflow: hidden` làm hỏng `position: sticky`:** `.xuong-workspace` và `.app-shell` phải dùng `overflow: clip`.
   - **Rule bảo vệ tràn chữ trong `app/globals.css`:** `:where(.truncate, .line-clamp-2, .line-clamp-3)` và `:where(.whitespace-nowrap)` bị ép `overflow: visible; white-space: normal;` để bảo vệ chữ trên mobile zoom. Nếu thực sự cần 1 dòng không xuống hàng (vd nút, chip mã), dùng `.v10-nowrap`; nếu cần cắt 2 dòng (vd thông báo), dùng `.v10-notif-clamp` (`components/v10/v10.css`).
   - **Tailwind `hidden` vs CSS unlayered:** Các class CSS có `display: flex/grid` trong `v10.css` hay `*.module.css` (như `.v10-stepper`, `.palette`) có thể ghi đè `hidden` của Tailwind v4 — hãy bọc ngoài bằng `<div className="hidden md:block">`.
   - **`position: fixed` trong Framer Motion:** Không gắn CSS `filter`/`transform` dai dẳng lên wrapper (như `V10PageMotion`) nếu bên trong có phần tử `position: fixed`, hoặc dùng `createPortal(..., document.body)` như Sticky Bottom Code Picker ở `LeavePlanTab.tsx`.
   - **Tailwind gradient + `disabled`:** `Button` dùng gradient background cần kèm `disabled:bg-none` thì màu nền disabled mới hiển thị đúng.
   - **Cỡ chữ trang Xưởng dùng rem, không dùng px:** cài đặt Cỡ chữ đổi `font-size` của `<html>` (`data-font-scale`), nên chữ mới trong `components/xuong`, `app/xuong`, `components/v10` phải viết `text-[0.8125rem]` thay vì `text-[13px]`.
   - **Windows Git SSL:** Nếu môi trường thiếu `ca-bundle.crt`, dùng `git -c http.sslBackend=schannel fetch/push`.

---

## 9. Quy ước cập nhật `project_status.md`

Sau mỗi lần hoàn thành tính năng, sửa lỗi lớn, thêm migration, hoặc thay đổi cấu trúc/UI, agent **bắt buộc** cập nhật file này ngay trong cùng nhánh trước khi mở PR:
1. Cập nhật dòng **"Cập nhật lần cuối"** ở đầu file.
2. Cập nhật **Mục 3 (Cấu trúc)** hoặc **Mục 4 (Data Schema)** nếu thêm trang, API route, module mới hoặc bảng migration mới.
3. Cập nhật bảng **Mục 5 (Tình trạng hiện tại)**, thêm một dòng tóm tắt vào **Mục 6 (Lịch sử cột mốc & PR)**, và điều chỉnh **Mục 7 (Việc cần làm tiếp theo)** & **Mục 8 (số lượng test/route nếu thay đổi)**.
