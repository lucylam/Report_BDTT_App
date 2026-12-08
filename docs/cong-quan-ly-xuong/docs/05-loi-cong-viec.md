# 05 · Lõi Công việc (`cv_*`)

Một **công việc** là một bản ghi duy nhất, sống từ lúc tạo đến lúc đóng, qua nhiều tuần.
Báo cáo tuần Đội, báo cáo Xưởng, KHMT, dự án… **đọc** từ đây, không chép dữ liệu.

## 1. Loại công việc (`kind`) ↔ mục báo cáo tuần

| `kind` | Mục báo cáo | Trường riêng (`detail` jsonb) | Theo dõi % | Đóng khi |
|---|---|---|---|---|
| `bddk_ton` | 3. Tồn đọng BDĐK | `thang` (MM/YYYY), `wo` (nhiều WO/tagname), `ly_do` (danh mục), `huong` | Không (có `closed`) | Đánh dấu "Đã xử lý" |
| `scdx` | 4. Sửa chữa đột xuất | `tag`, `wo`, `noi_dung`, `khu_vuc`, `bat_dau`, `ket_thuc`, `ket_qua` (Đạt/Chưa đạt/Theo dõi/Đang xử lý) | Có | 100% và kết quả Đạt |
| `phat_sinh` | 5. Công việc phát sinh | `hang_muc`, `wo`, `noi_dung`, `bat_dau`, `ket_thuc` | Có | 100% |
| `khac` | 5b. Công việc khác | `loai` (Họp/Học tập/Hội nghị/Khác), `noi_dung`, `bat_dau`, `ket_thuc` | Có | Hết ngày kết thúc (không sống qua tuần) |
| `khmt` | 6. KHMT | `muc` (danh mục KHMT), `yeu_cau`, `ke_hoach`, `tich_luy`, `don_vi`, `thuong_xuyen` | **Tự tính** = tích lũy ÷ kế hoạch, cho > 100% | Cuối năm |
| `du_an` | 7. Dự án, cải tiến, cải tạo, BDTT | `loai` (Dự án dài hạn/Cải tiến/Cải tạo/Dịch vụ/Chuẩn bị BDTT/Tổng kết BDTT/Khác), `ten`, `moc`, ảnh | Có | 100% |
| `chuyen_nganh` | 8. Hệ thống chuyên ngành của đội | `nhom` (theo đội), `loai` (Tồn đọng/Phát sinh), `thiet_bi`, `wo`, `tinh_trang`, `ngay`, `giai_phap`, `du_kien`, `mua_sam` | Có | 100% |
| `tuan_toi` | 9. Kế hoạch tuần tới | `noi_dung`, `phu_trach`, `thoi_gian`, `lap_lai` (hằng tuần) | Không | Sau tuần đó (trừ `lap_lai`) |

Trường chung (`cv_tasks`): `id`, `org_unit_id`, `kind`, `title` (tự sinh từ detail để tìm kiếm), `assignee_id`, `created_by`, `progress` (0–100+), `status_text` (tình hình hiện tại, nhiều dòng), `state` (`mo`/`xong`/`huy`), `done_at`, `report_to_xuong` (đưa lên báo cáo Xưởng), `khmt_item_id`, `source` (`web`/`gsheet`/`wo_import`), `external_ref` (số WO hoặc ID dòng sheet), `image_paths`, `created_at`, `updated_at`.

Danh mục theo đội (cấu hình `core_settings`):
- Khu vực SCĐX: Đo lường `DK-ACS, DK-AMLL, DK-BENT, DK-NHIET, DK-HC, DK-BODAM, DK-CCTV`; HTĐK `DCS, ESD, PLC, F&G, PCCC, Mạng`; Chấp hành `NH3, Urê, NPK, Phụ trợ, Cảng` (**cần đội xác nhận**).
- Chuyên ngành: HTĐK "Tồn đọng thiết bị F&G và PCCC" (nhóm: Hệ thống PCCC, Hệ thống F&G); Chấp hành "Hệ thống quan trắc (EMS)" (nhóm: Quan trắc EMS); Đo lường: không có.
- Lý do tồn đọng: Chờ vật tư · Chờ outage / dừng máy · Thiết bị đang vận hành · Chờ hướng dẫn / giải pháp · Thiếu nhân lực · Chờ dịch vụ ngoài · Khác.
- Danh mục KHMT: CAM · Đào tạo nội bộ · Đào tạo bên ngoài · Giáo trình / tài liệu đào tạo · Hội thảo chuyên môn · Hướng dẫn bảo dưỡng (HDBD) · Chương trình STOP · Chia sẻ văn hoá / quy trình · Trụ cột AM · Sáng kiến cải tiến.

## 2. Cập nhật và lịch sử

- Mỗi lần ai đó đổi `progress`, `status_text`, `ket_qua` hoặc trạng thái → ghi một dòng `cv_task_updates` (ai, lúc nào, giá trị mới). Bản ghi `cv_tasks` luôn là **giá trị hiện tại**.
- "Tuần trước" của một việc = dòng `cv_task_updates` cuối cùng **trước** mốc chốt tuần trước.
- Trạng thái hiển thị trong tuần:

| Nhãn | Điều kiện |
|---|---|
| Mới | Tạo sau mốc chốt tuần trước |
| Đã cập nhật | Có cập nhật sau mốc chốt tuần trước |
| Không thay đổi | Không có cập nhật nào sau mốc chốt tuần trước (người được giao có thể bấm "Không đổi" để xác nhận) |
| Xong tuần trước | Đóng trước mốc chốt tuần này, sau mốc chốt tuần trước → **hiện thêm 1 tuần rồi ẩn** |
| Lặp lại | `tuan_toi` có `lap_lai` |

## 3. Nguồn dữ liệu

| Nguồn | Khi nào | Cách khớp |
|---|---|---|
| `web` | Giao việc / thêm dòng trên web | — |
| `gsheet` | Giai đoạn chuyển tiếp (`06-…` mục 6) | Cột `ID` trong sheet = `external_ref`. Sheet là nguồn chính: web chỉ đọc, ghi đè khi đồng bộ |
| `wo_import` | Giai đoạn 2: file WO xuất từ phần mềm bảo dưỡng | `external_ref` = số WO; WO mới → tạo việc, WO đổi trạng thái → cập nhật; số BDĐK tháng tự đếm |

## 4. Quyền

| Thao tác | Ai |
|---|---|
| Tạo, giao, sửa nội dung, xóa (chưa có cập nhật) | Trưởng đơn vị, QĐ |
| Cập nhật %, tình hình, kết quả, ảnh, "Không đổi" | Người được giao, trưởng đơn vị |
| Đánh dấu "đưa lên Xưởng" | Trưởng đơn vị |
| Xem | Mọi người trong đơn vị; QĐ, Tổng hợp: toàn Xưởng |

## 5. Màn hình

| Màn | Người dùng | Nội dung |
|---|---|---|
| **Việc của tôi** | CBCNV | Danh sách việc được giao chưa đóng, sắp theo "chưa cập nhật tuần này" trước. Mỗi việc: nút nhanh 25/50/75/90/100%, ô tình hình, nút "Không đổi". Mục tiêu **≤ 30 giây/việc**, dùng tốt trên điện thoại |
| **Việc của đội** | Trưởng đơn vị | Bảng theo mục 3–9, lọc theo người, khu vực, trạng thái; giao việc, thêm dòng như Excel |
| **Chi tiết việc** | Tất cả | Thông tin, lịch sử cập nhật, ảnh, bình luận |

Mockup hiện tại có các hành vi này trong module **Báo cáo tuần** (tab "Việc của tôi", chế độ "Chỉnh sửa" của báo cáo đội). Khi làm thật, tách thành module **Công việc** dùng lõi này, báo cáo tuần chỉ đọc.

## 6. Ảnh

Thu nhỏ trên trình duyệt (cạnh dài ≤ 1280 px để lưu, bản xem ≤ 480 px, JPEG 0,8) rồi lưu Supabase Storage (bucket riêng, đọc qua URL ký có thời hạn). Không lưu ảnh dạng base64 trong bảng.
