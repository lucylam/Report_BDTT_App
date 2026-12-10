# 00 · Tổng quan: Cổng quản lý Xưởng Điều khiển

| | |
|---|---|
| Đơn vị | Xưởng Điều khiển, PVCFC (Nhà máy Đạm Cà Mau) |
| Chủ dự án | Lâm Phùng Phước Vinh (Kỹ sư Xưởng, mã 001496) |
| Nền tảng | Xây **bên trong project WebApp_BDTT đang chạy** (module BDTT): dùng chung Next.js, Supabase (Postgres + Auth + Storage), Vercel, đăng nhập, kết nối Google Sheets. Mọi thay đổi là bổ sung, không làm hỏng BDTT |
| Phiên bản tài liệu | v2 · 08/12/2026 (thay đặc tả v1 ngày 04/12/2026, xem `01-ra-soat-dac-ta-v1.md`) |

## 1. Mục tiêu

**Mỗi việc chỉ nhập một lần, tại người làm. Mọi báo cáo là góc nhìn của cùng một dữ liệu.**
Không còn ai phải dùng file riêng, chụp ảnh gửi mail hay gõ lại số của người khác.

Hiện trạng cần thay:

| Việc | Hiện tại | Lãng phí |
|---|---|---|
| Kế hoạch nghỉ phép tháng | Google Sheet → ký giấy → tờ trình eOffice có phụ lục Excel | Mỗi đội một mẫu phụ lục, số phép tính tay (đã thấy lệch trong tờ trình HTĐK 12/2026) |
| Báo cáo tuần Đội | Nhân viên cập nhật Google Sheet riêng của đội → Đội trưởng làm Excel dashboard → chụp ảnh → mail QĐ (cc) | 3 đội 3 kiểu; lỗi công thức (#REF!, % sai); ảnh bị cắt |
| Báo cáo tuần Xưởng | Người tổng hợp lấy dữ liệu từ Đội/Tổ trưởng → **gõ/copy lại** vào form Excel Xưởng → dashboard → GĐNM | **Nhập lại toàn bộ** dữ liệu đã có ở đội |
| KHMT, dự án, BDTT | File riêng | Không nối với báo cáo tuần |

## 2. Kiến trúc: một lõi, nhiều góc nhìn

```
                ┌──────────── Nền tảng (core_*) ────────────┐
                │ Đơn vị · Nhân sự · Vai trò & phạm vi ·     │
                │ Nhật ký · Tệp · Thông báo                  │
                └───────────────────────────────────────────┘
        ┌───────────────────┐        ┌─────────────────────────────┐
        │ Kế hoạch nghỉ phép│        │ LÕI CÔNG VIỆC (task_items)   │
        │ (lv_*)            │        │ giao việc · cập nhật % ·     │
        │ bảng tháng, duyệt,│        │ tình hình · ảnh · lịch sử    │
        │ phụ lục tờ trình  │        │ nguồn: web / Google Sheet /  │
        └─────────┬─────────┘        │ file WO từ phần mềm BD       │
                  │                  └──────┬──────────┬───────────┘
                  │ người nghỉ tuần tới     │          │
                  ▼                         ▼          ▼
            ┌───────────────────┐   ┌──────────────┐  ┌───────────────┐
            │ Báo cáo tuần Đội  │──▶│ Báo cáo Xưởng│  │ KHMT (% mục   │
            │ (snapshot T6 14h) │   │ (tự gộp)     │  │ tiêu tự tính) │
            └───────────────────┘   └──────────────┘  └───────────────┘
```

| Thành phần | Vai trò | Tài liệu |
|---|---|---|
| Nền tảng | Đơn vị, nhân sự, vai trò, phạm vi, nhật ký, thông báo | `02-nen-tang-nhan-su-phan-quyen.md` |
| Kế hoạch nghỉ phép | Bảng người × ngày, duyệt 2 cấp, phụ lục tờ trình, tra cứu | `03-module-ke-hoach-nghi-phep.md`, `04-phu-luc-to-trinh.md` |
| Lõi Công việc | Một bản ghi cho mỗi việc, sống qua nhiều tuần | `05-loi-cong-viec.md` |
| Báo cáo tuần Đội | Mốc chốt của công việc + số BDĐK/SCĐX + nhận xét | `06-bao-cao-tuan-doi.md` |
| Báo cáo Xưởng | Tự gộp 3 đội; người tổng hợp rà, QĐ duyệt, gửi GĐNM | `07-bao-cao-xuong.md` |
| Dữ liệu | Bảng Supabase, RLS, SQL migration | `08-du-lieu-supabase.md`, `../supabase/` |
| Giao diện | Chuẩn giao diện theo mockup | `09-giao-dien.md`, `../mockup/` |

## 3. Lộ trình

| Giai đoạn | Nội dung | Điều kiện xong |
|---|---|---|
| **0. Nền tảng** | Đơn vị, 55 nhân sự, vai trò, đăng nhập, nhật ký, backup | Mọi người đăng nhập được, đúng đơn vị và quyền |
| **1. Kế hoạch nghỉ phép** | Bảng tháng, duyệt, phụ lục PDF, tra cứu, quỹ phép | Kế hoạch tháng 03/2027 của 5 đơn vị duyệt trên web; phụ lục được QĐ chấp nhận đính kèm tờ trình |
| **1T. Báo cáo tuần chuyển tiếp** (song song) | Mẫu Google Sheet chung cho 3 đội; web đọc → dashboard đội, dashboard Xưởng, lưu lịch sử | Người tổng hợp không gõ lại số của đội |
| **2. Lõi Công việc** | Giao việc, cập nhật, nhập WO, báo cáo đội tự sinh. Thí điểm 1 đội | Đội thí điểm bỏ Google Sheet nội bộ |
| **3. Báo cáo Xưởng tự gộp** | 3 đội + Tổ trực ca trên lõi; gửi GĐNM từ web | Gửi GĐNM từ web 4 tuần liên tiếp |
| **4. KHMT** | Mục tiêu năm gắn công việc, % tự tính | KHMT các đội lấy từ web |
| **5. Module khác** | Phiếu bất thường, dự án & cải tiến; **module BDTT hiện có của WebApp_BDTT** nối vào lõi (sinh công việc) | Theo từng module |

Mốc thời gian chi tiết và tiêu chí nghiệm thu: `10-trien-khai-nghiem-thu.md`.

## 4. Nguyên tắc sản phẩm (áp dụng mọi module)

1. **Nhanh như Excel.** Nhập trên web không được chậm hơn cách cũ; nghiệm thu bằng bấm giờ.
2. **Một việc, một bản ghi.** Không sao chép dữ liệu giữa tuần, giữa đội, giữa module.
3. **Báo cáo là góc nhìn.** Báo cáo đã gửi được đóng băng (snapshot); dữ liệu sống vẫn cập nhật.
4. **Số do máy tính.** %, lũy kế, ngày còn lại, số phép còn lại không nhập tay.
5. **Ai làm người đó cập nhật.** Trưởng đơn vị rà và bổ sung, không nhập thay là mặc định.
6. **Xuất được ra Excel.** Ai cần phân tích tự do thì xuất; web không cố thay Excel ở việc đó.
7. **Riêng tư.** Không lưu CCCD, ngày sinh, địa chỉ nhà. Nơi nghỉ phép chỉ là thông tin của kế hoạch, chỉ người có phạm vi xem được.
