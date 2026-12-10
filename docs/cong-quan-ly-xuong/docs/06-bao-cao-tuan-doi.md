# 06 · Báo cáo tuần Đội

Báo cáo tuần Đội = **mốc chốt** của công việc trong đội tại thời điểm gửi + số BDĐK/SCĐX + nhận xét của Đội trưởng.
Mẫu **chung 10 mục** cho 3 đội (TBCH, TBHTĐK, TBĐL). Tổ trực ca: chưa làm báo cáo tuần (cần chốt).

Hành vi chuẩn: mockup → menu **Báo cáo tuần** (tab Báo cáo đội: chế độ **Tổng quan** = dashboard, **Chỉnh sửa** = nhập).
Nội dung thật tuần 49/2026 của 3 đội đã nạp sẵn trong mockup.

## 1. Mẫu 10 mục

| # | Mục | Nguồn | Hiển thị chính |
|---|---|---|---|
| 1 | BDĐK trong tháng | `wr_reports`: kế hoạch, thực hiện (lũy kế tháng), ngày chốt | %, nhịp đều theo ngày, chưa thực hiện, **ngày làm việc còn lại**, thực hiện từng tuần |
| 2 | Lũy kế năm BDĐK | `wr_pm_monthly` (`planned`/`done` 12 tháng); tháng hiện tại lấy từ mục 1 | Đường % theo tháng, bảng KH/TH |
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
4. BDĐK theo tuần trong tháng · SCĐX 6 tuần.
5. Lũy kế năm · Tồn đọng BDĐK theo lý do + danh sách · KHMT.
6. SCĐX (danh sách + theo khu vực) · Phát sinh · Công việc khác.
7. Dự án (thẻ ảnh) · Chuyên ngành.
8. Kế hoạch tuần tới + người nghỉ · Nhận xét · Cập nhật theo người · Lịch sử.

Mọi biểu đồ có tooltip và "Xem dạng bảng". Nút **Xuất ảnh** (PNG ×2) thay cho bản in.

## 4. Trạng thái và quy trình

| Trạng thái (`wr_reports.status`) | Ý nghĩa |
|---|---|
| `draft` | Đang soạn (mặc định khi tuần mở) |
| `pending` | Đội trưởng đã gửi → **chốt snapshot**, khóa |
| `approved` | QĐ đã xem và nhận |
| `returned` | QĐ trả lại (bắt buộc lý do) → mở khóa, khi gửi lại tạo snapshot mới |

| Thời điểm | Ai | Việc |
|---|---|---|
| T2 00:00 | Hệ thống | Mở tuần mới (`draft`); ngày chốt mặc định = T6 tuần này |
| T2–T5 | CBCNV | Cập nhật việc được giao (`05-…`) |
| T5 17:00 | Hệ thống | Nhắc người chưa cập nhật (trong web + email) |
| T6 sáng | Đội trưởng | Nhập số BDĐK/SCĐX (giai đoạn 2: tự đếm từ WO), rà, nhận xét, đề xuất |
| **T6 14:00** | Đội trưởng | **Gửi**. Bị chặn nếu thiếu số BDĐK (KH, TH, ngày chốt) hoặc số SCĐX. Gửi trễ ghi số phút trễ |
| T6 chiều | QĐ | Nhận hoặc trả lại |

Email khi gửi: QĐ + danh sách cc cấu hình của đội; nội dung = câu kết luận + 3 việc cần chú ý + link.

## 5. Snapshot

Khi gửi: lưu `wr_reports.snapshot` (jsonb) gồm số liệu, mọi công việc hiển thị trong tuần (giá trị lúc đó), danh sách cần chú ý, người nghỉ tuần tới. **Xem tuần cũ = đọc snapshot**, không tính lại từ dữ liệu sống.

## 6. Giai đoạn chuyển tiếp: mẫu Google Sheet chung

Dùng khi lõi Công việc chưa chạy. Mỗi đội **giữ cách gom dữ liệu nội bộ** (Google Sheet riêng), chỉ thay **Excel dashboard đội** bằng **một Google Sheet theo mẫu chung**. Web đọc sheet này; người tổng hợp Xưởng **không gõ lại**.

File mẫu: `reference/mau-bao-cao-tuan-doi.xlsx` (tải lên Google Drive → "Mở bằng Google Trang tính", mỗi đội một bản).

| Tab | Cột (hàng 1, **không đổi tên**) |
|---|---|
| `0_ThongTin` | Khóa / Giá trị: `doi`, `tuan` (YYYY-Www), `ngay_chot`, `bddk_ke_hoach`, `bddk_thuc_hien`, `scdx_tong`, `scdx_dat`, `scdx_chua_dat`, `scdx_theo_doi`, `nhan_xet`, `de_xuat`, `de_xuat_len_xuong` |
| `2_LuyKeNam` | `thang`, `ke_hoach`, `thuc_hien` |
| `3_TonDongBDDK` | `ID`, `thang`, `wo_tagname`, `ly_do`, `huong_xu_ly`, `phu_trach`, `da_xu_ly` |
| `4_SCDX` | `ID`, `hang_muc_tag`, `wo`, `noi_dung`, `khu_vuc`, `bat_dau`, `ket_thuc`, `ket_qua`, `tien_do`, `tinh_hinh`, `phu_trach` |
| `5_PhatSinh` | `ID`, `hang_muc`, `wo`, `noi_dung`, `bat_dau`, `ket_thuc`, `tien_do`, `tinh_hinh`, `phu_trach` |
| `5b_Khac` | `ID`, `loai`, `noi_dung`, `bat_dau`, `ket_thuc`, `tien_do`, `tinh_hinh` |
| `6_KHMT` | `ID`, `hang_muc`, `noi_dung_yeu_cau`, `ke_hoach`, `tich_luy`, `don_vi`, `thuong_xuyen`, `tinh_hinh`, `phu_trach` |
| `7_DuAn` | `ID`, `loai`, `ten_cong_viec`, `moc`, `tien_do`, `tinh_hinh`, `phu_trach`, `len_xuong`, `link_anh` |
| `8_ChuyenNganh` | `ID`, `he_thong`, `ton_dong_phat_sinh`, `thiet_bi`, `wo`, `tinh_trang`, `ngay`, `xu_ly_hien_tai`, `giai_phap`, `du_kien`, `mua_sam`, `tien_do`, `phu_trach` |
| `9_TuanToi` | `ID`, `noi_dung`, `phu_trach`, `thoi_gian`, `lap_lai` |
| `DanhMuc` | Danh sách thả xuống: lý do, kết quả, khu vực, loại, KHMT |

Quy tắc:
- `ID` do đội tự đặt, **không đổi** khi sửa dòng (ví dụ `SC-031`). Web khớp theo ID → giữ lịch sử qua các tuần.
- Thêm cột bên phải thoải mái (web bỏ qua). Thêm dòng thoải mái. Tab tự làm (biểu đồ riêng) đặt tên không bắt đầu bằng số.
- `phu_trach` ghi **mã NV**. `tien_do` là số 0–100 (KHMT để trống, web tự tính).
- Đồng bộ: nút **Đồng bộ** trên web + tự động T6 14:00. Web báo lỗi từng ô (sai danh mục, % không phải số, thiếu ID, mã NV không tồn tại) và **không** nhận báo cáo có lỗi chặn.
- Tài khoản dịch vụ Google của WebApp_BDTT được chia sẻ quyền **Xem** với từng sheet.

## 7. Ghi chú triển khai GĐ1T (09/12/2026)

| Chủ đề | Cách làm |
|---|---|
| Đường dẫn | Trang `/xuong/bao-cao-tuan?tab=doi\|xuong\|nguon&donVi=tbdl&tuan=2026-W50`. API `/api/xuong/bao-cao-tuan` (đội), `/xuong` (Tổng quan Xưởng), `/dong-bo`, `/tai-file`, `/hanh-dong` (gửi, nhận, trả lại), `/nguon` |
| Code | `lib/xuong/weekly/`: `template.ts` (tab, cột, danh mục), `parse.ts` (đọc + lỗi từng ô), `compute.ts` (số mục 2, cần chú ý, gộp Xưởng), `access.ts` (quyền theo `02-…` mục 4), `server.ts` (DB), `xlsx.ts`. Giao diện `components/xuong/weekly/` |
| Migration | `supabase/migrations/20261209002000_xuong_bao_cao_tuan.sql`: `wr_reports`, `wr_pm_monthly`, `wr_gsheet_sources`; RLS, chỉ policy đọc; grant `service_role`. Gửi/nhận/trả lại ghi `core_approvals`. `wr_workshop_reports` (báo cáo Xưởng) để giai đoạn 3 |
| Đọc Google Sheet | Hàm mới `readSpreadsheetTabsReadonly` trong `lib/google/sheets.ts`, token scope **spreadsheets.readonly**, không sửa hàm BDTT. Mã sheet từng đội lưu ở `wr_gsheet_sources` (tab Nguồn dữ liệu, Quản trị sửa) |
| Dự phòng | Chưa chia sẻ được sheet: Đội trưởng **tải file .xlsx cùng mẫu** (Tệp → Tải xuống). Cùng bộ đọc, cùng kiểm lỗi |
| Tuần | Lấy từ ô `tuan` của sheet. Sheet của đội khác (`doi` sai), thiếu `0_ThongTin` hoặc `tuan` sai → không nhận |
| Lỗi chặn gửi | Thiếu ID, trùng ID, thiếu/đổi tên cột, % không phải số 0–100, mã NV không có trong Xưởng hoặc ghi tên, sai danh mục (theo tab `DanhMuc` của chính sheet), thiếu KH/TH/ngày chốt/số SCĐX, đạt + chưa đạt + theo dõi ≠ tổng, TH > KH. Ngày/tháng sai dạng chỉ cảnh báo |
| Phụ trách mục 9 | Nhận chữ tự do (báo cáo gốc ghi tên đội); mục 3–8 bắt buộc mã NV |
| Lưu | Đồng bộ ghi `wr_reports.data` (bản chưa gửi) + `wr_pm_monthly`. **Gửi** chép sang `snapshot`, khóa; đồng bộ sau đó bị từ chối đến khi QĐ trả lại. Xem tuần đã gửi = đọc snapshot |
| Khóa dữ liệu | Tên tab/cột Google Sheet giữ nguyên (hợp đồng với Đội). Code đổi sang khóa tiếng Anh khi đọc (`template.ts`: `tien_do` → `progress`, mục `ton_dong` → `pm_backlog`…), JSON lưu trong `data`/`snapshot` chỉ có khóa tiếng Anh (`docs/13`) |
| So với tuần trước | Khớp theo `ID` từng mục: Mới / Đã cập nhật (tiến độ, tình hình, kết quả, đã xử lý…) / Không đổi / đã bỏ. Thay cho "x/y dòng được giao đã cập nhật" (GĐ2 mới có giao việc) |
| Lũy kế năm | Tháng đã chốt từ tab `2_LuyKeNam`; tháng hiện tại lấy từ mục 1. Đường % chỉ vẽ tháng đã chốt |
| Tổng quan Xưởng | Chỉ cộng đội **đã gửi** (đã gửi / QĐ đã nhận); % tính lại từ tổng; nhịp đều theo ngày chốt sớm nhất, in ngày chốt từng đội |
| Hạn gửi | `core_settings` khóa `weekly.deadline` = T6 14:00 (Tạm, `11-…` #13); trễ ghi số phút |
| Chưa làm | Tự đồng bộ T6 14:00 (cần lịch chạy trên Vercel), email khi gửi (#14 Mở), Xuất ảnh PNG (đang dùng nút In), Tổ trực ca (#16 Mở) |
