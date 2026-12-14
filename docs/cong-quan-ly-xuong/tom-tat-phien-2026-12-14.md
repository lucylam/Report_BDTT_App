# Tóm tắt phiên làm việc · 14/12/2026

**Nhánh Git hiện tại:** `xuong/gd2-bao-cao-tuan-so-song` (tách trực tiếp từ `origin/main` commit `6826480`, không conflict với production)  
**Cơ sở dữ liệu Supabase:** `BDTT_WebApp` (`sdhgcejsdqtatfueiggl`)  
**Môi trường dev:** `http://localhost:3000` (đang chạy ổn định)

---

## 1. Tổng hợp các hạng mục đã hoàn thành

| # | Hạng mục | Trạng thái | Chi tiết chính |
| :--- | :--- | :--- | :--- |
| 1 | **Chuẩn hóa nhánh sạch từ `origin/main`** | Đã làm | Chuyển toàn bộ Hướng 1 sang nhánh `xuong/gd2-bao-cao-tuan-so-song`, đồng bộ 100% quy ước schema tiếng Anh (`draft`/`pending`/`approved`/`returned`, `submit`/`approve`/`return`, `core_approvals`, `wr_pm_monthly`, FK PostgREST tường minh). Không chạm route/bảng BDTT. |
| 2 | **Báo cáo tuần · Sổ công việc sống (Hướng 1)** | Đã làm | - Bảng **BDĐK theo Tổ chuyên môn** (`tbdl`: `BEN-TT`, `HCSC`, `MALL`, `NPK`; `tbch`: `DB-XH`, `VAN-JB`, `PT`, `NPK`; `tbhtdk`: `DCS-ESD-PLC`, `FG-PCCC`, `MANG-KHAC`; chuẩn bị sẵn `tructa`: `TCDK`) tự cộng tổng đội.<br>- **Sổ sống Mục 3–9** dạng **bảng đọc thuần** (chữ xuống dòng đầy đủ, thanh tiến độ mini, bấm nhanh `%` / `✓ Không đổi` / `Đã xử lý`) + **hộp thoại sửa rộng (Modal)** có `textarea` thoáng và đủ trường chi tiết (`WO`, `Khu vực`, `Bắt đầu/Kết thúc`, `Giải pháp`, `Mua sắm`, `Ghi chú`…).<br>- **Dán nhanh nhiều dòng** từ Excel / Zalo.<br>- **Tự kéo nhân sự nghỉ phép tuần tới** từ module Kế hoạch nghỉ phép (`lv_*`).<br>- **Sổ lịch sử công việc hoàn thành trong năm** (lọc theo năm, loại việc, tìm kiếm, xuất Excel).<br>- **Báo cáo tuần cấp Xưởng (`pr_reports`)**: tự cộng từ đội đã gửi, Tổng hợp rà câu chữ & chuyển Quản đốc, Quản đốc nhận xét & duyệt chốt snapshot, xuất Excel Đội & Xưởng. |
| 3 | **Phân quyền Báo cáo tuần** | Đã làm | - **Sửa sổ sống & số liệu tuần (`canEditWeeklyBook`)**: Đội trưởng (`unit_head`) và **Tổ trưởng (`title = 'Tổ trưởng'`) cùng đội** (cùng Quản đốc/PQĐ).<br>- **Gửi Quản đốc / chốt tuần (`canSendWeekly`)**: **chỉ Đội trưởng** đội đó.<br>- **Nhận / Trả lại báo cáo đội & Duyệt chốt Báo cáo Xưởng**: Quản đốc / Phó Quản đốc.<br>- **Soạn / Chuyển QĐ Báo cáo Xưởng**: Người tổng hợp (`coordinator`) hoặc Quản đốc/PQĐ. |
| 4 | **Đồng bộ 3 tab Tổng quan · Nhập tuần · Chi tiết** | Đã làm | - Tự động lưu và tải lại tức thì khi chuyển rời tab **Nhập tuần** (không bị sót dữ liệu do chờ debounce).<br>- Bổ sung bảng gọn **BDĐK theo Tổ chuyên môn** vào Mục 1 của tab **Tổng quan**.<br>- Bỏ nhãn cũ Google Sheet (`tab 0_ThongTin`, `tab 4_SCDX`, `ID / hàng`) ở tab **Chi tiết**, đổi thành `STT` và tiêu đề tự nhiên.<br>- Bổ sung **Nhân sự nghỉ phép tuần tới** và **Mục 10 (Nhận xét & Đề xuất)** vào tab **Chi tiết** để in đủ Mục 1–10. |
| 5 | **Tinh gọn giao diện Cổng Xưởng** | Đã làm | - Gỡ bỏ hoàn toàn thanh **"Bật dùng thử"** (`<DemoModeBanner />`) khỏi `app/layout.tsx`.<br>- Tạm khóa các mục khác trên sidebar và trang `/xuong`, chỉ giữ lại 3 chức năng đang triển khai: **Báo cáo tuần**, **Danh sách nhân sự**, **Kế hoạch nghỉ phép**.<br>- Sửa lỗi căn lề thụt ra/vào của các nút mã chấm công trong **Kế hoạch nghỉ phép** (grid 2 cột cố định, thẳng lề trái). |
| 6 | **Tự động ngày nghỉ lễ chính thức Việt Nam** | Đã làm | - Bổ sung lịch nghỉ lễ chính thức Việt Nam (Bộ luật Lao động 2019 · Điều 112): cố định dương lịch (**01/01**, **30/04**, **01/05**, **02/09**) cho mọi năm + **Tết Nguyên đán (5 ngày)**, **Giỗ Tổ Hùng Vương (10/3 ÂL)**, ngày liền kề Quốc khánh & nghỉ bù **2025–2030**.<br>- Tự động điền **`H`** (khối hành chính) và **`O/H`** (trực ca nghỉ ca trùng lễ) khi tạo bảng tháng.<br>- Đã chạy migration seed đầy đủ 2026–2028 vào `public.lv_holidays` trên Supabase. |
| 7 | **Chế độ Test (đóng vai · lưu cục bộ `localStorage`)** | Đã làm | - Mở tại `/xuong/test` hoặc nút **"Chế độ Test (đóng vai)"** cuối sidebar.<br>- Đóng vai 1 chạm **8 vai trò thật** từ 55 CBCNV Xưởng Điều khiển: **Quách Kía** (Quản đốc), **Lâm Phùng Phước Vinh** (Tổng hợp), **Nguyễn Thanh Hải** (ĐT TBĐL), **Trần Chí Bằng** (TT TBĐL), **Lý Ngọc Lĩnh** (ĐT TBCH), **Võ Quang Minh** (ĐT TBHTĐK), **Trịnh Thạnh Lợi** (TT Trực ca), **Huỳnh Chí Hiền** (KTV TBĐL).<br>- Nạp sẵn **100% dữ liệu thật** từ các file báo cáo tuần `W49`–`W50` của cả 3 đội (`TBĐL`, `TBCH`, `TBHTĐK`).<br>- Hỗ trợ lưu cục bộ (`localStorage`) đầy đủ cả **Báo cáo tuần**, **Danh sách nhân sự**, **Kế hoạch nghỉ phép** và **Màn Duyệt nghỉ phép** — tuyệt đối không ghi lên Supabase thật. |

---

## 2. Danh sách file chính đã tạo / cập nhật

### Cơ sở dữ liệu (Migrations đã áp dụng lên Supabase `BDTT_WebApp`)
- `supabase/migrations/20261214000200_xuong_weekly_live_book.sql` — Tạo `cv_tasks`, `cv_task_updates`, `pr_reports`, bổ sung `wr_reports.bddk_groups` & `next_week_leaves`, RLS role tiếng Anh, cấu hình `weekly.active_units` & `weekly.bddk_groups`.
- `supabase/migrations/20261214000300_xuong_vn_holidays.sql` — Bổ sung đầy đủ ngày nghỉ lễ chính thức Việt Nam 2026–2028 vào `lv_holidays`.

### Logic & API Báo cáo tuần
- `lib/xuong/weekly/types.ts`, `access.ts`, `view.ts`, `server.ts`
- `lib/xuong/weekly/tasks.ts`, `leaves.ts`, `bookServer.ts`, `prServer.ts`, `export.ts`
- `app/api/xuong/bao-cao-tuan/route.ts`, `so-lieu/route.ts`, `cong-viec/route.ts`, `hanh-dong/route.ts`, `xuong/route.ts`

### Giao diện Báo cáo tuần & Cổng Xưởng
- `components/xuong/weekly/WeeklyNumbersCard.tsx`, `WeeklyTaskSection.tsx`, `WeeklyEditor.tsx`, `WeeklyHistoryLedger.tsx`
- `components/xuong/weekly/WeeklyTeamTab.tsx`, `WeeklyXuongTab.tsx`
- `app/xuong/bao-cao-tuan/page.tsx`, `app/xuong/page.tsx`, `app/layout.tsx`, `lib/xuong/navigation.ts`

### Kế hoạch nghỉ phép
- `lib/xuong/leave/vnHolidays.ts`, `lib/xuong/leave/server.ts`
- `components/xuong/leave/LeavePlanTab.tsx`, `components/xuong/leave/leave.module.css`

### Chế độ Test (đóng vai)
- `lib/xuong/testPersonas.ts`, `lib/xuong/testStore.ts`, `lib/xuong/testLeaveStore.ts`, `lib/xuong/testWeeklySeed.json`
- `components/xuong/XuongTestBar.tsx`, `components/xuong/XuongWorkspace.tsx`, `app/xuong/test/page.tsx`

### Kiểm thử
- `tests/xuong-weekly-book.test.ts`, `tests/xuong-navigation.test.ts`

---

## 3. Kết quả kiểm tra kỹ thuật

- `npm run typecheck` (`tsc --noEmit`): **0 lỗi**
- `eslint` trên toàn bộ file tạo mới và chỉnh sửa: **0 lỗi / 0 cảnh báo**
- `vitest` (`xuong-weekly`, `xuong-weekly-book`, `xuong-navigation`, `xuong-embeds`, `xuong-approvals`): **Pass 100%**
- Supabase `BDTT_WebApp`: đã đồng bộ migration & RLS thành công.

---

## 4. Việc chưa làm / Cần quyết định ở phiên sau

1. **Commit & tạo PR lên `main`**: Toàn bộ code đang nằm trên working tree nhánh `xuong/gd2-bao-cao-tuan-so-song` (chưa commit/push) để tiếp tục nghiệm thu trên trình duyệt. Khi commit cần bỏ qua các file tạm chưa track (`*.zip`, `*.bundle`, `mockup_glass.html`, `cong-quan-ly-xuong_v2/`).
2. **Chính sách cho `/xuong/test` trên Production**: Quyết định ẩn hẳn nút `"Chế độ Test (đóng vai)"` khi đưa lên production hay chỉ hiển thị cho tài khoản có vai trò `admin`.
3. **Bật Tổ Trực ca (`tructa`) cho Báo cáo tuần**: Hiện đã chuẩn bị sẵn cấu hình `weekly.active_units` và nhóm `TCDK`, sẽ bật sau khi hoàn tất biểu mẫu riêng cho Tổ Trực ca.
