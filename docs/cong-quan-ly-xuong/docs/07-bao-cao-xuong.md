# 07 · Báo cáo tuần Xưởng gửi GĐNM

Cập nhật ngày 17/12/2026 trên nhánh `xuong/bao-cao-gdnm-png` từ PR #26. Mở **Cổng Xưởng → Báo cáo tuần**. Hai tab **Tổng quan Xưởng** và **Báo cáo gửi GĐNM** dùng chung số liệu của tuần đang chọn.

## 1. Đội trưởng chuẩn bị báo cáo

1. Trong **Nhập tuần**, kiểm tra ngày chốt và số BDĐK tháng ở mục 1, lũy kế các tháng trước ở mục 2 và công việc tồn đọng ở mục 3.
2. Ở mục 4, nhập tổng SCĐX tuần, đạt, chưa đạt và theo dõi trong tuần. Ghi riêng số còn theo dõi từ kỳ trước. Với từng việc chưa đạt, ghi mã thiết bị, tình trạng sự cố, nguyên nhân, cách xử lý và kết quả. Kiểm tra số dòng chi tiết với số chưa đạt.
3. Ở mục 7, mở **Dự án, cải tiến**, điền nội dung, tình hình thực hiện, mốc hoàn thành và phần trăm tiến độ. Dùng **Chọn ảnh từ thiết bị**, đợi ảnh sẵn sàng, đánh dấu **Đưa hạng mục này lên Báo cáo Xưởng** rồi lưu. Mỗi dự án có một ảnh.
4. Ở mục 9, nhập kế hoạch tuần tới, người phụ trách và thời gian hoàn thành. Thời gian bỏ trống hiển thị là `N/A`. Đánh dấu đề xuất cần đưa lên Xưởng ở mục 10 nếu có.
5. Chọn **Gửi Quản đốc**. Khi cần sửa báo cáo đội đã gửi, chọn **Cập nhật**, sửa rồi **Gửi lại**.

## 2. Rà soát, chốt và tải ảnh

- **Tổng hợp** mở **Tổng quan Xưởng**, chọn tuần, kiểm tra đội chưa gửi, các số cần đối chiếu, ảnh, tiến độ và kế hoạch. Có thể sửa câu tóm tắt tồn đọng BDĐK và điểm nổi bật, **Lưu nháp** rồi **Chuyển Quản đốc**.
- **Quản đốc hoặc Phó Quản đốc có quyền duyệt** nhập nhận xét, kiểm tra bản gửi và chọn **Duyệt & chốt Xưởng**. Khi cần điều chỉnh bản chốt, người có quyền chọn **Mở lại**, rà soát và duyệt lại.
- **CBCNV chỉ có quyền xem bản đã duyệt** chỉ thấy các tuần Xưởng đã chốt. Mọi vai cùng đọc bản chốt của tuần đó, kể cả khi một đội mở lại báo cáo riêng.
- Chọn **Báo cáo gửi GĐNM** hoặc **Xem bản gửi & xuất ảnh**, kiểm tra tuần và trạng thái ở đầu trang. Có thể **Phóng to** để đọc trên màn hình nhỏ. Chọn **Xuất ảnh PNG** để tải một ảnh rộng 2.560 px. Chiều dài ảnh thay đổi theo nội dung và không phụ thuộc độ phóng to.
- Khi chưa có đội gửi, nút xuất bị khóa. Khi thiếu một số đội, bản gửi nêu tên đội chưa tính. Bản nháp có nhãn trạng thái. Kiểm tra đã chốt trước khi gửi ảnh cho GĐNM. Thao tác tải ảnh không tự gửi email.

## 3. Các chỉ tiêu và biểu đồ

| Nội dung | Cách tổng hợp |
|---|---|
| BDĐK tháng | Cộng kế hoạch và thực hiện của các đội đã gửi, tính tỷ lệ từ tổng. Hiển thị số chưa thực hiện, ngày lịch và ngày làm việc còn lại theo ngày chốt sớm nhất. Cuối báo cáo có ngày chốt từng đội. |
| BDĐK tuần và năm | Cột thực hiện từng tuần trong tháng. Biểu đồ 12 tháng có cột kế hoạch, thực hiện và đường tỷ lệ. Lũy kế năm dùng dữ liệu tháng trước trong báo cáo đội và số lũy kế tháng đang chọn. |
| Tồn đọng BDĐK | Đếm các việc còn mở, nhóm theo lý do. Câu tổng hợp do người soạn chỉnh được ưu tiên khi hiển thị. |
| SCĐX tuần | Biểu đồ tròn gồm đạt, chưa đạt và theo dõi trong tuần. Tổng ba nhóm bằng tổng tuần. Số còn xử lý gồm chưa đạt, theo dõi trong tuần và chuyển tiếp từ kỳ trước. Biểu đồ theo tuần có hai cột tổng, đạt và đường tỷ lệ. |
| SCĐX năm | Cộng số của các tuần đã gửi đến tuần được chọn, xếp tháng theo thứ Sáu. Biểu đồ 12 tháng có hai cột tổng, đạt và đường tỷ lệ. Tồn đọng năm tính theo lượt bằng tổng trừ đạt. Không cộng thêm số chuyển tiếp. Chỉ tiêu này không đếm WO duy nhất. |
| Sự cố chưa đạt | Giữ danh sách chi tiết theo đội. Cảnh báo nếu số dòng khác số chưa đạt đã khai. |
| Cải tiến, cải tạo, dịch vụ | Hiện những dự án đã đánh dấu đưa lên Xưởng, kèm ảnh, diễn giải nhiều dòng, mốc và tiến độ. |
| Kế hoạch và chỉ đạo | Gộp kế hoạch tuần tới từng đội. Bổ sung đề xuất được đánh dấu và nhận xét Quản đốc khi có. |

Biểu đồ chỉ trải từ kỳ đầu tiên đến kỳ cuối cùng có dữ liệu. Kỳ có số 0 vẫn hiện. Khi chỉ có một kỳ, tỷ lệ hiển thị bằng một điểm. Đường tỷ lệ ngắt tại kỳ thiếu số liệu, bảng dùng dấu “—” ở ô trống. Trên web, rê chuột hoặc chạm vào biểu đồ để đọc giá trị từng kỳ. Chọn **Xem dạng bảng** trong thanh tiêu đề để đối chiếu, rồi **Xem biểu đồ** để trở lại. Khi đối chiếu lũy kế SCĐX, kiểm tra số tuần có dữ liệu. Thiếu lịch sử sẽ làm tổng năm thấp hơn thực tế.

## 4. Ảnh và dữ liệu lưu trữ

- Dùng JPG, PNG hoặc WebP tối đa 25 MB. Trình duyệt thu nhỏ và nén thành JPEG trước khi lưu trong `photo_link` của công việc. Ảnh tải trực tiếp được lưu cùng nội dung báo cáo.
- Với liên kết HTTPS, bản chốt lưu địa chỉ. Nội dung ảnh có thể thay đổi theo nguồn. Máy chủ ảnh phải cho phép trình duyệt tải ảnh để nhúng (CORS). Nếu gặp lỗi, quá trình xuất dừng và báo tên hạng mục. Hãy chọn ảnh từ thiết bị rồi gửi lại và chốt lại khi cần.
- Nguồn tuần là các bản `wr_reports` ở trạng thái `pending` hoặc `approved`. Bản Xưởng dùng `pr_reports` với luồng `nhap` → `cho_qd` → `da_gui`. Bản chốt lưu `snapshot.view` và `snapshot.teams`. Bản cũ thiếu trường mới có cảnh báo và không tự ghép thêm dữ liệu hiện tại.
- Bản gửi dùng chung cấu hình Apache ECharts với Tổng quan Xưởng và nhúng đồ thị SVG trực tiếp vào bản xem trước. Trình duyệt tạo một PNG, xử lý từng dải khi ảnh dài. Chức năng Excel có sẵn của báo cáo đội vẫn được giữ nguyên.
