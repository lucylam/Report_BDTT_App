# 03 · Module Kế hoạch làm việc / nghỉ phép tháng

Thay Google Sheet + ký giấy bằng **bảng tháng người × ngày** trên web, duyệt 2 cấp, xuất **phụ lục tờ trình**, và cho QĐ **tra cứu** khi duyệt đơn trên app công ty.
**Không thay** app nghỉ phép của công ty và **không thay** tờ trình trên eOffice (web chỉ sinh phụ lục đính kèm).

Hành vi chuẩn: chạy `mockup/mockup_cong_quan_ly_xuong.html` → menu **Kế hoạch nghỉ phép**.

## 1. Bảng kế hoạch

Mỗi **đơn vị × tháng** có một bảng (`lv_plans`). Mỗi người trong đơn vị có một dòng (`lv_plan_rows`) với mảng mã theo ngày `cells[1..số ngày]` và ghi chú.

### 1.1 Tự điền sẵn khi mở bảng

| Người | Ngày làm việc (T2–T6) | T7, CN | Ngày lễ |
|---|---|---|---|
| Hành chính (HC) | `NM` | trống | `H` |
| Trực ca (có kíp) | Theo lịch ca của kíp (`N`, `Đ`, trống) | Theo lịch ca | Ngày nghỉ ca trùng lễ → `O/H`; ngày có ca → giữ ca |

Lịch ca hiện dùng trong mockup: chu kỳ 8 ngày `N N Đ Đ – – – –`, kíp k lệch `2k` ngày, mốc 01/01/2027. **Cần lịch ca thật** của Tổ trực ca (mục 5, `11-cac-diem-can-chot.md`).

### 1.2 Danh mục mã (`lv_codes`, cấu hình được)

| Mã | Gõ | Ý nghĩa | Cột tổng | Trừ quỹ | Vắng mặt |
|---|---|---|---|---|---|
| NM | NM | Làm việc tại Nhà máy | Ngày công hành chánh | — | |
| N | N | Ngày công ca ngày | Ca ngày | — | |
| Đ | D | Ngày công ca đêm | Ca đêm | — | |
| H | H | Nghỉ lễ | Nghỉ lễ | — | |
| O/H | OH | Nghỉ ca trùng vào ngày lễ | Nghỉ lễ | — | |
| NBL | NBL | Nghỉ bù lễ | Nghỉ lễ | — | ✓ |
| HT | HT | Ngày công học tập / hội thảo | HT/CT | — | ✓ |
| CT | CT | Ngày công tác | HT/CT | — | ✓ |
| VP | VP | Làm việc tại VP công ty | VP công ty | — | |
| ĐT | DT | Ngày công làm việc online | Trực điện thoại | — | |
| P | P | Nghỉ phép | Nghỉ phép | **1 ngày phép** | ✓ |
| ĐB | DB | Nghỉ đặc biệt | Nghỉ đặc biệt | — | ✓ |
| RO | RO | Nghỉ không lương | Nghỉ không lương | — | ✓ |
| NBN | NBN | Nghỉ bù ca | Nghỉ bù ca | **8 giờ nghỉ bù** | ✓ |
| NBNB | NBNB | Nghỉ bù nội bộ | Nghỉ bù nội bộ | **8 giờ nghỉ bù** | ✓ |
| ĐCN | DCN | Đổi ca ngày | Ca ngày | — | |
| ĐCĐ | DCD | Đổi ca đêm | Ca đêm | — | |

**Mã ghép trực thay** (lưu nguyên chuỗi trong ô, mã gốc quyết định cột tổng và quỹ):

| Mẫu | Nghĩa | Mã gốc | Ví dụ |
|---|---|---|---|
| `N.xx`, `Đ.xx` | Được điều trực ca ngày/đêm thay cho người trực ca nghỉ | N / Đ | `N.472` |
| `P N.xx`, `P Đ.xx` | Người trực ca nghỉ phép, xx trực thay | P | `P Đ.100` |
| `NBN N.xx`, `NBN Đ.xx` | Người trực ca nghỉ bù ca, xx trực thay | NBN | `NBN N.333` |

`xx` = mã NV người liên quan (có thể viết tắt bỏ số 0 đầu). Chuẩn hóa khi lưu: viết hoa, `D.` → `Đ.`, một khoảng trắng sau P/NBN.
Regex: `^(?:(P|NBN) )?([NĐ])\.([0-9A-Z]+)$`. **Cần chốt** `xx` là mã NV hay số thứ tự (mục 6, `11-cac-diem-can-chot.md`).

### 1.3 Cột tổng (thứ tự đúng phụ lục)

| Khóa | Tiêu đề phụ lục | Tiêu đề ngắn (bảng web) |
|---|---|---|
| HC | Ngày công hành chánh | HC |
| VP | Ngày công làm việc tại văn phòng Công ty | VP |
| CN | Ngày công ca ngày | Ca N |
| CĐ | Ngày công ca đêm | Ca Đ |
| HTCT | Ngày công hội thảo, học tập, công tác | HT/CT |
| TĐT | Ngày công trực điện điện thoại | Trực ĐT |
| P | Nghỉ phép | P |
| ĐB | Nghỉ đặc biệt | ĐB |
| NBN | Nghỉ bù ca | NBN |
| NBNB | Nghỉ bù nội bộ | NBNB |
| H | Nghỉ lễ | Lễ |
| RO | Nghỉ không lương | RO |
| BDTT | BDTT | BDTT |
| TOT | Tổng ngày công | Tổng |

`TOT = HC+VP+CN+CĐ+HTCT+TĐT+P+ĐB+NBN+NBNB+H` (không cộng RO, BDTT). Đã đối chiếu với tờ trình 12/2026: TBCH Hữu Văn Cưng HC 14 + ca ngày 5 + phép 6 = 25; HTĐK Võ Quang Minh HC 22 + ĐT 2 + phép 1 = 25.
**BDTT chưa có mã đếm** → luôn 0 cho đến khi chốt (mục 7, `11-cac-diem-can-chot.md`).
Trên bảng web chỉ hiện cột tổng **có số** trong đơn vị (luôn hiện HC, P, Tổng); phụ lục luôn đủ 14 cột.

## 2. Quỹ phép và giờ nghỉ bù

| Trường (`lv_balances`, người × năm) | Ý nghĩa | Ai nhập |
|---|---|---|
| `entitled_days` | Số ngày phép được nghỉ trong năm, **gồm phép năm trước chuyển sang và ngày đi đường** | Tổng hợp, đầu năm |
| `start_month` | Tháng bắt đầu dùng web (ví dụ 2027-03) | Tổng hợp |
| `opening_days` | Ngày phép còn lại tính đến **hết tháng trước `start_month`** | Tổng hợp, một lần |
| `opening_comp_hours` | Giờ nghỉ bù còn lại tính đến hết tháng trước `start_month` | Tổng hợp, một lần |
| `lv_balance_adjustments` | Cộng/trừ: giờ nghỉ bù phát sinh trong tháng, điều chỉnh phép | Tổng hợp, có lý do |

Công thức cho tháng `m` (chỉ tính các bảng **đã duyệt** của các tháng trước `m`):
- `Phép còn lại đến hết tháng m-1 = opening_days − Σ P(start_month..m-1) + Σ điều chỉnh phép(< m)`
- `Giờ NB còn lại đến hết tháng m-1 = opening_comp_hours − 8 × Σ (NBN+NBNB)(start_month..m-1) + Σ điều chỉnh giờ(< m)`
- `Phép đăng ký tháng m = số ô có mã gốc P`
- `Phép còn lại đến hết tháng m = còn lại đến hết m-1 − đăng ký tháng m`
- `Phép đã nghỉ (năm) = entitled_days − phép còn lại đến hết tháng m`

Web tự tính nên phát hiện sai trong tờ trình HTĐK 12/2026: Phan Trung Kiên (ghi 20, đúng 19), Nguyễn Mạnh Quỳnh (ghi 19, đúng 16).

## 3. Kiểm tra tự động

| Kiểm tra | Mức | Xử lý |
|---|---|---|
| Phép đăng ký > phép còn lại | Lỗi | Tô đỏ ô, **chặn duyệt** |
| Giờ nghỉ bù > giờ còn lại | Lỗi | Tô đỏ ô, **chặn duyệt** |
| Có P hoặc ĐB (kể cả mã ghép) mà ghi chú trống | Nhắc | Đánh dấu ô ghi chú |
| Người HC có ngày làm việc (T2–T6, không lễ) bị để trống | Nhắc | Chỉ ô trống đầu tiên |
| Mã không có trong danh mục và không khớp mẫu ghép | Lỗi khi nhập | Không cho lưu, báo "Không có mã …" |

**Không** có cảnh báo số người vắng theo ngày (đã bỏ).

## 4. Nhập nhanh như Excel (điều kiện sống còn)

Mục tiêu: **≤ 1 phút/người/tháng**, nghiệm thu bằng bấm giờ.

| Thao tác | Hành vi |
|---|---|
| Chọn ô rồi gõ mã + Enter | Gán mã. Gõ không dấu được (`D` → Đ, `DB` → ĐB). Danh sách gợi ý hiện khi gõ, Enter chọn dòng đang sáng |
| Gõ mã ghép | Cho phép gõ `.`, số, khoảng trắng trong ô đang sửa: `n.472` ↵ → `N.472` |
| Kéo chuột / Shift + mũi tên | Chọn vùng, gõ một lần gán cả vùng |
| Mũi tên, Tab, Enter | Di chuyển như Excel |
| Ctrl+C / Ctrl+V | Chép/dán vùng, dán từ Excel/Google Sheet (TSV) |
| Kéo ô vuông xanh góc vùng chọn | Chép (fill) sang các ô kéo tới |
| Delete | Trả ô về giá trị mặc định (mục 1.1) |
| Ctrl+Z / Ctrl+Y | Hoàn tác / làm lại (trong phiên) |
| Bấm mã trên thanh mã | Gán cho vùng đang chọn (dùng được trên máy tính bảng) |
| Ô "Lý do, nơi nghỉ" | **Nhiều dòng** (Enter xuống dòng), tự giãn; có ở đầu bảng (của tôi) và cột cuối mỗi dòng, hai chỗ đồng bộ |

Giao diện:
- **Dòng của người đang đăng nhập tô nổi**: nền xanh lá nhạt, viền trên dưới, vạch đậm đầu dòng, tên màu xanh.
- Cột T7, CN, ngày lễ tô màu; tiêu đề ngày có thứ.
- Ô có thay đổi chưa lưu có chấm xanh; lưu tự động (debounce ≤ 1 giây) và báo "Đã lưu".
- CBCNV chỉ sửa được dòng mình; dòng khác chỉ xem.
- Tháng đầu: nhập thẳng từ Google Sheet đang dùng (WebApp_BDTT đã đọc được Google Sheet) hoặc dán.

## 5. Trạng thái và quy trình

| Trạng thái (`lv_plans.status`) | Ý nghĩa | Ai sửa ô |
|---|---|---|
| `draft` | Đang nhập | CBCNV (dòng mình), trưởng đơn vị (cả bảng) |
| `pending` | Trưởng đơn vị đã duyệt, chờ QĐ | Trưởng đơn vị (đến khi QĐ duyệt), QĐ |
| `approved` | QĐ đã duyệt → khóa | Không ai (chỉ qua đề nghị đổi hoặc QĐ mở lại) |
| `returned` | Bị trả lại (có lý do) | Như `draft` |

| Bước | Ai | Hạn (đề xuất, cần chốt) | Trạng thái |
|---|---|---|---|
| 1. Tạo bảng tháng sau, điền sẵn, báo mọi CBCNV | Hệ thống | Ngày 20 | `draft` |
| 2. CBCNV điền dòng mình, bấm **Xác nhận đã điền**; nhắc người chưa xác nhận 1 ngày trước hạn | CBCNV | Ngày 24 | `draft` |
| 3. Trưởng đơn vị rà, sửa, **Duyệt** (bị chặn nếu còn lỗi) | Đội/Tổ trưởng | Ngày 25 | `pending` |
| 4. QĐ **Duyệt** hoặc **Trả lại** (bắt buộc lý do). `nvx`: QĐ duyệt thẳng từ `draft` | QĐ | Ngày 27 | `approved` / `returned` |
| 5. Xuất **phụ lục PDF**, nhập số tờ trình, đính kèm tờ trình eOffice | Trưởng đơn vị / Tổng hợp | Ngày 28 | `approved` |
| 6. Trong tháng: **Đề nghị đổi** → trưởng đơn vị hoặc QĐ duyệt → ô đổi, ghi lịch sử | CBCNV → trưởng đơn vị/QĐ | Bất kỳ | `approved` |

Ai duyệt cấp 1, cấp 2, trả lại, mở lại, lúc nào, lý do: ghi `core_approvals` (`docs/13` mục 3), bảng `lv_plans` chỉ giữ `status` và `memo_no` (số tờ trình).

**Đề nghị đổi** (`lv_change_requests`): CBCNV chọn ngày trên dòng mình ở bảng đã duyệt → chọn mã mới → lý do → gửi. Khi duyệt: ô đổi sang mã mới, ô được đánh dấu "đã điều chỉnh", số phép tính lại, nhật ký ghi cũ → mới.

> **Đổi 16/12/2026 (anh Vinh):**
> - Gọi đúng chức danh: Tổ Trực ca → **Tổ trưởng TC**, các Đội → **Đội trưởng** (thay chữ "trưởng đơn vị" trên giao diện; vai trò `unit_head` giữ nguyên).
> - **Quản đốc không cần "Xác nhận đã điền"** dòng của mình; dòng QĐ không tính vào số đã xác nhận.
> - **QĐ duyệt kèm nhận xét** (không bắt buộc) hoặc **trả lại kèm lý do** (bắt buộc). Nhận xét lưu ở `core_approvals.reason`; người gửi duyệt cấp 1 và Đội/Tổ trưởng của đơn vị nhận thông báo chuông (`app_notifications`, module `xuong`) kèm kết quả và nhận xét. Không đổi schema.

## 6. Màn Duyệt

Danh sách đơn vị của tháng: trạng thái, số người đã xác nhận / tổng, số lỗi, số nhắc, người duyệt cấp 1 và giờ. Bấm vào đơn vị → mở bảng. Có danh sách **đề nghị đổi** chờ duyệt.

## 7. Tra cứu khi duyệt trên app công ty

> **Đổi 16/12/2026 (anh Vinh):** bỏ tab "Tra cứu khi duyệt" khỏi trang Nghỉ phép; API `/api/xuong/nghi-phep/tra-cuu` và `LeaveLookupTab` vẫn giữ để bật lại khi cần. Tab "Danh mục & quỹ phép" đổi tên thành **Quỹ phép** (vẫn chứa mã, ngày lễ).

Màn cho QĐ (và trưởng đơn vị trong phạm vi), tối ưu điện thoại, **≤ 10 giây** từ mở đến thấy kết quả:
1. Gõ tên hoặc mã (không dấu được) → chọn người.
2. Chọn ngày (mặc định hôm nay) hoặc khoảng ngày.
3. Kết quả: **Có trong kế hoạch** (mã P/ĐB/…) · **Đã điều chỉnh ngày …** · **Không có trong kế hoạch, kế hoạch ghi "NM"**; kèm số phép còn lại, lý do/nơi nghỉ đã khai.
4. Nút **Ghi nhận đột xuất** (`lv_adhoc_logs`) → thống kê số lần nghỉ ngoài kế hoạch theo người/đơn vị.

## 8. Phụ lục tờ trình

Mẫu chi tiết: `04-phu-luc-to-trinh.md`. Trên web: tab **Phụ lục tờ trình** → chọn đơn vị → ô **Đính kèm tờ trình số** → **Xuất PDF** (A4 ngang) và **Sao chép (dán Excel)**.

## 9. Cấu hình

`lv_codes` (thêm/bớt/đổi màu không sửa code), `lv_holidays` (theo năm), `lv_shift_patterns` (lịch ca theo kíp), quỹ phép (`lv_balances`, `lv_balance_adjustments`), hạn các bước (`core_settings`).

## 10. Ghi chú triển khai GĐ1 (09/12/2026)

| Điểm | Cách làm |
|---|---|
| Đường dẫn | `/xuong/nghi-phep?tab=bang\|duyet\|tra-cuu\|phu-luc\|danh-muc&thang=yyyy-mm&donVi=…`; API `/api/xuong/nghi-phep/*` |
| Tạo bảng tháng | Tự tạo khi mở bảng (tháng trước … 2 tháng tới), điền sẵn theo mục 1.4; chưa có lịch tự động/nhắc |
| Lưu | Tự lưu sau 0,7 giây; ghi qua server sau khi kiểm quyền; mỗi ô đổi ghi `core_audit_log`. Người sửa dòng của mình thì mất xác nhận |
| Trưởng đơn vị sửa | Sửa mọi dòng của đơn vị khi bảng chưa được QĐ duyệt |
| Mở lại bảng đã duyệt | QĐ, bắt buộc lý do → về **Đang nhập**, phải duyệt lại 2 cấp |
| Chưa có quỹ phép năm | Chỉ **nhắc**, không chặn duyệt (Tổng hợp nhập quỹ ở tab Quỹ phép, dán từ Excel) |
| Đề nghị đổi được duyệt | Ghi vào ô, đánh dấu ô "đã điều chỉnh"; chặn duyệt nếu làm vượt phép/giờ nghỉ bù |
| Nhật ký trong bảng | Trưởng đơn vị, QĐ xem; chỉ hiện ai làm gì lúc nào, không hiện nội dung ghi chú |
