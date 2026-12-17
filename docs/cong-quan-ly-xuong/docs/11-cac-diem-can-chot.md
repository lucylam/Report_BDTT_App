# 11 · Các điểm cần chốt

Trạng thái: **Mở** = chưa có câu trả lời; **Tạm** = đang chạy theo giả định trong mockup/seed; **Chốt** = đã có quyết định (ghi ngày).

| # | Nội dung | Ai chốt | Trạng thái | Đang dùng tạm / đề xuất |
|---|---|---|---|---|
| 1 | **Tên người tổng hợp báo cáo Xưởng** + form Excel báo cáo Xưởng (kèm 1 tuần số liệu) | QĐ | Mở | Mockup gán tạm anh Vinh; seed GĐ1 (`20261209001100`) gán vai trò `coordinator` (tổng hợp) tạm cho 001496 nếu chưa có ai. Cần form để khớp mẫu đội với báo cáo Xưởng |
| 2 | Ai duyệt kế hoạch của Quản đốc | QĐ | **Chốt 08/12/2026** | Quản đốc tự duyệt (ngoại lệ duy nhất của "không tự duyệt"), vẫn ghi nhật ký |
| 3 | Đề nghị đổi kế hoạch sau khi duyệt: đặt ở đâu khi đã bỏ tab "Của tôi" | Anh Vinh | Tạm (GĐ1, 09/12/2026) | Đã làm theo đề xuất: chọn ngày trên dòng của mình ở bảng đã duyệt → nút "Đề nghị đổi"; trưởng đơn vị/QĐ duyệt ở bảng hoặc màn Duyệt |
| 4 | Người duyệt cấp 1 của Tổ trực ca (4 Tổ trưởng TCĐK) | QĐ | **Chốt 08/12/2026** | Trịnh Thạnh Lợi (000103) |
| 5 | Phân kíp và lịch ca thật của Tổ trực ca | Tổ trưởng TCĐK | **Phân kíp: Chốt 17/12/2026** · Lịch ca: Tạm | Phân kíp thật (K1: 000099, 000467, 000327, 000935 · K2: 000100, 000328, 001083 · K3: 000097, 000472, 000952 · K4: 000103, 000471, 001303, 000473), migration `20261217020000`. Chu kỳ `N N Đ Đ – – – –` vẫn tạm (bảng `lv_shift_patterns`) |
| 6 | `xx` trong mã ghép `N.xx`, `P N.xx` là mã NV hay số khác | Tổ trưởng TCĐK | Mở | Mã NV (có thể bỏ số 0 đầu) |
| 7 | Mã cho ngày BDTT (cột BDTT trên phụ lục đang luôn 0) | Tổng hợp, đội | Mở | Thêm mã `BDTT` nếu cần đếm |
| 8 | NBL có trừ giờ nghỉ bù không; NBN/NBNB 1 ngày = 8 giờ đúng không | Tổng hợp, Nhân sự | Tạm | NBL không trừ; NBN/NBNB trừ 8 giờ |
| 9 | Bảng thông tin phép: dùng mẫu TBCH cho mọi đơn vị (HTĐK đang tách phép 2025/2026, "gồm 4 ngày đi đường") | QĐ, Tổng hợp | Tạm | Mẫu TBCH; "số ngày được nghỉ" đã gồm phép chuyển sang và ngày đi đường |
| 10 | Chức danh lệch giữa danh sách nhân sự và tờ trình (Nguyễn Cao Minh; mã 000171/000172; "Công nhân"/KTV) | Tổng hợp | Tạm | Theo danh sách nhân sự |
| 11 | Ngày lễ 2027 chính thức (lịch nghỉ Tết) | Tổng hợp | Chốt 17/12/2026 | Theo lịch chính thức (TB 11483/TB-BNV; Luật sửa đổi BLLĐ 21/11/2026): 01/01; 04–10/02 (Tết, gồm 2 ngày nghỉ bù); 16/04; 30/04, 01/05, bù 03/05; 27/07; 02–03/09; 24/11. Code tính (`lib/xuong/leave/vnHolidays.ts`); sửa thêm ở tab Quỹ phép (Tổng hợp/admin) |
| 12 | Hạn các bước kế hoạch tháng | QĐ | Tạm | Mở 20, điền 24, trưởng đơn vị duyệt 25, QĐ 27, xuất 28 (`core_settings` khóa `leave.deadlines`; giao diện chọn tháng mặc định theo ngày mở: `LEAVE_OPEN_DAY_DEFAULT`) |
| 13 | Giờ gửi báo cáo: Đội **T5 17:00**; Xưởng: tổng hợp trước T2 08:00, QĐ T2 09:00 | QĐ | **Chốt hạn đội 14/12/2026** (anh Vinh) | Báo cáo thật của 3 đội ký thứ Năm. Hạn đội ở `core_settings` khóa `weekly.deadline` (migration `20261214000100`; mặc định trong code `WEEKLY_DEADLINE_DEFAULT`). Hạn Xưởng vẫn Tạm |
| 14 | Danh sách cc email báo cáo đội; người nhận báo cáo Xưởng (GĐNM, cc) | QĐ | Mở | |
| 15 | Khu vực SCĐX của TBCH, TBHTĐK (Đo lường đã có từ báo cáo gốc) | 2 Đội trưởng | Tạm | Xem `05-…` mục 1 |
| 16 | Tổ trực ca có làm báo cáo tuần không | QĐ | Mở | Chưa làm. GĐ1T: danh sách đội ở `WEEKLY_TEAM_IDS` (`lib/xuong/weekly/template.ts`), thêm `tructa` khi chốt |
| 17 | Phần mềm quản lý WO của Nhà máy là gì, có xuất danh sách WO ra Excel không | Anh Vinh | Mở | Quyết định độ khó giai đoạn 2 |
| 18 | App nghỉ phép của công ty có xuất danh sách đơn không | Tổng hợp | Mở | Nếu có: tự đối chiếu kế hoạch ↔ đơn thực tế |
| 19 | Trưởng đơn vị có dùng màn tra cứu cho đơn vị mình không | QĐ | Tạm | Có, chỉ trong đơn vị |
| 20 | Email công việc của 55 người | Tổng hợp | Tạm | Không cần cho đăng nhập (giữ tài khoản BDTT, xem #21). Chỉ cần cho gửi email thông báo |
| 21 | Tên đăng nhập hiện tại của WebApp_BDTT có phân quyền gắn cứng theo tên không (cần thay bằng `core_role_assignments`) | Anh Vinh | **Chốt 08/12/2026** | Có gắn cứng (`vinhlpp`, `kiaq`, `guest`, `zone*`, `is_data_admin()`). Giữ đăng nhập BDTT; chuyển phân quyền BDTT sang `core_role_assignments` **sau giai đoạn 1**. Xem `12-khao-sat-webapp-bdtt.md` |
| 22 | Module mới đặt dưới đường dẫn nào trong WebApp_BDTT, dùng chung menu với BDTT hay tách cổng riêng | Anh Vinh | Tạm | `/xuong/...`, chung đăng nhập, menu Cổng Xưởng có mục BDTT |
| 23 | Ủy quyền Đội trưởng/Tổ trưởng TC; Tổ trưởng kíp sửa kế hoạch kíp mình | Anh Vinh | **Chốt 17/12/2026** | Người ủy quyền giữ quyền; Đội/Tổ trưởng chính thức, QĐ, admin tạo; 1 người/đơn vị, ≤ 30 ngày; thu hồi hết quyền từ hôm sau; Tổ trưởng kíp sửa khi bảng đang nhập/bị trả lại; Tổ trưởng kíp chưa ủy quyền (để sau). Xem docs/02 mục 3a |
