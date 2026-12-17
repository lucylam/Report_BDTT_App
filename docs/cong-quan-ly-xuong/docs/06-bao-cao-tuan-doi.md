# 06 · Báo cáo tuần Đội

Báo cáo tuần Đội = **mốc chốt** của công việc trong đội tại thời điểm gửi + số BDĐK/SCĐX + nhận xét của Đội trưởng.
Mẫu **chung 10 mục** cho 3 đội (TBCH, TBHTĐK, TBĐL). Tổ trực ca: chưa làm báo cáo tuần (cần chốt).

Hành vi chuẩn: mockup → menu **Báo cáo tuần** (tab Báo cáo đội: chế độ **Tổng quan** = dashboard, **Chỉnh sửa** = nhập).
Nội dung thật tuần 49/2026 của 3 đội đã nạp sẵn trong mockup.

## 1. Mẫu 10 mục

| # | Mục | Nguồn | Hiển thị chính |
|---|---|---|---|
| 1 | BDĐK trong tháng | `wr_reports`: kế hoạch, thực hiện (lũy kế tháng), ngày chốt | %, nhịp đều theo ngày, chưa thực hiện, **ngày làm việc còn lại**, thực hiện từng tuần |
| 2 | Lũy kế năm BDĐK | `wr_pm_monthly` (`planned`/`done` 12 tháng); tháng hiện tại lấy từ mục 1 | Cột kế hoạch và thực hiện, đường % theo tháng đã chốt, bảng KH/TH |
| 3 | Tồn đọng BDĐK | `task_items.kind='pm_backlog'` (GĐ chuyển tiếp: `wr_reports.data.sections.pm_backlog`) | Số mục, số mục quá 1 tháng, theo lý do |
| 4 | Sửa chữa đột xuất | `kind='corrective'` + số tuần (tổng, đạt, chưa đạt, theo dõi) | % đạt tuần, biểu đồ 6 tuần, danh sách chưa đạt; Đo lường: SCĐX lũy kế năm theo khu vực |
| 5 | Công việc phát sinh | `kind='phat_sinh'` | Danh sách, % |
| 5b | Công việc khác (họp, học tập, hội nghị) | `kind='khac'` | Bảng ngắn |
| 6 | Công việc theo KHMT | `kind='khmt'` (sau này: `kh_items`) | Thanh %, `tích lũy/kế hoạch đơn vị`, ▲ khi > 100%, "TX" khi thường xuyên |
| 7 | Dự án, cải tiến, cải tạo, BDTT | `kind='du_an'` | **Thẻ có ảnh**, % lớn, tình hình; nhóm "Tổng kết BDTT" thành thanh % |
| 8 | Hệ thống chuyên ngành (tên theo đội) | `kind='chuyen_nganh'` | Theo nhóm; nhãn "Tồn đọng 8 tháng"; xử lý hiện tại, giải pháp tiếp theo, dự kiến, mua sắm |
| 9 | Kế hoạch tuần tới | `kind='tuan_toi'` + **người nghỉ tuần tới lấy từ kế hoạch nghỉ phép** | Danh sách |
| 10 | Nhận xét, đề xuất của Đội trưởng | `wr_reports.comment`, `proposal`, `proposal_to_xuong` | Văn bản; đề xuất có nhãn "Lên Xưởng" |

## 2. Quy tắc tính

| Chỉ tiêu | Công thức |
|---|---|
| % BDĐK tháng | `TH ÷ KH × 100`, 1 chữ số thập phân |
| Nhịp đều | `ngày chốt ÷ số ngày trong tháng × 100` (vạch đen trên thanh). Trạng thái: ≥ nhịp đều "Đúng nhịp"; thấp hơn ≤ 5 điểm "Chậm nhẹ"; > 5 điểm "Chậm" |
| Ngày làm việc còn lại | Số ngày T2–T6 **không phải lễ** từ sau ngày chốt đến hết tháng |
| Thực hiện trong tuần | `TH tuần này − TH tuần trước` (cùng tháng) |
| % SCĐX đạt tuần | `đạt ÷ tổng × 100` |
| % KHMT | `tích lũy ÷ kế hoạch × 100`, làm tròn, **cho phép > 100%**; thường xuyên → không tính |
| Tồn lâu | Mục tồn đọng có tháng < tháng trước tháng báo cáo |
| Tuổi tồn đọng chuyên ngành | Từ `ngay` đến T6 tuần báo cáo: ≥ 2 năm hiện "n năm", ≥ 60 ngày "n tháng", còn lại "n ngày" |

## 3. Dashboard (chế độ Tổng quan)

Thứ tự từ trên xuống. Chuẩn hình ảnh: `09-giao-dien.md`.
1. **Dải tiêu đề**: tên đội · tuần · trạng thái; **câu kết luận** ("BDĐK tháng 12 đạt 21,6%, chậm 3,4 điểm so với nhịp đều (25,8%)"); dòng phụ (số SCĐX chưa đạt, tồn đọng, cập nhật x/y, giờ gửi hoặc hạn gửi).
2. **Hàng thẻ số**: BDĐK tháng (thẻ lớn, thanh bullet có vạch nhịp đều) · SCĐX đạt tuần (± so tuần trước) · SCĐX chưa đạt · Tồn đọng BDĐK (± so tuần trước) · Đã cập nhật x/y.
3. **Cần chú ý** (bấm mở dòng): thiếu số liệu · SCĐX chưa đạt · tồn lâu (tối đa 3, phần còn lại gộp 1 dòng) · tồn chuyên ngành ≥ 1 năm · người chưa cập nhật · đề xuất lên Xưởng.
4. **Mục lục 1–10** dính dưới thanh đầu trang (bấm để cuộn tới mục; mục có cảnh báo viền đỏ).
5. **10 mục đúng thứ tự 1 → 10**, chia 4 nhóm có dải tiêu đề tô xanh đậm: Ⅰ Bảo dưỡng định kỳ (1–3) · Ⅱ Sửa chữa & phát sinh (4–5b) · Ⅲ KHMT, dự án, chuyên ngành (6–8) · Ⅳ Tuần tới & nhận xét (9–10). Mục 4 gộp biểu đồ SCĐX theo tuần và danh sách vào **một thẻ**. Dưới cùng: Lịch sử, Nhật ký.

**Quyết định 17/12/2026 (anh Vinh, theo góp ý Đội/Tổ trưởng):** thay bố cục cũ (mục xếp theo câu hỏi: 1 · 4 · 2 · 3 · 6 · 4 · 5 …, mục 4 hiện 2 lần) bằng thứ tự 1 → 10 như mẫu Excel. Thanh tiêu đề mỗi thẻ có nền nhạt + vạch trái màu, số mục là ô đặc; chỉ **dải nhóm** tô đậm (không tô đậm cả 14 thẻ, giữ quy tắc docs/09 "chỉ cảnh báo mới rực"). Thẻ có cảnh báo đổi dải sang đỏ (SCĐX chưa đạt) hoặc vàng (tồn đọng quá 1 tháng, chuyên ngành tồn ≥ 1 năm), luôn kèm nhãn chữ.

**Trang Nhập tuần** (chế độ Chỉnh sửa) cũng đi đúng 1 → 10, mỗi lần một mục, có nút **‹ Trước / Sau ›**: 1 BDĐK theo Tổ · 2 Lũy kế năm (trước đây ẩn sau nút "Lũy kế 12 tháng") · 3–9 danh sách Sổ sống · mục 4 gồm số liệu SCĐX tuần + danh sách SCĐX · 10 Nhận xét. Chọn mục: cột trái (≥ 1536 px), thanh mục ngang (1024–1535 px, vì bảng nhập cần ~920 px), ô chọn "4 / 10 · …" + thanh 10 vạch (điện thoại). Dữ liệu không đổi: mục 1, 2, số SCĐX vẫn lưu `wr_reports`; 3–9 vẫn là `cv_tasks`.

Mục 1 dùng cột thực hiện theo tuần và bảng số bên dưới. Mục 2 và 4 dùng biểu đồ cột ghép với đường tỷ lệ trên trục phải. Có thể rê chuột, chạm vào từng kỳ hoặc chọn **Xem dạng bảng**. Vào **Báo cáo gửi GĐNM** để xuất ảnh PNG toàn Xưởng.

## 4. Trạng thái và quy trình

| Trạng thái (`wr_reports.status`) | Ý nghĩa |
|---|---|
| `draft` | Đang soạn (mặc định khi tuần mở), bước **Cập nhật sổ việc** |
| `pending` | Đội trưởng đã gửi → **chốt snapshot**, khóa |
| `approved` | (Cũ) QĐ đã nhận. Không còn tạo mới; dữ liệu cũ vẫn hiển thị |
| `returned` | (Cũ) QĐ trả lại. Không còn tạo mới; dữ liệu cũ vẫn hiển thị |

**Đổi 16/12/2026 (anh Vinh):** bỏ bước Quản đốc duyệt / trả lại báo cáo tuần đội. Luồng còn 2 bước: Cập nhật sổ việc → Đội trưởng gửi QĐ.

| Sự kiện | Ghi | Thông báo chuông |
|---|---|---|
| Đội trưởng **Gửi** | `pending`, snapshot; `core_approvals` submit | QĐ, PQĐ |
| QĐ / PQĐ **mở xem lần đầu** sau mỗi lần gửi | `core_approvals` approve cấp 2 (không đổi status), nhật ký `seen` | Đội trưởng (+ người gửi): "Quản đốc đã xem". Không phải một bước |
| Đội trưởng bấm **Cập nhật** trên báo cáo đã gửi | về `draft`; `core_approvals` reopen (nội dung cập nhật hoặc mặc định); nhật ký `reopen` lưu bản đã gửi (old_value.snapshot) | — |
| Đội trưởng **Gửi lại** | `pending`, snapshot mới, giữ số phút trễ lần đầu; nhật ký `resubmit` | QĐ, PQĐ: "đã cập nhật" kèm nội dung cập nhật |

| Thời điểm | Ai | Việc |
|---|---|---|
| T2 00:00 | Hệ thống | Mở tuần mới (`draft`); ngày chốt mặc định = T6 tuần này |
| T2–T4 | CBCNV | Cập nhật việc được giao (`05-…`) |
| T4 17:00 | Hệ thống | Nhắc người chưa cập nhật (trong web + email) |
| T5 trước 17:00 | Đội trưởng | Nhập số BDĐK/SCĐX (giai đoạn 2: tự đếm từ WO), rà, nhận xét, đề xuất |
| **T5 17:00** | Đội trưởng | **Gửi**. Bị chặn nếu thiếu số BDĐK (KH, TH, ngày chốt) hoặc số SCĐX. Gửi trễ ghi số phút trễ |
| T6 | QĐ | Xem (tự ghi "đã xem", báo Đội trưởng). Không duyệt / trả lại |

Email khi gửi: QĐ + danh sách cc cấu hình của đội; nội dung = câu kết luận + 3 việc cần chú ý + link.

## 5. Snapshot

Khi gửi: lưu `wr_reports.snapshot` (jsonb) gồm số liệu, mọi công việc hiển thị trong tuần (giá trị lúc đó), danh sách cần chú ý, người nghỉ tuần tới. **Xem tuần cũ = đọc snapshot**, không tính lại từ dữ liệu sống.

## 6. Giai đoạn chuyển tiếp: mẫu Google Sheet chung

Dùng khi lõi Công việc chưa chạy. Mỗi đội **giữ cách gom dữ liệu nội bộ** (Google Sheet riêng), chỉ thay **Excel dashboard đội** bằng **một Google Sheet theo mẫu chung**. Web đọc sheet này; người tổng hợp Xưởng **không gõ lại**.

File mẫu: `reference/mau-bao-cao-tuan-doi.xlsx` (**bản 2, 09/12/2026**; tải lên Google Drive → "Mở bằng Google Trang tính", mỗi đội một bản).

**Quyết định 09/12/2026 (anh Vinh):** giữ mẫu chung nhiều tab nhưng **tên cột theo đúng bảng các đội đang gõ** trong báo cáo tuần, để đội **dán thẳng** bảng từ sheet tuần sang, không gõ lại. Lý do và so sánh 3 file thật: `reference/phan-tich-bao-cao-tuan-that.md`.

| Tab | Cột (tên như báo cáo của đội; tên cũ snake_case vẫn nhận) |
|---|---|
| `0_ThongTin` | Khóa / Giá trị: `Đội` (tbch/tbhtdk/tbdl), `Tuần` (YYYY-Www), `Ngày chốt` (trống = T6), `Nhận xét`, `Kiến nghị, đề xuất`, `Đề xuất lên Xưởng`; không bắt buộc: `scdx_tong/dat/chua_dat/theo_doi` (số đếm từ hệ thống WO) |
| `1_BDDK` | STT, Tháng, Hạng mục công việc, WO theo KH tháng, WO đã thực hiện trong tháng, WO thực hiện tuần, Lý do, Tổ chuyên môn |
| `2_LuyKeNam` | `thang`, `ke_hoach`, `thuc_hien` |
| `3_TonDongBDDK` | STT, Tháng, WO / Tagname, Lý do tồn đọng, Hướng xử lý, Đầu mối phụ trách, Đã xử lý |
| `4_SCDX` | STT, Hạng mục công việc, WO, Nội dung yêu cầu thực hiện (hoặc Tình trạng sự cố), Khu vực, Thời gian bắt đầu, Thời hạn hoàn thành, Kết quả, Mức độ hoàn thành, Nội dung thực hiện xử lý / Tình hình thực hiện, Đầu mối phụ trách |
| `5_PhatSinh`, `5b_Khac` | STT, Hạng mục công việc, WO, Nội dung yêu cầu thực hiện, Thời gian bắt đầu, Thời hạn hoàn thành, Mức độ hoàn thành, Tình hình thực hiện, Đầu mối phụ trách |
| `6_KHMT` | STT, Hạng mục công việc, Nội dung yêu cầu thực hiện, Kế hoạch, Tích lũy, Thời hạn hoàn thành, Mức độ hoàn thành, Tình hình thực hiện |
| `7_DuAn` | STT, Loại, Hạng mục công việc, Nội dung yêu cầu thực hiện, Thời gian bắt đầu, Thời hạn hoàn thành, Mức độ hoàn thành (chung / chi tiết), Tình hình thực hiện, Lên Xưởng, Link ảnh |
| `8_ChuyenNganh` | STT, Hệ thống, Tên thiết bị, Tình trạng hỏng hóc, Ngày tồn đọng, Tình trạng xử lý hiện tại, Giải pháp thực hiện tiếp theo, Ngày dự kiến hoàn thành, Thông tin mua sắm |
| `9_TuanToi` | STT, Hạng mục công việc, Đầu mối phụ trách, Thời hạn dự kiến hoàn thành |
| `DanhMuc` | Danh sách thả xuống (chỉ để gợi ý; sai danh mục chỉ cảnh báo) |

Quy tắc đọc:
- Hàng tiêu đề: web tìm trong **10 hàng đầu** (hàng khớp nhiều cột nhất). Tên cột so không dấu, cho phép dài hơn ("Tổng số WO theo KH tháng 12").
- Mỗi tab cần **cột tên việc** (Hạng mục công việc / Tên thiết bị / …); thiếu là lỗi chặn. Cột khác thiếu thì bỏ qua.
- `ID` **không bắt buộc**. Có thì giữ (trùng là lỗi chặn); không có thì web sinh từ tháng + tên việc + WO để so tuần trước.
- **Dòng con** (STT, tên việc, ID trống) gộp vào việc phía trên (nội dung, tình hình thêm "• …"). Dòng nhóm "Tháng 11" và dòng "Tổng"/"KẾT QUẢ…" (không có STT số) bỏ qua.
- **Mức độ hoàn thành** nhận 0–1, 0–100, "66%", "Hoàn thành"; N/A, Thường xuyên = không tính. Ô chứa câu mô tả → chuyển sang Tình hình.
- **Phụ trách**: chữ tự do (tên người, tổ, đội). Chỉ phần là mã số mới kiểm với danh sách Xưởng (cảnh báo).
- **BDĐK tháng** = cộng các dòng `1_BDDK` của tháng báo cáo; không có tab thì lấy `bddk_ke_hoach/bddk_thuc_hien` ở 0_ThongTin; không có cả hai là lỗi chặn.
- **SCĐX**: có số gõ ở 0_ThongTin thì dùng; không thì web đếm dòng `4_SCDX`: Kết quả trống → 100% = Đạt, chưa xong và quá hạn (Thời hạn < ngày chốt) = Chưa đạt, còn lại = Đang xử lý.
- **Lỗi chặn gửi** chỉ còn: sheet đội khác / thiếu 0_ThongTin / tuần sai, không nhận ra cột tên việc, trùng ID đội đặt, thiếu số BDĐK, TH > KH, ngày chốt sai dạng, tháng sai ở 2_LuyKeNam. Còn lại là cảnh báo.
- Đồng bộ: nút **Đồng bộ** trên web (tự động T6 14:00: chưa làm). Tài khoản dịch vụ Google của WebApp_BDTT được chia sẻ quyền **Xem**; web chỉ đọc. Dự phòng: tải file .xlsx/.xls cùng mẫu.

## 7. Ghi chú triển khai GĐ1T (09/12/2026)

| Chủ đề | Cách làm |
|---|---|
| Đường dẫn | Trang `/xuong/bao-cao-tuan?tab=doi\|xuong\|nguon&donVi=tbdl&tuan=2026-W50`. API `/api/xuong/bao-cao-tuan` (đội), `/xuong` (Tổng quan Xưởng), `/dong-bo`, `/tai-file`, `/hanh-dong` (gửi, cập nhật, đã xem; nhận / trả lại bỏ 16/12), `/nguon` |
| Code | `lib/xuong/weekly/`: `template.ts` (tab, cột, danh mục), `parse.ts` (đọc + lỗi từng ô), `compute.ts` (số mục 2, cần chú ý, gộp Xưởng), `access.ts` (quyền theo `02-…` mục 4), `server.ts` (DB), `xlsx.ts`. Giao diện `components/xuong/weekly/` |
| Migration | `supabase/migrations/20261209002000_xuong_bao_cao_tuan.sql`: `wr_reports`, `wr_pm_monthly`, `wr_gsheet_sources`; RLS, chỉ policy đọc; grant `service_role`. Gửi/nhận/trả lại ghi `core_approvals`. báo cáo Xưởng là `pr_reports`, sổ công việc sống là `cv_tasks` (`20261214000200`, xem `13-…` mục 4a) |
| Đọc Google Sheet | Hàm mới `readSpreadsheetTabsReadonly` trong `lib/google/sheets.ts`, token scope **spreadsheets.readonly**, không sửa hàm BDTT. Mã sheet từng đội lưu ở `wr_gsheet_sources` (tab Nguồn dữ liệu, Quản trị sửa) |
| Dự phòng | Chưa chia sẻ được sheet: Đội trưởng **tải file Excel cùng mẫu** (.xlsx hoặc .xls, Tệp → Tải xuống). Cùng bộ đọc, cùng kiểm lỗi |
| Dữ liệu kiểu báo cáo thật (09/12) | Mức độ hoàn thành nhận 0–1 (1 = 100%), 0–100 hoặc "66%". Ô lỗi công thức (`#DIV/0!`, `#REF!`, `#N/A`…) coi là trống + cảnh báo. Ngày nhận thêm `ddmmyyyy` (26112026); mốc chữ không có số (N/A, Hàng tuần, BDCH) giữ nguyên, không cảnh báo. Phân tích 3 file thật: `reference/phan-tich-bao-cao-tuan-that.md` |
| Tuần | Lấy từ ô `tuan` của sheet. Sheet của đội khác (`doi` sai), thiếu `0_ThongTin` hoặc `tuan` sai → không nhận |
| Lỗi chặn gửi | Xem mục 6 "Quy tắc đọc" (bản 2, 09/12) |
| Phụ trách | Chữ tự do mọi mục (bản 2, 09/12) |
| Lưu | Đồng bộ ghi `wr_reports.data` (bản chưa gửi) + `wr_pm_monthly`. **Gửi** chép sang `snapshot`, khóa; đồng bộ sau đó bị từ chối đến khi Đội trưởng bấm Cập nhật. Xem tuần đã gửi = đọc snapshot |
| Khóa dữ liệu | Tên tab Google Sheet giữ nguyên (hợp đồng với Đội); tên cột đội gõ được khớp qua `aliases`. Code đổi sang khóa tiếng Anh khi đọc (`template.ts` `WEEKLY_COLUMN_KEYS`: `tien_do` → `progress`, mục `1_BDDK` → `pm_monthly`, `ton_dong` → `pm_backlog`…), JSON lưu trong `data`/`snapshot` chỉ có khóa tiếng Anh (`docs/13`) |
| So với tuần trước | Khớp theo `ID` từng mục: Mới / Đã cập nhật (tiến độ, tình hình, kết quả, đã xử lý…) / Không đổi / đã bỏ. Thay cho "x/y dòng được giao đã cập nhật" (GĐ2 mới có giao việc) |
| Lũy kế năm | Tháng đã chốt từ tab `2_LuyKeNam`; tháng hiện tại lấy từ mục 1. Đường % chỉ vẽ tháng đã chốt |
| Tổng quan Xưởng | Chỉ cộng đội **đã gửi** (đã gửi / QĐ đã nhận); % tính lại từ tổng; nhịp đều theo ngày chốt sớm nhất, in ngày chốt từng đội |
| Hạn gửi | `core_settings` khóa `weekly.deadline` = T5 17:00 (anh Vinh chọn 14/12/2026, khớp ngày ký báo cáo thật; `11-…` #13); trễ ghi số phút |
| Chưa làm | Tự đồng bộ T6 14:00 (cần lịch chạy trên Vercel), email khi gửi (#14 Mở), Xuất ảnh PNG riêng từng đội, Tổ trực ca (#16 Mở) |
