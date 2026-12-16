# 12 · Khảo sát WebApp_BDTT và kế hoạch giai đoạn 0

08/12/2026 · Khảo sát trên `main` (commit `7a7e3d4`). Quyết định của anh Vinh ghi ở mục 5.

## 1. Hiện trạng repo

| Hạng mục | Hiện trạng |
|---|---|
| Khung | Next.js **16.2.7, App Router**, React 19.2, TS 6, Tailwind 4. Trang là client component, dữ liệu qua `app/api/*`. Không có `middleware`/`proxy` |
| Thư mục | `app/` (trang + api), `components/` (`ui/` dùng chung), `lib/` (`supabase/`, `google/`, `api/`), `hooks/`, `types/domain.ts`, `supabase/`, `tests/`, `scripts/` |
| Đăng nhập | Tự làm: bảng `profiles` (username + `password_hash` scrypt) → cookie HMAC `bdtt-auth-session` 30 ngày. `auth.users` (email nội bộ `{username}@bdtt.local`) chỉ để `profiles.id` tham chiếu. **Không có phiên Supabase Auth** → `auth.uid()` rỗng khi chạy app |
| Supabase | Server: service role (`lib/supabase/server.ts`). Browser: anon (ít dùng). Kiểm phiên: `lib/api/session.ts` (`getAuthenticatedProfile/Account/Admin`) |
| Migration | `supabase/migrations/`, tên `YYYYMMDD[hhmmss]_*.sql`, chạy lại được, chạy tay qua SQL Editor (`docs/supabase-production-setup.md`). CLI đã `link`, không có DB local |
| Test / lint | Vitest 4 (37 file, 289 test), ESLint 9, `tsc --noEmit`. Chưa có Playwright, chưa có CI. Mốc 08/12/2026: **typecheck, lint, test đều xanh** |
| Route BDTT | `/` (cockpit cổng), `/admin`, `/admin/personnel`, `/admin/tasks`, `/admin/upload`, `/worker`, `/task-info`, `/help`, `/login`, `/change-password`; AM: `/am`; API `/api/*` |
| Bảng BDTT | `profiles`, `tasks`, `progress`, `import_batches`, `daily_snapshots`, `data_issue_reports`, `google_sheet_sync_runs`, `bdtt_*` (15), `am_*` (5), `app_modules`, `app_module_memberships`, `app_notifications`; bucket `task-photos`. Không có `core_*`, `lv_*`, `cv_*`, `wr_*`, `pr_*` |
| Google Sheets | `lib/google/sheets.ts` tự ký JWT tài khoản dịch vụ, scope đọc + ghi, một spreadsheet ID (env). Giai đoạn 1T thêm hàm mới nhận `spreadsheetId`, không sửa hàm BDTT |
| Phân quyền | Gắn cứng theo tên trong `lib/permissions.ts` (`vinhlpp`, `kiaq`, `guest`, `zoneamo/zoneure/zoneuti`) và SQL `is_data_admin()`. Ngoài ra `role` admin/worker + `orgRole` từ seed trong code `lib/org2026.ts`; AM dùng `am_module_roles` |
| Nhân sự | 54/55 người khớp seed BDTT theo mã NV. Thiếu Mai Thái Bảo (001506). BDTT có Trần Văn Hậu (`HAUTV`) ngoài 55 người |
| Dòng cuối file | File trên máy Windows dùng CRLF, repo lưu LF. Chạy git trong Linux sẽ thấy ~48 file "đổi" do CRLF: **không commit** các file đó |

Rủi ro ghi nhận (không sửa, theo quyết định anh Vinh): mật khẩu ban đầu dùng chung cho tài khoản chưa đổi mật khẩu; preview Vercel và máy dev dùng chung DB production.

## 2. Đối chiếu schema gói ↔ repo

| Gói | Repo | Kết luận | Việc cần làm |
|---|---|---|---|
| `core_org_units`, `core_employee_assignments`, `core_settings` | Không có | Tạo mới | |
| `core_employees` | `profiles` | Tạo mới + nối | `auth_user_id = profiles.id`, khớp theo mã NV |
| `core_role_assignments` | Tên gắn cứng, `profiles.role`, `am_module_roles` | Tạo mới | BDTT chuyển sau giai đoạn 1 |
| `core_audit_log` | `bdtt_personnel_org_audit`, `bdtt_task_events` | Tạo mới | BDTT giữ bảng cũ |
| `core_files` | Bucket `task-photos` | Tạo mới | Bucket riêng `xuong-files` (private) |
| `core_notifications` | `app_notifications` | Tạo mới (anh Vinh chốt không dùng chung) | |
| `core_me()` | | Giữ | Luôn null trong app; chỉ là lớp chặn client |
| `core_has_role`, `core_unit_of` | | Sửa nhỏ | `current_date` theo UTC → dùng ngày `Asia/Ho_Chi_Minh` |
| `app_modules` | Có | Dùng lại | Thêm dòng `xuong` → `/xuong` |
| Tên file `0001…0004` | `YYYYMMDDhhmmss_*.sql` | Sửa | Đổi tên, thêm `public.`, `if not exists` |
| `seed/01_core.sql` | Seed BDTT trong code | Sửa | Thêm bước nối `auth_user_id`; thiếu người `coordinator` (tổng hợp) |
| `lv_*`, `task_*`, `wr_*` (gồm `wr_workshop_reports`) | Không có | Tạo mới ở giai đoạn sau | Không trùng tên |

## 3. Đề xuất kiến trúc

| Việc | Cách làm |
|---|---|
| Route | `app/xuong/` (layout riêng, dùng `components/ui`), `/xuong/nghi-phep`, `/xuong/bao-cao-tuan`, `/xuong/cong-viec`; API `/api/xuong/*`; code ở `lib/xuong/*`, `components/xuong/*` |
| Người đang dùng | `lib/xuong/actor.ts`: `getAuthenticatedProfile` (có sẵn) → `core_employees` theo `auth_user_id` → đơn vị, vai trò. Không có → 403 |
| Phân quyền | `lib/xuong/permissions.ts`: ma trận `02-…` mục 4 dạng bảng dữ liệu, hàm `can(actor, action, unit)`, unit test cho từng ô. Không đọc `lib/permissions.ts` của BDTT |
| Chuyển BDTT (sau GĐ1) | Đọc vai trò từ `core_role_assignments`, giữ chữ ký hàm trong `permissions.ts`, test "cũ = mới" cho mọi tài khoản trước khi đổi. `guest`, `zone*` chuyển sang `core_settings` |

## 4. Kế hoạch giai đoạn 0

| # | Việc | Kiểm tra | Trạng thái |
|---|---|---|---|
| 0 | Mốc `lint`, `typecheck`, `test` trên `main` | 289/289 test, lint, typecheck xanh | Xong 08/12 |
| 1 | Nhánh `xuong/gd0-tai-lieu`: gói tài liệu vào `docs/cong-quan-ly-xuong/`, `CLAUDE.md` gốc, cập nhật docs theo quyết định | Diff chỉ có docs | Xong 08/12 |
| 2 | Backup: `pg_dump` production → khôi phục vào project Supabase Free thứ hai (dùng làm môi trường thử) | Đếm dòng các bảng BDTT khớp | Xong 08/12: 34/34 bảng khớp (backup `20261208-2307`) |
| 3 | Migration `0001` viết lại theo quy ước repo | Chạy 2 lần trên project thử; `checks.sql` phần core; test BDTT xanh | Xong 08/12 trên `xuong-thu`: 6/55/55/6, RLS đủ, 32 bảng BDTT không đổi |
| 4 | Seed đơn vị, 55 người, vai trò; script nối tài khoản (dry-run); tạo tài khoản `baomt` | 55/55 nối; chạy lại không nhân đôi | Viết xong (`20261209000250`, `…0300`), thử Postgres cục bộ 55/55, chạy lại không đổi. Chờ anh chạy lại `chay-migration-xuong.ps1` trên `xuong-thu` |
| 5 | `lib/xuong/actor.ts`, `permissions.ts` + unit test | Vitest | Xong |
| 6 | `lib/xuong/audit.ts` + test | Vitest | Xong |
| 7 | Trang `/xuong` + module trên cockpit; trang quản trị chỉ đọc; Playwright cho đăng nhập/chặn quyền | Desktop + 390 px; BDTT mở như cũ | Xong `/xuong`, `/xuong/nhan-su`, vai trò (chỉ đọc), 16 ca e2e. Dòng `app_modules` trên cockpit: để lúc lên production |
| 8 | Production: backup mới + anh đồng ý → chạy migration, seed; preview | Đăng nhập thử QĐ, 3 Đội trưởng, 1 KTV, admin | |

## 5. Quyết định của anh Vinh (08/12/2026)

| # | Quyết định |
|---|---|
| 1 | Giữ đăng nhập hiện tại của BDTT |
| 2 | Thử trên Supabase (project Free thứ hai); điều kiện: không mất dữ liệu BDTT 2026 |
| 3 | Cách chạy migration: để kỹ sư quyết → chạy tay SQL Editor/psql theo quy ước repo (xem `08-…`) |
| 4 | Không dùng chung `app_notifications`; giữ `core_notifications` |
| 5 | Mai Thái Bảo: tài khoản `baomt` |
| 6 | Trần Văn Hậu (`HAUTV`): không cấp quyền Xưởng |
| 7 | Hoãn chuyển phân quyền gắn cứng của BDTT đến sau giai đoạn 1 |
| 8 | Thêm Playwright cho e2e |
| 9 | Giữ cơ chế mật khẩu ban đầu như hiện tại |
| 10 | Supabase gói Free, chưa có backup → backup thủ công trước mỗi migration |
| 11 | Người duyệt Tổ trực ca: Trịnh Thạnh Lợi (000103). Quản đốc tự duyệt kế hoạch của mình |
| 12 | Đưa gói tài liệu vào `docs/cong-quan-ly-xuong/` |
| 13 | (09/12) BDTT và AM là 2 module của Cổng quản lý Xưởng: hiện trong menu "Nhiệm vụ lớn" và thẻ "Công tác được cấp" ở Tổng quan, theo quyền công tác sẵn có (`/api/modules`) |
| 14 | (09/12) Trang mặc định là Cổng quản lý Xưởng: người được cấp công tác `xuong` (55 người Xưởng) mở `/` sẽ tự chuyển sang `/xuong`. Bảng điều hành chung cũ vẫn mở được bằng `/?cong=chung`. Người ngoài Xưởng (guest, zone) giữ trang chủ như cũ |
| 15 | (10/12) Màu giao diện theo logo PVCFC (phương án B): xanh lá `#0b7a3c` + xanh PetroVietnam `#283888`; sửa tương phản chữ cảnh báo, huy hiệu, viền focus ở cả BDTT (chỉ đổi màu, không đổi hành vi). Bỏ khối "Lộ trình" ở Tổng quan. Tạm chưa làm lại giao diện điện thoại. Rà soát đầy đủ: `xuong-ra-soat-uiux/RA-SOAT-UIUX.md` (thư mục dự án) |

## 6. Ghi chú triển khai (09/12/2026)

| Chủ đề | Cách làm |
|---|---|
| Tài khoản `baomt` | Thêm 1 dòng `auth.users` + `profiles` bằng SQL (`20261209000250`), `password_hash` để trống → đăng nhập bằng mật khẩu khởi tạo mặc định của BDTT, bắt đổi lần đầu (đúng cơ chế sẵn có của `app/api/auth/login`). `resource_name`, `nhom` để trống nên không vào danh sách giao việc BDTT. Không sửa `lib/org2026.ts` |
| Nối tài khoản | `20261209000300`: ghép `profiles.employee_code` (bỏ ký tự không phải số, đệm 6 số) với `core_employees.id`; chỉ nối khi đúng 1 tài khoản còn hoạt động; mỗi lần nối ghi `core_audit_log`. Người chưa nối được liệt kê trong `chua-noi-tai-khoan.csv` |
| Hướng dẫn nhanh BDTT | Đã gỡ hẳn pop-up "Bắt đầu làm việc với BDTT" (`FirstRunOnboarding`) theo yêu cầu anh Vinh 16/12/2026; trang `/help` giữ nguyên |
| Kiểm tra BDTT khi chạy migration | Script so số dòng mọi bảng BDTT trước/sau; riêng `profiles` cho phép +1 (tài khoản `baomt`) |
| BDTT, AM trong Cổng Xưởng | Không sửa trang/route BDTT, AM. Menu Xưởng lấy danh sách công tác từ `/api/modules` (đúng quyền như trang chủ cũ). Từ BDTT/AM, nút "Tất cả công tác" về `/` → tự sang `/xuong` |
| Trang mặc định | `app/page.tsx` thêm 1 đoạn chuyển trang khi danh sách công tác có `xuong` (bật/tắt bằng dữ liệu `app_modules`, migration `20261209000500`). Production: chỉ thêm dòng `xuong` sau khi deploy `/xuong` |
