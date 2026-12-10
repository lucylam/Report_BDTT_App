# 01 · Rà soát đặc tả v1 (04/12/2026) → v2 (08/12/2026)

Đặc tả v1: "Đặc tả giai đoạn 1: Nghỉ phép & Báo cáo tuần Đội/Xưởng" (Claude Docs, 04/12/2026).
Bộ tài liệu này (v2) **thay thế v1**. Bảng dưới ghi điểm nào giữ, điểm nào đổi và lý do, để không ai phải đọc lại v1.

## 1. Thay đổi về định hướng

| # | v1 | v2 | Lý do |
|---|---|---|---|
| 1 | Báo cáo tuần là module nhập liệu riêng, mỗi tuần chép dòng chưa xong sang tuần sau | Báo cáo tuần là **góc nhìn** của lõi **Công việc** (`cv_tasks`). Công việc tồn tại liên tục, tuần chỉ là **mốc chốt** (snapshot) | Mục tiêu dài hạn: giao việc trên web → CBCNV tự cập nhật → báo cáo Đội, Xưởng, KHMT tự sinh. Không còn file riêng |
| 2 | Báo cáo Đội giảm ≥ 50% thời gian của Đội trưởng | Lợi ích chính là **bỏ bước gõ lại của người tổng hợp Xưởng** và dữ liệu dùng chung. Đội trưởng không mất thêm thời gian | Phản biện của anh Vinh: Đội trưởng đã dùng Google Sheet và file Excel cũ, tiết kiệm phía Đội trưởng nhỏ |
| 3 | Nhập báo cáo tuần trên web từ giai đoạn 1 | **Giai đoạn chuyển tiếp:** đội điền **mẫu Google Sheet chung**, web đọc vào. Nhập trên web chỉ bắt buộc khi lõi Công việc chạy | Tránh thêm một lớp nhập liệu khi chưa có giao việc trên web |
| 4 | Thứ tự: nghỉ phép → báo cáo đội → báo cáo Xưởng | Nghỉ phép → **lõi Công việc (1 đội thí điểm)** → báo cáo Xưởng tự gộp → KHMT → module khác | Xem `00-tong-quan.md` |

## 2. Kế hoạch nghỉ phép

| # | Mục v1 | v2 | Nguồn chốt |
|---|---|---|---|
| 1 | Danh mục mã thiếu sau NBN, nghỉ lễ = **NL** | Đủ **17 mã** theo bảng ký hiệu trong tờ trình. Nghỉ lễ = **H**. Thêm RO, NBN, NBNB, ĐCN, ĐCĐ và **mã ghép trực thay** `N.xx`, `Đ.xx`, `P N.xx`, `NBN Đ.xx` | Tờ trình 12/TTr-TBCH, 13/TTr-TBHTĐK tháng 12/2026 |
| 2 | Cột tổng 7 cột | **14 cột** đúng phụ lục: HC, VP, ca ngày, ca đêm, HT/CT, trực điện thoại, phép, ĐB, nghỉ bù ca, nghỉ bù nội bộ, lễ, không lương, BDTT, tổng ngày công | Phụ lục tờ trình |
| 3 | NBL trừ giờ nghỉ bù | **NBL không trừ quỹ** (tính vào cột Nghỉ lễ). **NBN, NBNB trừ giờ nghỉ bù** (8 giờ/ngày) | Bảng ký hiệu có cả NBL, NBN, NBNB → cần xác nhận lại với nhân sự (mục 11, `11-cac-diem-can-chot.md`) |
| 4 | Cảnh báo ngày vắng ≥ ngưỡng X | **Bỏ hẳn** (không cảnh báo, không cấu hình ngưỡng) | Anh Vinh: "không cần warning cái này" |
| 5 | Màn "Kế hoạch của tôi" dạng lịch trên điện thoại | **Bỏ**. Trên bảng tháng, **dòng của người đang đăng nhập được tô nổi**. Giao diện điện thoại làm riêng ở giai đoạn sau | Anh Vinh |
| 6 | Đề nghị đổi kế hoạch trong tháng (nằm trong màn "Của tôi") | **Giữ nghiệp vụ, đổi chỗ**: bấm ô trên dòng của mình ở bảng đã duyệt → "Đề nghị đổi" | Đề xuất, cần chốt (mục 3, `11-cac-diem-can-chot.md`) |
| 7 | Ghi chú: lý do, nơi nghỉ (một dòng) | **Nhiều dòng** (Enter xuống dòng), ô lớn. Gợi ý mẫu: `- Lý do: …` / `- Nơi nghỉ phép: …` | Anh Vinh, mẫu TBCH |
| 8 | Phụ lục PDF "đúng mẫu hiện tại", in dòng "đã duyệt lúc…" | Mẫu chi tiết trong `04-phu-luc-to-trinh.md`: A4 ngang, 1 trang, **không khung ký**, có "Đính kèm tờ trình số …", có bảng ký hiệu và bảng thông tin phép/giờ nghỉ bù. Dấu **BẢN NHÁP** khi chưa duyệt | Tờ trình là văn bản eOffice; phụ lục chỉ là file đính kèm |
| 9 | Quỹ phép: tổng hợp nhập đầu năm | Quỹ = **số được nghỉ trong năm (gồm phép năm trước chuyển sang và ngày đi đường)** + số dư mở đầu khi bắt đầu dùng web + điều chỉnh. Số còn lại theo tháng tự tính | Bảng thông tin phép của TBCH; HTĐK tách phép 2025/2026 → thống nhất theo TBCH |
| 10 | Danh sách CBCNV "chính thức" (chưa có) | Đã có **55 người** từ `Danh_sách_Xưởng_Điều_khiển.xlsx` (mã, họ tên, chức danh, đơn vị) | File nhân sự |
| 11 | Ô chọn người hiện vai trò hệ thống | Hiện **chức danh thật** (Đội trưởng, Tổ trưởng, Kỹ sư, Kỹ thuật viên, Cán sự, Quản đốc) | Anh Vinh |
| 12 | Màn Duyệt có "Ngày vắng ≥ ngưỡng" | Bỏ cột này | Theo mục 4 |

## 3. Báo cáo tuần Đội

| # | Mục v1 | v2 | Nguồn chốt |
|---|---|---|---|
| 1 | Giữ đúng mục và bố cục của từng đội | **Một mẫu chung 10 mục** cho 3 đội (mục 8 đổi tên theo đội) | Bảng so sánh 3 dashboard, anh Vinh đồng ý "các điểm lưu ý xem như đã thống nhất" |
| 2 | Mục 7 = mục riêng, mục 8 = dự án | **Mục 7 = dự án, cải tiến, cải tạo, BDTT** (có ảnh); **mục 8 = hệ thống chuyên ngành** (HTĐK: F&G/PCCC; Chấp hành: EMS; Đo lường: không có) | Mẫu chung |
| 3 | — | Thêm **mục 5b: công việc khác** (họp, học tập, hội nghị), không chép sang tuần sau | Báo cáo Đo lường |
| 4 | "Ngày còn lại" | **Ngày làm việc còn lại**: T2–T6, trừ ngày lễ, tính từ sau ngày chốt đến hết tháng | Mẫu chung |
| 5 | % KHMT nhập tay | **% = tích lũy ÷ kế hoạch**, tự tính, **cho phép > 100%**. Mục làm thường xuyên ghi "Thường xuyên", không tính % | Lỗi 95/60 hiện 100%, 0/6 hiện 100% trong báo cáo gốc |
| 6 | Xuất PDF đúng bố cục | **Bỏ bản in, xuất ảnh PNG** dashboard | Anh Vinh: "bỏ xuất bản in, cho phép xuất ảnh" |
| 7 | Báo cáo dạng bảng | **Dashboard** cho người quản lý: dòng kết luận, thẻ số chính, biểu đồ bullet có vạch nhịp đều, danh sách "Cần chú ý" bấm được | Anh Vinh: "thiếu điểm nhấn", "chưa đủ bắt mắt", "chữ hơi nhỏ" |
| 8 | Mục 3 "tồn đọng BDĐK" đếm theo WO | Đếm theo **mục** (một dòng có thể gồm nhiều WO) | Nội dung thật của Đo lường |
| 9 | — | Thêm **ảnh** cho mục 7 (thu nhỏ ≤ 480 px trước khi lưu) | Báo cáo Đo lường có ảnh |
| 10 | — | SCĐX có **kết quả** (Đạt / Chưa đạt / Theo dõi / Đang xử lý) và **khu vực**; Đo lường có thống kê SCĐX lũy kế theo khu vực | Báo cáo gốc |

## 4. Báo cáo Xưởng

| # | Mục v1 | v2 |
|---|---|---|
| 1 | Người tổng hợp chưa rõ | Là **một người khác** (không phải anh Vinh), hiện gom dữ liệu từ Đội/Tổ trưởng rồi gõ lại vào form Excel Xưởng. **Cần tên và form Excel Xưởng** |
| 2 | Gửi email kèm PDF cho GĐNM | Gửi email **kèm link** (+ ảnh PNG nếu cần). Nội dung lưu thành **bản chốt** không đổi |
| 3 | 8 mục theo mẫu hiện tại | Giữ 8 mục; chờ form Excel Xưởng để khớp từng chỉ tiêu |

## 5. Dữ liệu và kỹ thuật

| # | v1 | v2 |
|---|---|---|
| 1 | `wr_items` (dòng báo cáo theo tuần) | Thay bằng `cv_tasks` + `cv_task_updates` (lịch sử) + `wr_reports.snapshot` |
| 2 | `lv_plan_cells` mỗi ô một dòng | `lv_plan_rows.cells text[]` (một dòng/người/tháng) — ghi nhanh, nguyên khối; lịch sử qua `core_audit_log` |
| 3 | `lv_balances` có tồn đầu kỳ | Thêm `lv_balance_adjustments` (cộng/trừ giờ nghỉ bù, điều chỉnh phép) và tháng bắt đầu dùng web |
| 4 | RLS bật, ghi qua API server | **Giữ nguyên.** Thêm hàm SQL kiểm phạm vi dùng chung |

## 6. Giữ nguyên từ v1
- Hai lớp nghiệp vụ nghỉ phép: kế hoạch tháng trên web; nghỉ thực tế vẫn đăng ký trên app công ty; QĐ tra cứu khi duyệt.
- Duyệt 2 cấp (Đội/Tổ trưởng → QĐ), bảng Nhân viên Xưởng QĐ duyệt thẳng.
- Nhập nhanh như Excel: gõ mã, kéo chọn, mũi tên, dán từ Excel/Google Sheet, kéo ô vuông góc để chép.
- Kiểm tra tự động: phép vượt quỹ, nghỉ bù vượt giờ, thiếu lý do, ô ngày làm việc trống.
- Không lưu CCCD, ngày sinh, địa chỉ. Quản trị chỉnh được cấu hình nhưng không xem dữ liệu nhạy cảm.
- Không tự duyệt đơn của mình (ngoại lệ: Quản đốc tự duyệt kế hoạch nghỉ phép của mình, xem `02-…` mục 4); mọi duyệt, trả lại, sửa sau khi khóa đều ghi nhật ký.
- Báo cáo đã gửi là bản lưu trữ: sửa số sau đó không đổi bản đã gửi.
- Phương án lùi: giữ Google Sheet làm nơi nhập, web đồng bộ về để duyệt, xuất phụ lục, tra cứu.
