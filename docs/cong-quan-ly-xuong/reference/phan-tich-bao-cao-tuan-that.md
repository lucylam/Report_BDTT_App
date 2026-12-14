# Phân tích 3 file báo cáo tuần thật (09/12/2026)

File: TB đo tuần 49 (.xlsx), TBCH tuần 48 (.xlsx), TBHTĐK tuần 49 (.xls).

## 1. Luồng dữ liệu hiện tại

| Bước | TB đo | TBCH | TBHTĐK |
|---|---|---|---|
| Sổ năm | 1 file/năm, **1 sheet/tuần** (`01`…`49`) | 1 file, sheet `T47`, `T48` | 1 file/năm, sheet `Tuần 52`…`Tuần 49` |
| Lập tuần mới | Chép sheet tuần trước, sửa | Như TB đo | Như TB đo |
| Số BDĐK | Sheet `BDĐK`: KH/TH theo tháng × khu vực (Công nghệ, NPK) × chuyên môn (MALL, BEN-TT, HCSC) + WO từng tuần | Sheet `Data`: KH/TH 12 tháng + WO từng tuần | Sheet `BDĐK`: nhập tháng, tuần, **ngày làm việc còn lại gõ tay (20)**; KH/TH 12 tháng; WO từng tuần |
| SCĐX | Sheet `SCĐX`: sổ cả năm (≈220 dòng), mã chuyên môn DK-AMLL, DK-BENT…; đếm theo tuần | Trong sheet tuần | Trong sheet tuần |
| Phụ lục KHMT | Ngay trong sheet tuần (mục 4–10) | Sheet `PL1_CAM`…`PL6_SKCT`, `TPM-AM tag`, `TĐ` | `Sheet1-3` (đào tạo, hội thảo, giáo trình) |
| Trang trình Quản đốc | `Báo cáo tổng` (bố cục sẵn để chụp/in) | `BC CHUNG` | `BC` |
| Gửi | Thứ **Năm** (ngày ký 03/12, 26/11) | Thứ Năm | Thứ Năm |

Người tổng hợp Xưởng hiện phải mở 3 file, 3 bố cục khác nhau.

## 2. Mục báo cáo từng đội so với mẫu 10 mục (docs/06)

| Mẫu web | TB đo | TBCH | TBHTĐK |
|---|---|---|---|
| 1 BDĐK tháng | Mục 1: theo chuyên môn, **còn dòng tháng trước** (T11 chưa xong) | Mục I: theo 4 tổ (ĐB-XH, VAN-JB, PHÂN TÍCH, NPK) | Mục I: 1 dòng |
| 2 Lũy kế năm | Sheet BDĐK | Sheet Data | Sheet BDĐK |
| 3 Tồn đọng BDĐK | Lý do **gộp theo tháng** (văn bản), không liệt kê từng WO | Không có riêng | Không có riêng |
| 4 SCĐX | Mục 3 | Mục II.1 | Mục V |
| 5 Phát sinh | Mục 12 | Mục II.2 | Mục III |
| 5b Khác | Lẫn trong 12 | — | Mục IV (trực ca, nghỉ phép, ATVSLĐ…) |
| 6 KHMT | Mục 4–10 (đào tạo, giáo trình, hội thảo, sáng kiến, **thẻ an toàn theo người**, hướng dẫn, phương án) | Mục III (9 việc, chi tiết ở PL) | Mục II (10 việc) |
| 7 Dự án/BDTT | Mục 2 (BDTT: số hạng mục × xưởng, ĐNTĐ, PA, 25 bước chuẩn bị), 11 dài hạn | Mục IV, V (việc nhiều bước con) | Lẫn trong IV (F&G, robot) |
| 8 Chuyên ngành | — | Mục VI Quan trắc (EMS) + sheet TĐ | Sheet BC: PCCC, F&G (đúng mẫu 8) |
| 9 Tuần tới | Mục 14 | Mục VIII | Mục VI |
| 10 Đề xuất | Mục 13 | Mục VII | (trong BC) |

## 3. Chỗ mẫu/bộ đọc GĐ1T không khớp dữ liệu thật

| # | Thực tế | Bộ đọc hiện tại | Mức |
|---|---|---|---|
| 1 | `Phụ trách` ghi **tên người, tên tổ** ("Tổ PT-NPK", "Đội TBCH", nhiều tên xuống dòng) | Bắt mã NV → **lỗi chặn** | Chặn |
| 2 | Không có ID cố định; STT đánh lại mỗi tuần | ID bắt buộc → lỗi chặn | Chặn |
| 3 | Một việc **nhiều dòng con** (STT trống ở dòng sau, vd. 04AT-5001 có 10 bước) | Mỗi dòng phải có ID | Chặn |
| 4 | Mức độ hoàn thành là **phân số 0–1**; xong = `1` | `1` bị hiểu là **1%** (0<x<1 mới đổi) | Sai số |
| 5 | **Không đội nào ghi kết quả Đạt/Chưa đạt/Theo dõi** cho SCĐX; số tổng SCĐX không gõ | Bắt buộc `scdx_tong/dat/chua_dat/theo_doi` gõ tay + kiểm tổng | Chặn, và trái quy tắc "tổng do code tính" |
| 6 | Ngày lẫn kiểu: `13/04/2026`, ngày Excel, `26112026`, `N/A`, `BDCH`, "Hàng tuần", "Trước dừng máy 1 tuần"; nhiều ngày **bị Excel đảo tháng/ngày** (`2026-02-12` thật ra là 02/12) | Chỉ cảnh báo, không nhận `ddmmyyyy` | Cảnh báo nhiều |
| 7 | Ô lỗi Excel `#DIV/0!`, `#REF!`, `#N/A` | Báo "% không phải số" | Chặn |
| 8 | Lý do tồn đọng là **đoạn văn dài** | Ép theo danh mục → lỗi | Chặn |
| 9 | BDĐK chia theo tổ/chuyên môn, có dòng tháng trước | Chỉ 1 cặp KH/TH | Thiếu |
| 10 | TBHTĐK dùng **.xls** | Chỉ nhận .xlsx | Chặn |
| 11 | Gửi **thứ Năm** | Hạn tạm T6 14:00 (docs/11 #13) | Cần chốt |

## 4. Đề xuất

**Hướng chọn (đề xuất): giữ mẫu chung 10 tab, nhưng cột theo đúng bảng các đội đang gõ**, để đội **dán thẳng** bảng từ sheet tuần sang (không gõ lại):

| Sửa | Chi tiết |
|---|---|
| Cột chung mọi tab việc | `STT`, `Hạng mục`, `WO`, `Nội dung`, `Bắt đầu`, `Hạn`, `Mức độ hoàn thành`, `Tình hình`, `Phụ trách`, `Ghi chú` (đúng tên cột đội đang dùng) |
| ID | Không bắt buộc. Có thì dùng; trống thì web tự khớp tuần trước theo `Hạng mục + WO` |
| Dòng con | STT trống → gộp vào việc phía trên làm bước con |
| Phụ trách | Chữ tự do; web thử khớp tên NV, không khớp thì chỉ cảnh báo |
| Mức độ | Nhận 0–1, 0–100, "66%" |
| SCĐX | Web tự đếm từ dòng: xong (=100%) / đang làm / quá hạn; bỏ 4 ô gõ tay |
| BDĐK | Tab `1_BDDK`: tháng, tổ/chuyên môn, KH, TH, lý do; web cộng tổng, giữ dòng tháng trước |
| Ngày | Nhận `dd/mm/yyyy`, `ddmmyyyy`, ngày Excel; chữ (N/A, Hàng tuần) giữ nguyên, không cảnh báo; nghi đảo ngày/tháng → cảnh báo |
| Ô lỗi Excel | Coi như trống + cảnh báo |
| File | Nhận .xls và .xlsx |

Phương án khác: web **đọc thẳng sheet tuần hiện tại** của từng đội (dò tiêu đề mục). Không đổi gì cho đội, nhưng 3 bố cục khác nhau, đổi tiêu đề là gãy; không khuyến nghị.

## 5. Cần anh quyết

| Điểm | Đề xuất |
|---|---|
| Hướng mẫu sheet | Mẫu chung, cột theo bảng đội đang dùng (mục 4) |
| SCĐX "đạt" | Bỏ khái niệm Đạt/Chưa đạt gõ tay; % SCĐX = hoàn thành/tổng, tự tính |
| Hạn gửi | Đổi tạm thành **T5 17:00** (theo ngày ký thực tế) |
| Lịch sử tuần cũ | Sau khi chạy ổn, nhập lại 49 tuần cũ từ file năm (tùy chọn) |

## 6. Kết quả (09/12/2026)

Anh Vinh chọn "Cột theo bảng đội đang dùng". Đã làm theo mục 4 (trừ hạn gửi T5, còn chờ chốt). Quy tắc đọc: `docs/06-bao-cao-tuan-doi.md` mục 6.
