# 07 · Báo cáo tuần Xưởng gửi GĐNM

Báo cáo Xưởng **tự gộp** từ báo cáo đội đã gửi. Người tổng hợp rà, chỉnh câu chữ; QĐ nhận xét, duyệt; hệ thống gửi GĐNM.
Lợi ích chính của cả phần báo cáo tuần: **người tổng hợp không còn gõ/copy lại số của đội**.

Hành vi chuẩn: mockup → **Báo cáo tuần** → tab **Báo cáo Xưởng** (đăng nhập thử như Quách Kía hoặc người tổng hợp).

> **Chờ đầu vào:** form Excel báo cáo tuần Xưởng hiện tại + 1 tuần có số liệu, và tên người tổng hợp. Bảng mục 1 dưới đây theo đặc tả v1; khi có form phải đối chiếu từng chỉ tiêu và bổ sung chỉ tiêu còn thiếu vào mẫu đội (`06-…`).

## 1. Cấu trúc và cách gộp

| # | Mục | Cách lấy |
|---|---|---|
| 1 | BDĐK trong tháng: theo tuần, KH, TH, %, chưa thực hiện, ngày làm việc còn lại | Cộng mục 1 của 3 đội; % tính lại từ tổng (không lấy trung bình %) |
| 2 | Lũy kế năm BDĐK | Cộng 3 đội theo tháng |
| 3 | Tồn đọng BDĐK: "Còn N mục BDĐK tồn đọng, trong đó: …" | Gom mục 3 của đội theo lý do; câu tự sinh, người tổng hợp sửa được |
| 4 | SCĐX trong tuần: tổng, Đạt / Chưa đạt / Theo dõi, %, xu hướng 4–6 tuần | Cộng số SCĐX tuần của 3 đội |
| 5 | Lũy kế năm SCĐX, tồn đọng | Cộng theo tháng |
| 6 | Hạng mục xử lý chưa đạt: nguyên nhân, nội dung xử lý, kết quả | Công việc `scdx` có kết quả "Chưa đạt" của 3 đội |
| 7 | Cải tiến / cải tạo / dịch vụ / dự án | Công việc `du_an` có "đưa lên Xưởng"; đề xuất của đội có "Lên Xưởng" |
| 8 | Nhận xét của QĐ | QĐ nhập |

## 2. Dashboard Xưởng

1. Dải tiêu đề + câu kết luận ("BDĐK Xưởng tháng 12 đạt …%, …") + dòng phụ (số đội đã gửi, SCĐX chưa đạt, tồn đọng).
2. Thẻ số: BDĐK Xưởng (bullet, nhịp đều) · SCĐX đạt tuần · Chưa đạt · Tồn đọng (mục, quá 1 tháng) · Đội đã gửi x/3.
3. Dải 3 đội: mỗi đội một thẻ nhỏ (BDĐK %, trạng thái gửi, giờ gửi/trễ), bấm → báo cáo đội.
4. Cần chú ý (bấm → dòng trong báo cáo đội): đội chưa gửi, SCĐX chưa đạt, tồn lâu (tối đa 3 + 1 dòng gộp), đề xuất lên Xưởng.
5. BDĐK theo tuần (cột) · tồn đọng theo lý do · lũy kế năm · SCĐX năm.
6. Bảng hạng mục chưa đạt · danh sách việc lên Xưởng.

## 3. Trạng thái và quy trình

| Trạng thái (`wr_workshop_reports.status`) | Ý nghĩa |
|---|---|
| `draft` | Tự tạo khi có đội đầu tiên gửi; cập nhật khi đội gửi/gửi lại |
| `pending` | Người tổng hợp đã rà, chờ QĐ |
| `approved` | QĐ duyệt → **snapshot**, gửi email GĐNM |

| Bước | Ai | Thời điểm (đề xuất, cần chốt) |
|---|---|---|
| 1. Đủ 3 đội gửi → báo người tổng hợp | Hệ thống | T6 16:00 |
| 2. Rà số, sửa câu mục 3, 6, 7 → chuyển QĐ | Người tổng hợp | Trước T2 08:00 |
| 3. Nhận xét, duyệt hoặc trả lại người tổng hợp | QĐ | T2 09:00 |
| 4. Gửi email GĐNM (+cc) kèm link và ảnh PNG; lưu bản | Hệ thống | Ngay sau bước 3 |

Kiểm tra trước khi gửi:
- Thiếu đội: vẫn gửi được, báo cáo ghi "Đội X chưa nộp".
- **Tổng Xưởng = tổng 3 đội** (tính từ cùng dữ liệu nên luôn khớp; kiểm lại khi tạo snapshot).
- In ngày chốt số của từng đội.

Báo cáo đã gửi là bản lưu trữ: đội sửa số sau đó không làm đổi bản đã gửi.


### Bản xuất dashboard cấp Xưởng (18/12/2026)
Phạm vi theo mẫu Xưởng: BDĐK theo tuần trong tháng và lũy kế năm, ghi chú tồn đọng BDĐK, SCĐX trong tuần và lũy kế năm, danh sách SCĐX chưa đạt, dự án/kiến nghị cần báo cáo lên Xưởng. Chỉ tổng hợp báo cáo đã gửi. Số SCĐX lũy kế tính từ báo cáo tuần có đủ số liệu, công bố phạm vi dữ liệu và để trống tháng chưa có báo cáo; không lấy số từ ảnh mẫu.
- Bản xuất có đúng bốn khối biểu đồ và bốn mục chi tiết theo mẫu. Tồn đọng BDĐK nằm trong khối BDĐK tháng. SCĐX tuần dùng biểu đồ tròn và biểu đồ so sánh theo tuần. Hai biểu đồ lũy kế dùng cột đôi, đường tỷ lệ và số liệu dưới trục tháng. PNG trình bày liền mạch khi kích thước cho phép. PDF lặp tiêu đề bảng khi sang trang.
- Lịch sử 2026 đến hết tuần 50 lấy từ file Excel tổng Xưởng. Số liệu tổng được lưu theo đơn vị `xdk` và hiển thị với nhãn “Lịch sử từ Excel”. SCĐX của các tuần sau mốc này cộng từ báo cáo đội đã gửi. Tuần thiếu dữ liệu hoặc chỉ tiêu thiếu trong Excel để trống.
- Nhập tuần tập trung vào các mục làm nguồn cho dashboard. Nhận xét và các loại công việc lịch sử vẫn lưu trong các báo cáo cũ.
- Cấu hình server `BDTT_WEEKLY_DASHBOARD_APPROVER_ID` cấp quyền xem, chỉnh nội dung và duyệt cuối riêng báo cáo tuần cấp Xưởng cho mã nhân sự được chỉ định.
