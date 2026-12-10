# Bộ tài liệu dự án: Cổng quản lý Xưởng Điều khiển

Phiên bản v2 · 08/12/2026 · thay đặc tả v1 (04/12/2026).

## Có gì trong gói

| Đường dẫn | Nội dung |
|---|---|
| `AGENT-INSTRUCTION.md` | Instruction cho agent code + lệnh mở đầu phiên đầu tiên |
| `CLAUDE.md` | Hướng dẫn cho Claude/Claude Code khi làm trong repo WebApp_BDTT: đọc gì, quy tắc bảo mật, cách kiểm thử, cách báo cáo |
| `docs/00-tong-quan.md` | Mục tiêu, kiến trúc một lõi Công việc, lộ trình |
| `docs/01-ra-soat-dac-ta-v1.md` | Rà soát đặc tả v1: giữ gì, đổi gì, vì sao |
| `docs/02-nen-tang-nhan-su-phan-quyen.md` | Đơn vị, 55 nhân sự, vai trò, ma trận quyền, đăng nhập, thông báo |
| `docs/03-module-ke-hoach-nghi-phep.md` | Bảng tháng, 17 mã + mã ghép, 14 cột tổng, quỹ phép, kiểm tra, quy trình, tra cứu |
| `docs/04-phu-luc-to-trinh.md` | Mẫu phụ lục PDF chi tiết (khổ, cột, màu, công thức) |
| `docs/05-loi-cong-viec.md` | Lõi Công việc: loại việc, cập nhật, lịch sử, nguồn dữ liệu |
| `docs/06-bao-cao-tuan-doi.md` | Mẫu 10 mục, quy tắc tính, dashboard, quy trình, **mẫu Google Sheet chuyển tiếp** |
| `docs/07-bao-cao-xuong.md` | Báo cáo Xưởng tự gộp, quy trình gửi GĐNM |
| `docs/08-du-lieu-supabase.md` | Schema, quyết định thiết kế, bảo mật, truy vấn mẫu |
| `docs/09-giao-dien.md` | Màu, chữ, khung, danh sách màn hình ↔ mockup |
| `docs/10-trien-khai-nghiem-thu.md` | Lịch, đo mốc, tiêu chí nghiệm thu, phương án lùi |
| `docs/11-cac-diem-can-chot.md` | 22 điểm cần chốt (Mở / Tạm / Chốt) |
| `docs/12-khao-sat-webapp-bdtt.md` | Khảo sát repo WebApp_BDTT, đối chiếu schema, kế hoạch giai đoạn 0 |
| `supabase/` | SQL migration, seed (55 người, 17 mã), dữ liệu kiểm thử tháng 12/2026, bộ kiểm tra. Đã chạy thử đạt trên Postgres 16 |
| `mockup/mockup_cong_quan_ly_xuong.html` | Mockup chạy được (mở bằng Chrome/Edge) |
| `reference/data/nhan-su.csv` | 55 nhân sự (mã, họ tên, chức danh, đơn vị, kíp giả định) |
| `reference/mau-bao-cao-tuan-doi.xlsx` | Mẫu Google Sheet chung cho báo cáo tuần đội (giai đoạn chuyển tiếp) |
| `reference/to-trinh-goc/` | Tờ trình 12/2026 gốc của TBCH, TBHTĐK (mẫu phụ lục) |
| `reference/phu-luc-tu-web/` | Phụ lục 12/2026 xuất từ mockup, cùng dữ liệu, để so |

## Cách dùng

**Với Claude Code (code thật trong repo):**
1. Dự án xây **trong** project WebApp_BDTT đang chạy (dùng chung Supabase, Vercel, đăng nhập; không làm hỏng module BDTT). Chép cả thư mục vào repo WebApp_BDTT tại `docs/cong-quan-ly-xuong/`.
2. Gộp nội dung `CLAUDE.md` vào `CLAUDE.md` ở gốc repo (hoặc thêm dòng: "Đọc `docs/cong-quan-ly-xuong/CLAUDE.md` trước khi làm").
3. Mở Claude Code trong repo, giao việc theo giai đoạn, ví dụ: *"Làm giai đoạn 0 theo docs/cong-quan-ly-xuong. Khảo sát repo và gửi bảng đối chiếu schema trước khi chạy migration."*

**Với Claude trên web (trao đổi thiết kế, làm mockup, soạn tài liệu):**
- Đưa các file `.md` vào kiến thức của Project "WebApp Xưởng Điều khiển" (đã có sẵn bản sao trong Project), hoặc đính kèm file cần bàn.

## Việc anh cần làm trước giai đoạn 0
Trả lời các điểm **Mở** trong `docs/11-cac-diem-can-chot.md`, ưu tiên: #1 (người tổng hợp + form Excel Xưởng), #2, #3, #17, #20.
