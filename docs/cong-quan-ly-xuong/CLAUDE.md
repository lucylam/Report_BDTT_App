# CLAUDE.md · Cổng quản lý Xưởng Điều khiển (trên WebApp_BDTT)

Quy tắc riêng của Cổng Xưởng. Áp dụng cùng rule gốc của agent. Chỉ đọc các mục liên quan đến việc đang làm.

## Bối cảnh
- Người dùng: Xưởng Điều khiển, PVCFC, 55 người, 5 đơn vị. Chủ dự án: anh Lâm Phùng Phước Vinh.
- Ngôn ngữ giao diện, thông báo lỗi, commit message: **tiếng Việt**. Mã nguồn (tên biến, hàm): tiếng Anh hoặc không dấu theo quy ước repo.
- Phong cách anh Vinh muốn: **ngắn, ít chữ thừa, ưu tiên bảng**. Báo cáo kết quả công việc cũng vậy.
- Múi giờ `Asia/Ho_Chi_Minh`. Tuần theo **ISO** (thứ Hai đầu tuần). Định dạng ngày `dd/mm/yyyy`, số thập phân dấu `,` trên giao diện (phụ lục in `22.0` theo mẫu tờ trình).

## Xây trên nền WebApp_BDTT (quan trọng)
Cổng quản lý Xưởng **không phải app mới**: nó được xây **bên trong project WebApp_BDTT đang chạy thật** (module BDTT). Mọi thay đổi là **bổ sung**, không làm hỏng BDTT.

| Chủ đề | Quy tắc |
|---|---|
| Chức năng BDTT hiện có | Giữ nguyên hành vi. Trước khi merge: chạy test hiện có của repo + mở thử các trang BDTT chính trên bản preview |
| Dùng chung | Cùng Supabase project, cùng Vercel project, cùng biến môi trường, cùng Supabase Auth, cùng kết nối Google Sheets. **Không** tạo project/dịch vụ mới |
| Giao diện | Dùng layout, điều hướng, component, theme **đang có trong repo**. Mockup quy định **hành vi và bố cục**, không bắt chép CSS. Nếu theme repo khác mockup → theo repo, báo anh Vinh chỗ khác biệt |
| Đường dẫn | Module mới đặt dưới nhánh route riêng (đề xuất `/xuong/...`, ví dụ `/xuong/nghi-phep`, `/xuong/cong-viec`, `/xuong/bao-cao-tuan`); kiểm tra không trùng route BDTT |
| Bảng dữ liệu | Bảng mới theo `docs/13-quy-uoc-du-lieu.md`: tên tiếng Anh, tiền tố `core_`, `lv_`, `wr_`, `task_`, đủ cột chuẩn, duyệt ghi `core_approvals`. Kiểm tra trùng tên với bảng BDTT và bảng `core_*` của kế hoạch tái cấu trúc; **không đổi/xóa bảng BDTT** |
| Migration | Theo đúng cách repo đang quản lý migration (Supabase CLI hay SQL thủ công); đánh số lại file trong `supabase/migrations` cho khớp thứ tự của repo |
| Người dùng | Tài khoản BDTT hiện có **nối vào** `core_employees` theo mã NV/email, không tạo tài khoản trùng. Quyền gắn cứng theo tên (nếu có) chuyển dần sang `core_role_assignments`, giữ tương thích cho BDTT trong lúc chuyển |
| BDTT về sau | Giai đoạn 5: dữ liệu BDTT (chuẩn bị, tổng kết) sinh **công việc** trong `task_items` (loại `projects`, nhóm "Chuẩn bị/Tổng kết BDTT") thay vì nhập tay ở báo cáo tuần |

## Tra cứu khi cần
- Kiến trúc/lộ trình: docs/00, thay đổi so với v1: docs/01. Nghiệp vụ: đọc đúng tài liệu của module (02 nền tảng, 03–04 nghỉ phép, 05 công việc, 06–07 báo cáo).
- Schema và migration: `docs/13-quy-uoc-du-lieu.md` (quy ước tên, cột chuẩn, duyệt chung: **bắt buộc** cho mọi bảng mới) + `docs/08-du-lieu-supabase.md`. Schema thật: `supabase/migrations/2026120900*_xuong_*.sql` của repo; SQL trong `docs/cong-quan-ly-xuong/supabase/migrations/` là bản thiết kế gốc, tên cũ.
- UI: docs/09 và đoạn mockup tương ứng. Tìm theo màn hình, không đọc toàn bộ HTML nếu không cần.
- Quyết định nghiệp vụ: docs/11. Điểm mở có ảnh hưởng phải hỏi anh Vinh, điểm tạm dùng giả định đã ghi.
- Chỉ khảo sát toàn cảnh khi làm kiến trúc, tích hợp lớn hoặc cần xác minh phụ thuộc. Khi đổi schema, đối chiếu bảng/hàm liên quan và xin duyệt migration. Giữ tương thích quyền BDTT nếu chuyển sang core_role_assignments.

## Quy tắc bắt buộc
| Chủ đề | Quy tắc |
|---|---|
| Bí mật | **Không commit** `.env.local`, `bdtt-sheet-api-*.json`, khóa service role. Không in khóa ra log. Kiểm `.gitignore` trước commit |
| Riêng tư | **Không lưu** CCCD, ngày sinh, địa chỉ nhà. Admin chỉnh cấu hình nhưng **không đọc** nội dung nghiệp vụ (ghi chú nơi nghỉ, báo cáo, nhật ký) |
| Ghi dữ liệu | Chỉ qua route server dùng service role **sau khi** kiểm quyền trong một module phân quyền dùng chung (ma trận `docs/02` mục 4). Client không ghi thẳng Supabase |
| RLS | Bật trên **mọi** bảng mới. Không thêm policy ghi cho `authenticated` |
| Nhật ký | Mọi duyệt, trả lại, mở khóa, sửa sau khóa, sửa ô kế hoạch → `core_audit_log` (cũ → mới) |
| Số liệu | %, cột tổng, quỹ phép, ngày làm việc còn lại **tính bằng code/hàm SQL**, không nhập tay, không lưu số "còn lại" |
| Migration | Chỉ thêm, không xóa bảng/cột có dữ liệu. Mỗi thay đổi schema một file migration mới, có thể chạy lại trên DB trống |
| Dữ liệu thật | Không chạy migration/seed lên production khi chưa có **backup đã thử khôi phục** và anh Vinh đồng ý |
| Phạm vi | Làm đúng giai đoạn đang làm. Không tự thêm module, thư viện lớn hay dịch vụ trả phí khi chưa hỏi |

## Tốc độ nhập là yêu cầu chức năng
- Bảng kế hoạch tháng phải thao tác như Excel (`docs/03` mục 4): gõ mã, kéo chọn, mũi tên, Ctrl+C/V từ Excel, kéo ô góc để fill, Delete về mặc định, Ctrl+Z/Y, lưu tự động. Nghiệm thu bằng bấm giờ **≤ 1 phút/người/tháng**.
- "Việc của tôi": **≤ 30 giây/việc** trên điện thoại.
- Lưới lớn (14 người × 31 ngày): render một lần, cập nhật ô cục bộ, không render lại cả bảng mỗi phím.

## Kiểm thử theo phạm vi
- Unit test: `lv_sums`/cột tổng, quỹ phép (`lv_balance_at`), mã ghép, ngày làm việc còn lại, % KHMT, nhịp đều.
- Dữ liệu chuẩn để so: `supabase/test/test_data_12-2026.sql` + `checks.sql` (tờ trình thật tháng 12/2026 của TBCH, TBHTĐK). Phụ lục PDF phải khớp `reference/phu-luc-tu-web/` và mẫu gốc `reference/to-trinh-goc/`.
- E2E (Playwright): điền → trưởng đơn vị duyệt → QĐ duyệt → xuất phụ lục; CBCNV không sửa được dòng người khác; gửi báo cáo đội → QĐ nhận/trả lại → báo cáo Xưởng.
- Khi sửa UI, mở trang bị ảnh hưởng trên kích thước phù hợp (kiểm tra desktop và 390 px nếu thay đổi responsive). Chụp ảnh khi cần đối chiếu hoặc nghiệm thu. Khi sửa logic/quyền, chạy test liên quan. Trước merge/release giữ kiểm tra hồi quy và kiểm tra BDTT trên preview theo quy tắc gốc.

## Cách báo cáo với anh Vinh
- Đầu mỗi việc: 1 câu sẽ làm gì. Cuối việc: bảng ngắn **đã làm / chưa làm / cần anh quyết**.
- Chỉ hỏi khi quyết định còn mở hoặc ảnh hưởng đáng kể đến nghiệp vụ, dữ liệu, bảo mật hay phạm vi. Chi tiết nhỏ theo code hiện tại.
- Khi đổi quyết định nghiệp vụ hoặc kiến trúc so với tài liệu, cập nhật đúng mục trong docs/ cùng commit.
