# 08 · Dữ liệu (Supabase / Postgres)

> **Ghi chú 15/12/2026 (anh Vinh chốt):** lõi Công việc và báo cáo Xưởng đã tạo với tên `cv_tasks`, `cv_task_updates`, `pr_reports` (không đổi sang `task_items`, `task_updates`, `wr_workshop_reports`). Production còn bảng cũ `wr_month_numbers` và vài cột tương thích. Xem `13-quy-uoc-du-lieu.md` mục 4a.

**Quy ước tên, cột chuẩn, duyệt chung: `13-quy-uoc-du-lieu.md` (bắt buộc).** Schema thật là các file `supabase/migrations/2026120900*_xuong_*.sql` của repo (tên tiếng Anh, chốt 09/12/2026); SQL trong thư mục `supabase/` của gói là bản thiết kế gốc, còn tên cũ, chỉ để tham khảo. Đã chạy thử trên Postgres 16 (kèm `test/_stub_supabase.sql` giả lập `auth`): migration, seed, dữ liệu tháng 12/2026 và `test/checks.sql` đều đạt.

| Thư mục | Nội dung |
|---|---|
| `migrations/0001_core.sql` | Đơn vị, nhân sự, phân công đơn vị/kíp, vai trò + phạm vi, cấu hình, nhật ký, tệp, thông báo, hàm phân quyền |
| `migrations/0002_leave.sql` (trong repo: `supabase/migrations/20261209001000_xuong_nghi_phep.sql` + seed `20261209001100_xuong_nghi_phep_seed.sql`; thêm `lv_plan_rows.adjusted_days`; duyệt/trả lại/mở lại ghi `core_approvals`) | Mã, ngày lễ, lịch ca, bảng tháng, dòng, quỹ phép, điều chỉnh, đề nghị đổi, nghỉ đột xuất; hàm `lv_base_code`, `lv_sums`, `lv_quota_used`, `lv_balance_at`; trigger kiểm ô |
| `migrations/0003_tasks.sql` | Lõi Công việc + lịch sử cập nhật tự ghi (khi làm GĐ3: đổi thành `task_items`, `task_updates` theo `05-…`, `13-…`) |
| `migrations/0004_reports.sql` (trong repo, phần `wr_*`: `supabase/migrations/20261209002000_xuong_bao_cao_tuan.sql`; thêm `wr_reports.data/synced_*/error_count`, `wr_pm_monthly`, `wr_gsheet_sources.active`; `wr_workshop_reports` để GĐ3) | Báo cáo tuần đội, số BDĐK theo tháng, nguồn Google Sheet, báo cáo Xưởng |
| `seed/01_core.sql` | 6 đơn vị, 55 nhân sự, vai trò (thiếu người tổng hợp) |
| `seed/02_leave.sql` | 17 mã, ngày lễ 2027 (giả định), lịch ca (giả định) |
| `test/test_data_12-2026.sql` | Kế hoạch 12/2026 thật của TBCH, TBHTĐK để nghiệm thu |
| `test/checks.sql` | Kiểm cột tổng, quỹ phép, mã ghép, chặn mã sai, duyệt 2 cấp, trả lại phải có lý do (chạy sau toàn bộ migration của repo) |

> **Cách chạy migration (chốt 08/12/2026):** file đặt trong `supabase/migrations/` theo quy ước tên của repo (`YYYYMMDDhhmmss_xuong_*.sql`), viết chạy lại được (`if not exists`), chạy **thủ công** bằng SQL Editor/psql theo thứ tự như các migration BDTT. Không dùng `supabase db push` vì bảng lịch sử migration của CLI có thể chưa khớp với các file BDTT đã chạy tay. Chạy trên project thử trước, production sau.
>
> **Thông báo:** module Xưởng dùng bảng riêng `core_notifications`, không dùng `app_notifications` của BDTT/AM (anh Vinh chốt 08/12/2026).
>
> **Dùng chung Supabase project với module BDTT.** Bảng mới có tiền tố riêng (`core_`, `lv_`, `wr_`, `task_`); không đổi/xóa bảng BDTT. Đánh số lại file migration theo thứ tự migration đang có trong repo.
>
> **Trước khi chạy trên Supabase thật:** đối chiếu với các bảng `core_*` đã có trong WebApp_BDTT (kế hoạch tái cấu trúc). Nếu trùng tên hoặc khác cột, sửa migration cho khớp; **không xóa bảng đang có dữ liệu**.

## 1. Sơ đồ quan hệ

```
core_org_units ─┬─< core_employee_assignments >── core_employees ──< core_role_assignments
                │                                       │
                ├─< lv_plans ─< lv_plan_rows >──────────┤
                │       └─< lv_change_requests >────────┤
                │                                       ├─< lv_balances, lv_balance_adjustments
                ├─< task_items ─< task_updates            ├─< lv_adhoc_logs
                ├─< wr_reports, wr_pm_monthly            └── auth.users (auth_user_id)
                └── wr_gsheet_sources
wr_workshop_reports (theo tuần ISO) · core_approvals (lv_plans, lv_change_requests, wr_reports…) · core_audit_log · core_files · core_notifications · core_settings
lv_codes · lv_holidays · lv_shift_patterns
```

## 2. Quyết định thiết kế

| Quyết định | Lý do |
|---|---|
| `lv_plan_rows.cells text[]` (một dòng/người/tháng) thay vì một dòng/ô | Ghi nguyên dòng một lần khi dán/kéo vùng; đọc bảng tháng 1 truy vấn. Lịch sử ô qua `core_audit_log` (cũ → mới) |
| Ô lưu nguyên chuỗi mã ghép (`P N.472`); mã gốc tính bằng `lv_base_code` | Phụ lục in đúng chuỗi; cột tổng, quỹ phép đếm theo mã gốc |
| Quỹ phép = số dư mở đầu + bảng **đã duyệt** + điều chỉnh, tính bằng hàm | Không lưu số "còn lại" (tránh lệch như tờ trình HTĐK) |
| `task_items.detail jsonb` theo `kind` | 8 loại việc khác cột; thêm cột không cần migration. Kiểm tra schema ở tầng server (zod) |
| Lịch sử công việc bằng trigger; người sửa qua `set_config('app.actor', …)` | Không phụ thuộc code nhớ ghi lịch sử |
| Ai gửi/duyệt/trả lại/mở lại ghi một bảng chung `core_approvals`; bảng nghiệp vụ chỉ giữ `status` | Module mới có duyệt không thêm cột; lịch sử duyệt đầy đủ, không bị ghi đè khi duyệt lại |
| Báo cáo tuần/Xưởng lưu `snapshot jsonb` khi gửi | Bản đã gửi không đổi khi dữ liệu sống thay đổi |
| `unique (org_unit_id, source, external_ref)` trên `task_items` | Đồng bộ Google Sheet / WO không tạo trùng |
| Ảnh ở Supabase Storage, bảng chỉ giữ `core_files.id` | Không phình bảng; URL ký có thời hạn |

## 3. Bảo mật

| Lớp | Cách làm |
|---|---|
| RLS | **Bật trên mọi bảng.** Không có policy INSERT/UPDATE/DELETE cho `authenticated` → client không ghi trực tiếp được |
| Ghi | Chỉ qua route server (Next.js Route Handler / Server Action) dùng service role, **sau khi** module phân quyền trong code kiểm tra (ma trận ở `02-…` mục 4) |
| Đọc | **Qua server.** WebApp_BDTT không dùng phiên Supabase Auth nên `core_me()` luôn null khi chạy app; policy SELECT (`core_me()`, `core_can_view_unit()`) chỉ còn là lớp chặn đọc từ client. Quyền xem kiểm ở server như quyền ghi (đã thử trên Postgres: KTV HTĐK chỉ thấy bảng HTĐK; QĐ thấy mọi bảng; admin không thấy bảng, không thấy nhật ký) |
| Nhật ký | Mọi thao tác ghi từ server ghi `core_audit_log` (ai, thực thể, hành động, cũ → mới, lý do) |
| Bí mật | `SUPABASE_SERVICE_ROLE_KEY`, khóa tài khoản dịch vụ Google chỉ ở biến môi trường server. **Không commit** `.env.local`, `bdtt-sheet-api-*.json` |
| Sao lưu | Supabase đang ở **gói Free, chưa có backup tự động** (08/12/2026). Trước **mỗi** lần chạy migration lên production: `pg_dump` toàn bộ DB (giữ dữ liệu BDTT 2026), khôi phục thử vào một project Supabase Free thứ hai (dùng luôn làm môi trường thử), chỉ chạy production khi khôi phục đạt và anh Vinh đồng ý. Nâng gói trả phí để sau |

## 4. Truy vấn mẫu

```sql
-- Bảng tháng của một đơn vị, kèm cột tổng
select r.employee_id, e.full_name, r.cells, lv_sums(r.cells) as tong, r.note
from lv_plan_rows r join lv_plans p on p.id = r.plan_id join core_employees e on e.id = r.employee_id
where p.org_unit_id = 'tbch' and p.month = '2026-12-01';

-- Bảng thông tin phép cho phụ lục
select e.id, e.full_name, b.*
from core_employees e join core_employee_assignments a on a.employee_id = e.id and a.valid_to is null
cross join lateral lv_balance_at(e.id, '2026-12-01') b
where a.org_unit_id = 'tbch';

-- Công việc hiển thị trong báo cáo tuần (đang mở hoặc xong sau mốc chốt tuần trước)
select * from task_items
where org_unit_id = 'tbdl' and (state = 'open' or done_at >= :last_week_cutoff);
```
