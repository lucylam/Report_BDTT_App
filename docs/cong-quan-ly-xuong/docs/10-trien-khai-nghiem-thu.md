# 10 · Triển khai và nghiệm thu

## 1. Lịch (đề xuất; Tết Nguyên đán 2027 lùi các mốc sau theo lịch nghỉ thực tế)

| Giai đoạn | Thời gian | Việc | Phối hợp | Kết quả |
|---|---|---|---|---|
| **0. Nền tảng** | 08/12 – 24/12/2026 | Khảo sát WebApp_BDTT (route, bảng, quyền, migration); chốt các điểm ở `11-…`; backup thủ công (`pg_dump`) + thử khôi phục (gói Free, chưa nâng); chạy migration `0001`, seed 55 người; đăng nhập; module phân quyền; nhật ký | QĐ, 4 trưởng đơn vị | Mọi người đăng nhập được, đúng đơn vị và quyền |
| **1a. Nghỉ phép: xây** | 21/12/2026 – 15/01/2027 | Màn 2–6 (`09-…`), kiểm tra tự động, phụ lục PDF, nhập quỹ phép | Tổng hợp (quỹ phép) | Bản thử trên Vercel preview |
| **1b. Nghỉ phép: thí điểm** | 15/01 – 31/01/2027 | Kế hoạch **tháng 02** cho Nhân viên Xưởng + 1 đội, song song Google Sheet | QĐ, 1 Đội trưởng | Bấm giờ, góp ý |
| **1c. Nghỉ phép: toàn Xưởng** | 15/02 – 28/02/2027 | Kế hoạch **tháng 03** cho 5 đơn vị; bỏ Google Sheet nếu đạt | Mọi CBCNV | Phụ lục tờ trình tháng 03 xuất từ web |
| **1T. Báo cáo tuần chuyển tiếp** | 04/01 – 26/02/2027 | Chốt mẫu Google Sheet chung (họp 3 Đội trưởng + người tổng hợp); bộ đọc sheet; dashboard đội, Xưởng; lưu lịch sử | 3 Đội trưởng, người tổng hợp | Người tổng hợp lấy báo cáo Xưởng từ web, không gõ lại |
| **2. Lõi Công việc: thí điểm** | 01/03 – 30/04/2027 | Giao việc, Việc của tôi, báo cáo đội tự sinh; nhập file WO (nếu xuất được) | 1 đội thí điểm | Đội thí điểm bỏ Google Sheet nội bộ |
| **3. Mở rộng + báo cáo Xưởng tự gộp** | 05/2027 | 3 đội trên lõi; email GĐNM từ web | 3 đội, Tổng hợp, QĐ | Gửi GĐNM từ web 4 tuần liên tiếp |
| **4. KHMT** | Quý III/2027 | Mục tiêu năm gắn công việc | Các đội | % KHMT tự tính |

## 2. Đo mốc trước khi làm (để có căn cứ)

Đo **trước** giai đoạn 1b và 1T, ghi vào bảng, đo lại sau 4 tuần dùng web.

| Đo | Ai | Cách |
|---|---|---|
| Thời gian điền kế hoạch tháng | 5 CBCNV | Bấm giờ trên Google Sheet hiện tại |
| Thời gian lập phụ lục + tính số phép | Trưởng đơn vị / Tổng hợp | Tự ghi |
| Thời gian làm báo cáo tuần đội | 3 Đội trưởng | Tự ghi 2 tuần |
| **Thời gian gom + gõ lại báo cáo Xưởng** | **Người tổng hợp** | Tự ghi 2 tuần (chỉ số chính chứng minh lợi ích) |
| Số lỗi số liệu phát hiện | Người tổng hợp, QĐ | Đếm |

## 3. Tiêu chí nghiệm thu

| Hạng mục | Đạt khi |
|---|---|
| Điền kế hoạch tháng | ≤ 1 phút/người (trung bình 5 người bấm giờ) |
| Phụ lục PDF | Đúng mẫu `04-…`; 1 trang A4 ngang với đơn vị ≤ 14 người; QĐ chấp nhận đính kèm tờ trình |
| Số phép còn lại | Khớp số tính tay 100% người tháng thí điểm (`test/checks.sql` là bộ kiểm đầu tiên) |
| Tra cứu khi duyệt | ≤ 10 giây từ mở app đến thấy kết quả, trên điện thoại (tab đã bỏ 16/12/2026 theo anh Vinh; tiêu chí tạm không áp) |
| Báo cáo đội | Đội trưởng **không mất thêm** thời gian so với mốc; số tự tính khớp |
| Báo cáo Xưởng | Người tổng hợp **không gõ lại** số của đội; thời gian giảm ≥ 50% so với mốc; tổng Xưởng = tổng 3 đội |
| Việc của tôi | Cập nhật 1 việc ≤ 30 giây trên điện thoại |
| Không ảnh hưởng BDTT | Các trang và chức năng BDTT hiện có chạy như cũ trên bản preview trước mỗi lần đưa lên production |
| Phân quyền | CBCNV không sửa được dòng người khác; bảng đã duyệt bị khóa; admin không đọc được nội dung nghiệp vụ; mọi sửa có nhật ký |
| An toàn dữ liệu | Trước mỗi migration production: có bản `pg_dump` và đã thử khôi phục đạt; dữ liệu BDTT 2026 còn nguyên sau migration. Backup tự động hằng ngày khi nâng gói |
| Kiểm thử tự động | Unit test cho cột tổng, quỹ phép, mã ghép, ngày làm việc còn lại, % KHMT; e2e (Playwright) cho: điền → duyệt 2 cấp → xuất phụ lục; gửi báo cáo đội → nhận → báo cáo Xưởng |

### Nghiệm thu chuyển dữ liệu FI, 15–16/12/2026

| Kiểm tra trên BDTT production | Kết quả |
|---|---|
| Schema | Version `20261215135703` đã có trong lịch sử migration |
| Đối chiếu tổng quát bằng `05_verify.sql` | 12/12 đạt, gồm 192 sáng kiến, 55 quyền, 23 bộ đếm mã, 24 đánh giá tháng và 574 dòng nhật ký |
| Ảnh | 95 dòng FI khớp 95 đối tượng trong bucket riêng tư. Kích thước và MD5 của cả 95 ảnh khớp bản sao lưu |
| Ma trận KHMT 2026 | Khớp 48 ô của 4 tổ trên cả SQL và hàm dựng ma trận của ứng dụng |
| Dọn dữ liệu tạm | Đã chạy `06_cleanup.sql` sau đối chiếu và xác nhận schema `fi_stage` đã được gỡ |

**Phần B.** Ngày 16/12/2026 đã áp dụng lên production 3 migration `20261216010504_fi_periods`, `20261216010606_fi_write`, `20261216010630_fi_monthly_allocation` (theo lựa chọn của anh Vinh) và bật `app_modules.is_active` cho FI để thử trên preview. Bản sao lưu và hai script nạp staging chứa dữ liệu nội bộ nằm ngoài lịch sử Git.

**Tài liệu đính kèm.** Migration `20261216021539_fi_documents` cho phép `fi_sk_images.stage = 'document'` và thêm định dạng PDF, Word, Excel, PowerPoint cho bucket `fi-images` (giữ giới hạn 10 MB/tệp). Đã thử trên bản khôi phục production, áp lên production ngày 16/12/2026 theo đồng ý của anh Vinh.

Tác vụ `GET /api/cron/fi-completion` nhận Bearer `CRON_SECRET`, kiểm tra ngày tại Xưởng và thu hồi ảnh chờ dọn. Lịch chạy khai báo trong `vercel.json` (Vercel Schedules, tên `fi-completion`, 00:15 giờ Việt Nam hằng ngày). Route chỉ chạy khi biến `CRON_SECRET` (chuỗi ngẫu nhiên ≥ 16 ký tự) đã đặt trên Vercel Production; thiếu biến thì trả 403 và không làm gì.

Kiểm thử cục bộ dùng nhân sự và sáng kiến giả. PostgreSQL đã chạy luồng tạo nháp, gửi, duyệt, nhập đánh giá, chốt phân bổ và từ chối sửa kỳ đã khóa. 12 lượt đăng ký song song nhận 12 mã riêng. Playwright đã chạy luồng đăng ký kèm ảnh, duyệt và gán tháng trên desktop và màn hình 390 px với API giả lập. Nghiệm thu của người dùng cần thực hiện trên môi trường FI đã bật đủ API và Storage.

## 4. Phương án lùi

- Nghỉ phép: trong thí điểm giữ Google Sheet. Nếu không đạt tốc độ: Google Sheet làm nơi nhập, web đồng bộ về để duyệt, xuất phụ lục, tra cứu.
- Báo cáo tuần: giai đoạn 1T vốn đã giữ Google Sheet; lõi Công việc chỉ thay khi đội thí điểm tự thấy nhanh hơn.
