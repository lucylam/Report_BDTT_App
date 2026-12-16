# 13 · Quy ước dữ liệu (áp dụng cho mọi module của Cổng Xưởng)

Chốt 09/12/2026 (anh Vinh): chuẩn hóa schema **trước** khi chạy migration production, mọi tên trong schema dùng **tiếng Anh**.
Module mới (Công việc, báo cáo Xưởng, KHMT…) phải theo file này; lệch thì sửa file này trước, trong cùng commit.

## 1. Đặt tên

| Thứ | Quy ước | Ví dụ |
|---|---|---|
| Bảng | `<tiền tố module>_<danh từ số nhiều>`, snake_case tiếng Anh | `lv_plans`, `wr_reports` |
| Tiền tố module | `core_` nền tảng · `lv_` nghỉ phép (leave) · `wr_` báo cáo tuần (weekly report) · `cv_` lõi Công việc / sổ công việc sống · `pr_` báo cáo Xưởng (xem mục 4a) | `cv_tasks`, `pr_reports` |
| Cột | snake_case tiếng Anh, không viết tắt tiếng Việt | `entitled_days` (không phải `phep_duoc_nghi`) |
| Khóa ngoại | `<thực thể>_id` | `employee_id`, `org_unit_id`, `plan_id` |
| Giá trị mã hệ thống (trạng thái, vai trò, loại) | snake_case tiếng Anh, kiểm bằng `check (... in (...))` | `status = 'approved'`, `role = 'unit_head'` |
| Mã nghiệp vụ | **Giữ nguyên** vì là dữ liệu in ra giấy tờ, không phải tên schema | mã ô `P`, `CN`, `Đ.100`; mã đơn vị `tbch`; cột tổng `HC`, `CĐ`; khóa công tác `xuong` (như `bdtt`) |
| Khóa JSON lưu trong DB (`jsonb`) | camelCase tiếng Anh | `wr_reports.data.info.pmPlanned` |
| Hàm, trigger | `<tiền tố>_<động từ/danh từ>` tiếng Anh | `lv_base_code`, `core_touch` |
| Tên tab/cột Google Sheet của Đội | **Giữ nguyên** (hợp đồng với Đội); code đổi sang khóa tiếng Anh ngay khi đọc (`lib/xuong/weekly/template.ts`) | cột sheet `tien_do` → khóa `progress` |

## 2. Cột chuẩn

| Loại bảng | Khóa chính | Cột bắt buộc |
|---|---|---|
| Bảng nghiệp vụ (người tạo, sửa, duyệt) | `id uuid default gen_random_uuid()` | `created_at`, `created_by`, `updated_at`, `updated_by` |
| Bảng dòng con, bảng số theo kỳ (một dòng / chủ thể / kỳ) | Khóa tự nhiên ghép: `(plan_id, employee_id)`, `(employee_id, year)`, `(org_unit_id, month)` | như trên |
| Bảng danh mục, cấu hình | Mã `text` (`code`, `id`, `key`) hoặc ngày | như trên |
| Bảng chỉ thêm (nhật ký, thông báo, điều chỉnh) | `id` (`uuid`; riêng `core_audit_log`, `core_notifications` dùng `bigint identity` vì rất nhiều dòng) | `created_at`, `created_by` |

- `*_by` luôn là `text references core_employees(id)` (mã NV 6 số). `null` = hệ thống/migration.
- `updated_at` do trigger `core_touch()` tự đặt; code không cần gửi.
- Thời điểm: `timestamptz`. Ngày: `date`. "Hôm nay" theo giờ Việt Nam: `core_today()`.
- Kỳ: tháng = `month date` (ngày 01) · tuần = `iso_week text 'YYYY-Www'` + `week_start date` (thứ Hai) · năm = `year smallint` · ngày = `day date`.
- Cờ bật/tắt: chỉ dùng `active boolean`. Không xóa dòng danh mục đang được tham chiếu, đặt `active = false`.
- Ghi chú/lý do: `note` (ghi chú tự do), `reason` (bắt buộc khi trả lại, từ chối, mở lại, điều chỉnh).
- Không lưu số suy ra được (%, cột tổng, quỹ phép còn lại); tính bằng hàm SQL hoặc code. Ngoại lệ: số chốt tại thời điểm gửi nằm trong `snapshot`.

## 3. Trạng thái và luồng duyệt chung

**Bộ trạng thái dùng chung** (`status`), nhãn hiển thị do từng module đặt:

| Giá trị | Nghĩa | Nghỉ phép (`lv_plans`) | Báo cáo tuần (`wr_reports`) | Đề nghị đổi (`lv_change_requests`) |
|---|---|---|---|---|
| `draft` | Đang soạn, sửa được | Đang nhập | Đang soạn | — |
| `pending` | Đã gửi/đã qua cấp dưới, chờ duyệt | Chờ Quản đốc | Đã gửi · chờ QĐ | Chờ duyệt |
| `approved` | Đã duyệt → khóa | Đã duyệt | QĐ đã nhận | Đã duyệt |
| `returned` | Bị trả lại (có lý do), sửa được | Bị trả lại | Bị trả lại | — |
| `rejected` | Bị từ chối, kết thúc | — | — | Từ chối |

**Ai làm gì, lúc nào** không để thành cột trên từng bảng (`l1_by`, `sent_by`…) mà ghi vào **một bảng chung** `core_approvals`:

| Cột | Ý nghĩa |
|---|---|
| `id uuid` | |
| `entity`, `entity_id` | Bảng và dòng được duyệt: `('lv_plans', <uuid>)`, `('wr_reports', <uuid>)`, `('lv_change_requests', <uuid>)` |
| `action` | `submit` (gửi) · `approve` (duyệt) · `return` (trả lại) · `reject` (từ chối) · `reopen` (mở lại bảng đã duyệt) |
| `level` | Cấp duyệt: `1` = trưởng đơn vị, `2` = Quản đốc. `null` với `submit` |
| `reason` | Bắt buộc với `return`, `reject`, `reopen` |
| `created_at`, `created_by` | Lúc nào, ai |

- Bảng nghiệp vụ chỉ giữ `status`; thông tin "ai duyệt lúc nào" đọc từ dòng `core_approvals` mới nhất **sau lần `return`/`reopen` gần nhất** (`lib/xuong/approvals.ts`).
- Mỗi lần ghi `core_approvals` vẫn ghi `core_audit_log` như mọi thao tác ghi khác.
- Module mới có duyệt: chỉ cần thêm giá trị `entity`, không thêm cột.

## 4. Bảng đổi tên (so với migration trước 09/12/2026)

| Bảng | Cũ | Mới |
|---|---|---|
| `core_org_units.kind` | `xuong`, `doi`, `to`, `nhom` | `workshop`, `team`, `section`, `group` |
| `core_employees.work_mode` | `HC`, `CA` | `office`, `shift` |
| `core_role_assignments.role` | `quan_doc`, `pho_quan_doc`, `truong_don_vi`, `tong_hop`, `admin` | `manager`, `deputy_manager`, `unit_head`, `coordinator`, `admin` |
| `core_audit_log` | `at`, `actor_id` | `created_at`, `created_by` |
| (mới) | — | `core_approvals` |
| `lv_plans` | `l1_by/at`, `qd_by/at`, `returned_*`, `return_reason`, `reopened_*`, `reopen_reason` | bỏ → `core_approvals` |
| `lv_plans` | `to_trinh_no` | `memo_no` |
| `lv_plans.status` | `nhap`, `cho_qd`, `da_duyet`, `tra_lai` | `draft`, `pending`, `approved`, `returned` |
| `lv_balances` | `phep_duoc_nghi`, `ton_phep_dau`, `ton_gio_nb_dau` | `entitled_days`, `opening_days`, `opening_comp_hours` |
| `lv_balance_adjustments` | `id bigint`; `kind` `phep`, `gio_nb` | `id uuid`; `kind` `leave_days`, `comp_hours` |
| `lv_change_requests` | `status` `cho`, `duyet`, `tu_choi`; `decided_*`, `decide_note` | `pending`, `approved`, `rejected`; bỏ → `core_approvals` |
| `lv_adhoc_logs` | `id bigint`, `logged_by` | `id uuid`, `created_by` |
| `lv_balance_at()` (kết quả) | `phep_duoc_nghi`, `phep_con_truoc`, `gio_nb_con_truoc`, `phep_dk`, `gio_nb_dk`, `phep_da_nghi`, `phep_con`, `gio_nb_con` | `entitled_days`, `prev_days_left`, `prev_comp_hours_left`, `planned_days`, `planned_comp_hours`, `used_days`, `days_left`, `comp_hours_left` |
| `core_role_assignments` | `id bigint` | `id uuid` |
| `wr_reports.status` | `nhap`, `da_gui`, `da_nhan`, `tra_lai` | `draft`, `pending`, `approved`, `returned` |
| `wr_reports` | `sent_*`, `received_*`, `returned_*`, `return_reason` | bỏ → `core_approvals` (giữ `late_minutes`: số chốt lúc gửi) |
| `wr_reports` | `bddk_kh`, `bddk_th`, `scdx_total`, `scdx_dat`, `scdx_chua_dat`, `scdx_theo_doi` | bỏ (đã có trong `data`/`snapshot`, không cột nào đọc) |
| `wr_reports` | `proposal_to_xuong` | bỏ (nằm trong `data.info.proposalToWorkshop`) |
| `wr_month_numbers (kh, th)` | | `wr_pm_monthly (planned, done)` |
| `wr_gsheet_sources` | `enabled`; `last_status` `ok`, `loi` | `active`; `ok`, `error` |
| `core_settings 'leave.deadlines'` | `l1`, `qd` | `unitHead`, `manager` |
| JSON báo cáo tuần (`wr_reports.data`, `snapshot`) | khóa tiếng Việt (`doi`, `bddkKeHoach`, mục `ton_dong`, cột `tien_do`…) | khóa tiếng Anh, xem `lib/xuong/weekly/template.ts` |
| Mọi bảng | thiếu cột chuẩn | đủ `created_*`, `updated_*` theo mục 2 |

## 4a. Ngoại lệ đã chốt: `cv_*`, `pr_*` giữ tên đang chạy (15/12/2026, anh Vinh)

Bảng GĐ2 đã tạo trên production ngày 14/12/2026 (migration `20261214000200`, production ghi version `20261214081914`) với tên và giá trị cũ. **Giữ nguyên**, không đổi tên theo bản đề xuất trước (`task_items`, `wr_workshop_reports`), vì đổi tên bảng có dữ liệu là rủi ro và trái quy tắc mục 5.

| Bảng | Giá trị đang dùng (giữ) |
|---|---|
| `cv_tasks` | `kind` `bddk_ton`, `scdx`, `phat_sinh`, `khac`, `khmt`, `du_an`, `chuyen_nganh`, `tuan_toi`; `state` `mo`, `xong`, `huy`; `source` `web`, `gsheet`, `wo_import` |
| `cv_task_updates` | lịch sử cập nhật của `cv_tasks` |
| `pr_reports` | `status` `nhap` (Đang tổng hợp), `cho_qd` (Chờ Quản đốc), `da_gui` (Đã duyệt chốt); policy đọc theo vai trò tiếng Anh `manager`, `deputy_manager`, `coordinator`, `unit_head` |

- Bảng **mới** từ nay vẫn theo mục 1–3 (tiếng Anh). Nếu sau này muốn đổi `cv_*`/`pr_*` sang tiếng Anh: thêm migration mới đổi giá trị theo từng bước, có backup đã thử khôi phục và anh Vinh đồng ý.
- Production còn các phần tương thích không có trong quy ước: bảng cũ `wr_month_numbers` (thay bằng `wr_pm_monthly`), cột cũ `wr_reports.bddk_kh`… `return_reason`, `wr_gsheet_sources.enabled`, `wr_reports.status` nhận cả `nhap/da_gui/da_nhan/tra_lai` (migration `20261214082624`, `20261214082653`). Code chỉ dùng giá trị tiếng Anh. Dọn các phần này là việc riêng, cần anh Vinh đồng ý.

### 4b. Sáng kiến cải tiến FI

Migration `20261215135703_fi_schema.sql` tạo 6 bảng tiền tố `fi_`. Sáng kiến dùng khóa chính kiểu `text` để giữ liên kết với lịch sử và ảnh. Tác giả, người tạo và người sửa tham chiếu mã nhân viên trong `core_employees`. Đơn vị dùng `core_org_units.id`. Trường `legacy_team` giữ tên tổ dùng trong mã sáng kiến cũ.

| Dữ liệu | Giá trị trong DB |
|---|---|
| Trạng thái sáng kiến | `draft`, `submitted`, `need_more_info`, `reviewed`, `approved`, `rejected`, `deferred`, `cancelled`, `completed` |
| Đánh giá tháng | `not_completed`, `completed`, `good`, `excellent` |
| Vai trò FI | `staff`, `team_account`, `fi_coordinator`, `workshop_leader`, `fi_admin` |

Quyền nghiệp vụ lấy từ membership FI đang hoạt động trong `app_module_memberships`. Quyền quản trị kỹ thuật và quyền điều phối FI được cấp riêng. Do ứng dụng đăng nhập bằng cookie HMAC và server dùng service role, API phải tự kiểm quyền trước khi trả dữ liệu hoặc ký URL ảnh. Ảnh nằm trong bucket riêng tư `fi-images`, theo đường dẫn `sk/<sk_id>/<image_id>.<ext>`, liên kết qua `fi_sk_images.file_id` tới `core_files.id`.

FI giữ vai trò `team_account` theo đơn vị. Từ kỳ 07/2026, `fi_coordinator` và `fi_admin` có thể ghi đánh giá tháng với nguồn `manual`. Các kỳ đã khóa chặn đăng ký và các thay đổi ảnh hưởng kỳ KHMT như web cũ. Bản triển khai cấp thao tác khóa và mở khóa thủ công cho `fi_admin`. Bản nháp chỉ hiện với tác giả hoặc người tạo. API và policy đọc phần B cùng áp dụng quy tắc này.

## 5. Thay đổi schema sau này

- Migration Xưởng (9 file `2026120900*_xuong_*.sql`) **chưa chạy production** nên được sửa thẳng khi chuẩn hóa 09/12/2026. DB thử đã chạy bản cũ: xóa phần Xưởng bằng `docs/cong-quan-ly-xuong/supabase/reset_xuong_thu.sql` rồi chạy lại 9 file.
- Từ khi đã chạy production: **chỉ thêm** file migration mới, không sửa file cũ, không xóa/đổi tên bảng/cột có dữ liệu (`CLAUDE.md` của gói).
