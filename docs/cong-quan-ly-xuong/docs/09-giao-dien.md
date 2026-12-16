# 09 · Giao diện

**Chuẩn giao diện và hành vi là file `mockup/mockup_cong_quan_ly_xuong.html`** (mở bằng Chrome/Edge, không cần mạng).
Trong mockup: ô **"Đăng nhập thử như"** ở cột trái để đổi người (quyền đổi theo); **"Đặt lại dữ liệu mẫu"** để về dữ liệu ban đầu.
Mockup là bản chạy thử một file (localStorage, shadow DOM): **dùng làm mẫu, không chép kiến trúc**. Khi làm thật, tách thành component React theo cấu trúc repo.

## 1. Khung

| Thành phần | Mô tả |
|---|---|
| Cột trái | Logo PVCFC, tên Xưởng Điều khiển, thẻ người dùng (tên, mã · chức danh, nhãn vai trò, nhãn đơn vị), menu theo nhóm: Chung · Công việc · Nhiệm vụ lớn · Nhân sự |
| Chức năng chưa có | Ẩn khỏi menu máy tính. Điện thoại hiện một dòng "+ n chức năng sắp có". |
| Điều hướng dùng chung | Giữ nguyên cột trái và độ rộng khi chuyển giữa Cổng Xưởng, BDTT và AM. Trên điện thoại, các mục dùng chung nằm ở đầu trang. Bảng nghỉ phép co cột ngày theo vùng hiển thị và cuộn ngang trong bảng khi cần. |
| Thanh trên | Menu Tài khoản chứa đổi giao diện và đăng xuất. Nhãn phạm vi và bộ lọc đặt cùng thao tác của trang. |
| Tiêu đề trang | Tiêu đề và mô tả quy trình khi cần. Việc cần làm ở đầu trang Tổng quan. |

## 2. Màu và chữ

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--background` | `#f3f5f4` | Nền trang |
| `--surface` / `--surface-muted` | `#fff` / `#eef2f0` | Thẻ / nền phụ |
| `--foreground` / `--text-muted` / `--text-soft` | `#101814` / `#46504b` / `#5b6560` | Chữ / chữ phụ (≥ 5,3:1) |
| `--line` | `#d5ddd9` | Viền |
| `--primary` / `--primary-strong` / `--primary-soft` | `#0b7a3c` / `#08672f` / `#dcefe2` | Màu chính: xanh lá logo PVCFC (phương án B, anh Vinh chốt 10/12/2026; thay xanh ô liu `#537f16`) |
| `--info` / `--focus-ring` | `#283888` | Xanh PetroVietnam: thông tin, liên kết phụ, **viền focus bàn phím** (đặc, 10,4:1) |
| Chữ cảnh báo / lỗi trên nền nhạt | `--warning-strong` `#854d0e` / `--danger-strong` `#b91c1c` | Không dùng `--warning` (vàng) làm màu chữ |
| Dải tiêu đề dashboard | `#1f3d0a` | Nền dải trên cùng báo cáo |
| Dữ liệu | `#257de0`; thanh bullet `#1b64be` (tương phản 4,22:1 trên nền rãnh) | Thanh, cột |
| Ngữ cảnh | `#8f948a` | Số so sánh, lưới |
| Trạng thái | tốt `#13802a` · cảnh báo `#b7791f` · nghiêm trọng `#c2410c` · nguy cấp `#dc3c3d` | **Luôn kèm biểu tượng + chữ**, không dùng màu đơn thuần |
| Chữ | "Plus Jakarta Sans", Segoe UI, system-ui; 15–16 px; số dạng `tabular-nums` | |

Quy tắc dashboard (đã duyệt theo kỹ năng thiết kế dashboard): kết luận bằng câu ở trên cùng; số chính lớn bên trái; không dùng biểu đồ đồng hồ (dùng bullet có vạch nhịp đều); chỉ màu cảnh báo là màu rực; mọi biểu đồ có tooltip và "Xem dạng bảng"; tương phản chữ ≥ 4,5:1; điều hướng được bằng bàn phím.

## 3. Màn hình

| # | Màn | Ai | Thiết bị | Trong mockup |
|---|---|---|---|---|
| 1 | Trang chủ: việc cần làm (điền kế hoạch, duyệt, gửi báo cáo, việc chưa cập nhật) | Tất cả | PC, ĐT | Chưa có (số đếm ở menu) |
| 2 | **Bảng kế hoạch tháng** (lưới người × ngày, như Excel; dòng của tôi tô nổi) | CBCNV, trưởng đơn vị | PC | Kế hoạch nghỉ phép → Bảng tháng |
| 3 | Duyệt kế hoạch (5 đơn vị, trạng thái, lỗi; đề nghị đổi) | Trưởng đơn vị, QĐ | PC, ĐT | → Duyệt |
| 4 | **Tra cứu khi duyệt app công ty** | QĐ, trưởng đơn vị | ĐT | → Tra cứu khi duyệt (tab đã bỏ 16/12/2026, xem docs/03 mục 7) |
| 5 | Phụ lục tờ trình: xem trước, số tờ trình, xuất PDF, sao chép | Trưởng đơn vị, Tổng hợp | PC | → Phụ lục tờ trình |
| 6 | Danh mục mã, ngày lễ, quỹ phép | Admin, Tổng hợp | PC | → Quỹ phép (đổi tên 16/12/2026) |
| 7 | **Việc của tôi** (cập nhật nhanh ≤ 30 giây/việc) | CBCNV | **ĐT**, PC | Báo cáo tuần → Việc của tôi |
| 8 | Việc của đội / báo cáo đội chế độ Chỉnh sửa | Trưởng đơn vị | PC | Báo cáo tuần → Báo cáo đội → Chỉnh sửa |
| 9 | **Dashboard báo cáo đội** | Trưởng đơn vị, QĐ, cc | PC, ĐT | → Báo cáo đội → Tổng quan |
| 10 | Theo dõi nộp báo cáo (đội nào đã gửi, trễ, nhắc) | QĐ, Tổng hợp | PC | → Theo dõi |
| 11 | **Dashboard báo cáo Xưởng**, rà, duyệt, gửi | Tổng hợp, QĐ | PC | → Báo cáo Xưởng |
| 12 | Nhật ký thay đổi | QĐ | PC | Lịch sử trong từng báo cáo |

Màn 2, 4, 7 là ưu tiên: phải nhanh hơn cách cũ, nghiệm thu bằng bấm giờ.

## 4. Điện thoại

Bảng tháng dạng lưới **không** tối ưu cho điện thoại. Giao diện điện thoại riêng cho kế hoạch nghỉ phép **làm ở giai đoạn sau** (đã bỏ tab "Của tôi" trong mockup). Màn 4 và 7 phải dùng tốt trên điện thoại ngay từ đầu (nút ≥ 44 px, không cuộn ngang).
