# 09 · Giao diện

**Chuẩn giao diện và hành vi là file `mockup/mockup_cong_quan_ly_xuong.html`** (mở bằng Chrome/Edge, không cần mạng).
Trong mockup: ô **"Đăng nhập thử như"** ở cột trái để đổi người (quyền đổi theo); **"Đặt lại dữ liệu mẫu"** để về dữ liệu ban đầu.
Mockup là bản chạy thử một file (localStorage, shadow DOM): **dùng làm mẫu, không chép kiến trúc**. Khi làm thật, tách thành component React theo cấu trúc repo.

## 1. Khung

| Thành phần | Mô tả |
|---|---|
| Cột trái | Logo PVCFC, thẻ người dùng (tên, mã · chức danh, nhãn vai trò, nhãn đơn vị), menu theo nhóm: Chung · Công việc · Nhiệm vụ lớn · Nhân sự |
| Chức năng chưa có | **Bôi xám** + nhãn "Chưa có"; trên điện thoại gom thành 1 dòng "+ n chức năng sắp có" |
| Thanh trên | Ô tìm kiếm, nhãn phạm vi ("Phạm vi: Toàn Xưởng" / "Dòng của tôi"), chuông, Đăng xuất |
| Tiêu đề trang | Nhóm (chữ nhỏ, xanh) · tiêu đề lớn · một dòng mô tả quy trình |

## 2. Màu và chữ

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--bg` | `#f2f2f0` | Nền trang |
| `--sf` / `--sf2` | `#fff` / `#f0f2eb` | Thẻ / nền phụ |
| `--ink` / `--mut` | `#111` / `#565a50` | Chữ / chữ phụ |
| `--line` | `#d8dcd2` | Viền |
| `--pri` / `--pri2` / `--pris` | `#537f16` / `#466b12` / `#e3efc4` | Màu chính (xanh lá PVCFC) |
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
| 4 | **Tra cứu khi duyệt app công ty** | QĐ, trưởng đơn vị | ĐT | → Tra cứu khi duyệt |
| 5 | Phụ lục tờ trình: xem trước, số tờ trình, xuất PDF, sao chép | Trưởng đơn vị, Tổng hợp | PC | → Phụ lục tờ trình |
| 6 | Danh mục mã, ngày lễ, quỹ phép | Admin, Tổng hợp | PC | → Danh mục & quỹ phép |
| 7 | **Việc của tôi** (cập nhật nhanh ≤ 30 giây/việc) | CBCNV | **ĐT**, PC | Báo cáo tuần → Việc của tôi |
| 8 | Việc của đội / báo cáo đội chế độ Chỉnh sửa | Trưởng đơn vị | PC | Báo cáo tuần → Báo cáo đội → Chỉnh sửa |
| 9 | **Dashboard báo cáo đội** | Trưởng đơn vị, QĐ, cc | PC, ĐT | → Báo cáo đội → Tổng quan |
| 10 | Theo dõi nộp báo cáo (đội nào đã gửi, trễ, nhắc) | QĐ, Tổng hợp | PC | → Theo dõi |
| 11 | **Dashboard báo cáo Xưởng**, rà, duyệt, gửi | Tổng hợp, QĐ | PC | → Báo cáo Xưởng |
| 12 | Nhật ký thay đổi | QĐ | PC | Lịch sử trong từng báo cáo |

Màn 2, 4, 7 là ưu tiên: phải nhanh hơn cách cũ, nghiệm thu bằng bấm giờ.

## 4. Điện thoại

Bảng tháng dạng lưới **không** tối ưu cho điện thoại. Giao diện điện thoại riêng cho kế hoạch nghỉ phép **làm ở giai đoạn sau** (đã bỏ tab "Của tôi" trong mockup). Màn 4 và 7 phải dùng tốt trên điện thoại ngay từ đầu (nút ≥ 44 px, không cuộn ngang).
