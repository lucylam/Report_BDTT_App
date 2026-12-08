# 04 · Phụ lục tờ trình (PDF)

Phụ lục là **file đính kèm** tờ trình "kế hoạch làm việc, nghỉ phép, nghỉ bù, trực ca" mà mỗi đơn vị lập trên **eOffice** hằng tháng. Trang 1 (Kính gửi, căn cứ, chữ ký, số định danh) **vẫn làm trên eOffice**; web chỉ sinh phụ lục.

Mẫu gốc: `reference/to-trinh-goc/` (TBCH 12/TTr-TBCH, HTĐK 13/TTr-TBHTĐK, tháng 12/2026).
Bản web xuất thử, cùng dữ liệu: `reference/phu-luc-tu-web/`. Code tham chiếu: hàm `annexDoc()` trong mockup.

## 1. Khổ giấy và bố cục

| Thuộc tính | Giá trị |
|---|---|
| Khổ | **A4 ngang**, lề 7 mm trên/dưới, 6 mm trái/phải (`@page{size:A4 landscape;margin:7mm 6mm}`) |
| Số trang | **1 trang** với đơn vị ≤ 14 người. Đơn vị đông hơn: bảng chính trang 1, phần dưới sang trang 2 (không cắt ngang bảng ký hiệu) |
| Font | Times New Roman; bảng chính 7 pt; tiêu đề cột dọc 6–6,6 pt; bảng dưới 6,2–6,8 pt |
| Màu | In màu nền (`print-color-adjust: exact`) |
| Chữ ký | **Không có** khung ký (duyệt nằm trên eOffice) |
| Chưa duyệt | Góc phải trên có dấu **"BẢN NHÁP · CHƯA DUYỆT"** khi trưởng đơn vị chưa duyệt |
| Tên file | `Phụ lục kế hoạch làm việc <VIẾT TẮT> <MM>-<YYYY>.pdf` |

Thứ tự từ trên xuống:
1. Tiêu đề (đậm, giữa, 11,5 pt): `PHỤ LỤC: BẢNG KẾ HOẠCH LÀM VIỆC/NGHỈ PHÉP/NGHỈ BÙ VÀ TRỰC CA TĂNG CƯỜNG THÁNG MM/YYYY`. Riêng Tổ trực ca bỏ chữ "TĂNG CƯỜNG".
2. Dòng phụ (đậm, giữa): `(Đính kèm tờ trình số 12/TTr-TBCH)`. Lấy từ `lv_plans.to_trinh_no`; trống thì in `……/TTr-<VIẾT TẮT>`.
3. **Bảng chính.**
4. Hàng dưới, chia 2 bên: trái là **Ký hiệu chấm công** (rộng 64 mm), phải là **Thông tin số ngày phép/giờ nghỉ bù**.

## 2. Bảng chính

| Cột | Rộng | Nội dung |
|---|---|---|
| Stt | 5 mm | 1, 2, … |
| Mã Nhân viên | 9,5 mm | `000126` |
| Họ và tên | 23,5 mm | Canh trái, không xuống dòng |
| Chức danh công việc | 12,5 mm | "Kỹ thuật viên" in thành **KTV** |
| Chế độ làm việc (ca/kíp) | 8,5 mm | `HC` hoặc `Kíp n` |
| Ngày 01 … 28–31 | Phần còn lại ÷ số ngày (≈ 4,9 mm) | Mã của ô |
| 14 cột tổng | 5 mm mỗi cột | Theo thứ tự ở `03-…` mục 1.3; in **0** khi bằng 0 |
| Ghi chú | 6 mm | Trống (ghi chú nằm ở bảng dưới) |

Tiêu đề 3 hàng:
- Hàng 1: 5 cột đầu (gộp 3 hàng) · `Các ngày trong tháng M` (gộp ngang các cột ngày) · 14 cột tổng + Ghi chú (gộp 3 hàng, **chữ dọc** xoay 180°, tối đa 2 dòng).
- Hàng 2: số ngày `01`, `02`, …
- Hàng 3: thứ, **chữ dọc**: `thứ 2` … `thứ 7`, `chủ nhật`.

Tô màu:

| Đối tượng | Màu |
|---|---|
| Cột T7, CN (cả tiêu đề và ô) | Nền xanh nhạt `#dce6f2` |
| Cột ngày lễ | Nền hồng nhạt `#fbe0e6` |
| P, ĐB, RO, NBN, NBNB | Nền chuyển xanh `#eef3fb → #5b84c4`, chữ đỏ đậm `#e00000` |
| VP | Nền chuyển xanh đậm `#e8eef8 → #3f66a8`, chữ đỏ đậm |
| ĐT | Nền chuyển xám `#f3f3f3 → #7a7a7a`, chữ đỏ đậm |
| CT | Nền chuyển vàng `#fffbe6 → #f3d27a`, chữ đỏ đậm |
| ĐCN, ĐCĐ | Nền chuyển cam `#fde6d2 → #e9792e`, chữ đen đậm |
| N | Nền vàng nhạt `#fdf2c4` |
| Đ | Nền tím nhạt `#e6e3f7` |
| H | Chữ đỏ đậm |
| Mã ghép (`P N.xx`, …) | Màu theo mã gốc, chữ 5 pt |

## 3. Bảng "Ký hiệu chấm công"

Tiêu đề gạch chân "Ký hiệu chấm công:", 20 dòng, 2 cột (ý nghĩa | mã có màu như bảng chính):
NM, N, Đ, H, O/H, NBL, HT, CT, VP, ĐT, P, ĐB, RO, NBN, NBNB, ĐCN, ĐCĐ, rồi 3 dòng mã ghép:
"Điều trực ca ngày/đêm cho nhân sự trực ca nghỉ phép" `N/Đ.xx` · "Nhân sự trực ca nghỉ phép ca ngày/đêm và điều nhân sự trực thay" `P N/Đ.xx` · "Nhân sự trực ca nghỉ bù ca ngày/đêm và điều nhân sự trực thay" `NBN N/Đ.xx`.
Bảng sinh từ `lv_codes` (theo `sort`) + 3 dòng cố định.

## 4. Bảng "Thông tin số ngày phép/giờ nghỉ bù"

Theo mẫu **TBCH** (thống nhất cho mọi đơn vị). Hàng tiêu đề nền vàng `#fff2cc`: `THÔNG TIN SỐ NGÀY PHÉP/GIỜ NGHỈ BÙ`.

| Nhóm | Cột | Công thức (`03-…` mục 2) | Màu |
|---|---|---|---|
| | Stt · Mã NV · Họ và tên · Chức danh | | |
| Số ngày phép được nghỉ | Năm YYYY | `phep_duoc_nghi` | nền xám `#eee`, số xanh đậm |
| Tích lũy số ngày phép/giờ nghỉ bù còn lại tính đến hết tháng M-1 | Ngày phép · Giờ nghỉ bù | còn lại đến hết M-1 | nền xám; giờ chữ đỏ |
| Số ngày ĐK nghỉ/giờ nghỉ bù trong tháng M | Ngày phép · Giờ nghỉ bù | đăng ký tháng M | |
| Số ngày phép/giờ nghỉ bù YYYY đã nghỉ và còn lại đến hết tháng M | Ngày phép đã nghỉ · Ngày phép còn lại · Giờ nghỉ bù còn lại | | nền xanh lá `#e2efda`; đã nghỉ và giờ chữ đỏ, còn lại chữ xanh |
| | Ghi chú | Nội dung "Lý do, nơi nghỉ" giữ xuống dòng. Trống và không nghỉ → `- Không có kế hoạch nghỉ phép` | |

Số in 1 chữ số thập phân (`22.0`, `0.5`). Tháng 1: "hết tháng 12" (năm trước).

## 5. Xuất file

- **Web:** tài liệu HTML độc lập (CSS ở mục 1–4) hiển thị trong `iframe` để xem trước đúng như in; nút **Xuất PDF** gọi `iframe.contentWindow.print()` → người dùng chọn "Lưu dưới dạng PDF".
- **Bản thật (khuyến nghị):** thêm route server sinh PDF từ cùng HTML (Playwright/Chromium trên Vercel hoặc dịch vụ PDF) để có file tải thẳng và lưu vào `core_files` khi QĐ duyệt.
- **Sao chép (dán Excel):** TSV gồm các cột của bảng chính và ghi chú; xuống dòng trong ghi chú đổi thành `; `.

## 6. Nghiệm thu

| Hạng mục | Đạt khi |
|---|---|
| Bố cục | Đặt cạnh bản eOffice tháng 12/2026 của TBCH và HTĐK: đủ cột, đúng thứ tự, đúng tiêu đề |
| Số liệu | 14 cột tổng và bảng thông tin phép khớp 100% với tờ trình gốc (trừ 2 dòng HTĐK có sai số gốc) |
| Trang | Đơn vị 14 người in vừa 1 trang A4 ngang |
| Chấp nhận | QĐ đồng ý dùng làm phụ lục đính kèm tờ trình |
