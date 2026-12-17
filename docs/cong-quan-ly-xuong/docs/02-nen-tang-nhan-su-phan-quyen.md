# 02 · Nền tảng: đơn vị, nhân sự, vai trò, phạm vi

## 1. Đơn vị

| Mã (`core_org_units.id`) | Tên | Viết tắt (phụ lục) | Trưởng đơn vị (duyệt cấp 1) | Số người |
|---|---|---|---|---|
| `xdk` | Xưởng Điều khiển | XĐK | Quản đốc | (gốc) |
| `tbch` | Đội TB Chấp hành | TBCH | Lý Ngọc Lĩnh (000126) | 14 |
| `tbhtdk` | Đội TB Hệ thống điều khiển | TBHTĐK | Võ Quang Minh (000125) | 10 |
| `tbdl` | Đội TB Đo lường | TBĐL | Nguyễn Thanh Hải (000332) | 12 |
| `tructa` | Tổ Trực ca điều khiển | TCĐK | Trịnh Thạnh Lợi (000103) · chốt 08/12/2026 | 14 |
| `nvx` | Nhân viên Xưởng | XĐK | Không có, QĐ duyệt thẳng | 5 |

Danh sách 55 người: `reference/data/nhan-su.csv` (mã NV, họ tên, chức danh, đơn vị). Nguồn: `Danh_sách_Xưởng_Điều_khiển.xlsx`.
**Kíp trực ca:** đã thay bằng phân kíp thật (anh Vinh gửi 17/12/2026, migration `20261217020000_xuong_crew_head`). Chu kỳ ca vẫn tạm (docs/11 #5).

Sai lệch đã thấy giữa danh sách và tờ trình 12/2026 (web theo **danh sách nhân sự**):

| Người | Danh sách | Tờ trình |
|---|---|---|
| Nguyễn Cao Minh (001124) | Kỹ sư | Tổ trưởng (HTĐK) |
| Nguyễn Văn Vũ | 000172 | 000171 (bảng phép TBCH) |
| KTV đội Chấp hành | Kỹ thuật viên | "Công nhân" / "KTV" |

## 2. Thông tin nhân sự được lưu

| Lưu | Không lưu |
|---|---|
| Mã NV, họ tên, chức danh, đơn vị, kíp, chế độ làm việc (HC/CA), email công việc, trạng thái | CCCD, ngày sinh, địa chỉ nhà, số điện thoại cá nhân (phòng Nhân sự quản lý) |

## 3. Vai trò

Mọi người đều là **CBCNV** (không cần gán). Vai trò khác gán trong `core_role_assignments`, có **phạm vi** và **thời hạn**.

| Vai trò (`role`) | Phạm vi | Ai (hiện tại) |
|---|---|---|
| `manager` (Quản đốc) | Toàn Xưởng | Quách Kía (000101) |
| `deputy_manager` (PQĐ) | Toàn Xưởng | Chưa có trong danh sách; gán khi bổ nhiệm hoặc ủy quyền |
| `unit_head` (trưởng đơn vị) | 1 đơn vị | 3 Đội trưởng + người duyệt của Tổ trực ca |
| `coordinator` (tổng hợp) | Toàn Xưởng | **Người tổng hợp báo cáo Xưởng: cần tên** (mockup đang tạm gán Lâm Phùng Phước Vinh) |
| `admin` | Cấu hình | Lâm Phùng Phước Vinh |
| `crew_head` (Tổ trưởng kíp) | 1 kíp của Tổ trực ca (`scope_unit_id = tructa`, `scope_crew` 1–4) | Kíp 1 Nguyễn Tấn Đời (000099) · Kíp 2 Phạm Quyết Chiến (000100) · Kíp 3 Dương Quốc Thạnh (000097) · Kíp 4 Trịnh Thạnh Lợi (000103). Chốt 17/12/2026 |

**Ủy quyền:** một dòng `core_role_assignments` có `valid_from/valid_to` và `delegated_by`. Hết hạn thì tự hết quyền.

### 3a. Ủy quyền Đội trưởng / Tổ trưởng TC (anh Vinh chốt 17/12/2026)

| Điểm | Quy tắc |
|---|---|
| Nội dung | Người được ủy quyền có **toàn quyền** Đội trưởng / Tổ trưởng TC của đơn vị trong khoảng ngày: sửa, nộp báo cáo tuần, sổ việc; sửa, duyệt cấp 1 kế hoạch tháng; phụ lục; nhận chuông |
| Cách lưu | Dòng `unit_head` có `valid_from`, `valid_to`, `delegated_by`, `note` (lý do). Không thêm bảng |
| Người ủy quyền | Vẫn giữ quyền trong thời gian ủy quyền |
| Ai tạo / thu hồi | Đội/Tổ trưởng chính thức của đơn vị, Quản đốc/PQĐ, admin. Người được ủy quyền **không** ủy quyền tiếp |
| Giới hạn | Thành viên cùng đơn vị; 1 người/đơn vị cùng lúc; tối đa 30 ngày/lần (`DELEGATION_MAX_DAYS`, `lib/xuong/delegation.ts`); không lùi ngày |
| Thu hồi | Chưa bắt đầu → xóa dòng; đang hiệu lực → hết quyền từ hôm sau (`valid_to` = hôm nay). Nhật ký vẫn giữ |
| Lịch sử | Tạo/thu hồi: `core_audit_log` (`delegate`, `revoke_delegation`). Mọi thao tác của người được ủy quyền ghi `new_value.uyQuyen = { id, thay, donVi }`; nhật ký hiện "Tên (thay Đội trưởng)" |
| Màn hình | `/xuong/uy-quyen` (menu Nhân sự › Ủy quyền). Người được ủy quyền thấy dải báo "Bạn đang được ủy quyền … thay …" trên mọi trang Xưởng |
| Tổ trưởng kíp | Chưa có ủy quyền (để sau) |

## 4. Ma trận quyền

| Chức năng | CBCNV | Trưởng đơn vị | Tổng hợp | Quản đốc / PQĐ (ủy quyền) | Admin |
|---|---|---|---|---|---|
| Xem bảng kế hoạch tháng | Đơn vị mình | Đơn vị mình | Toàn Xưởng | Toàn Xưởng | — |
| Sửa ô kế hoạch | **Dòng mình**, khi bảng đang nhập. **Tổ trưởng kíp:** dòng các thành viên kíp mình, khi bảng đang nhập/bị trả lại | Cả đơn vị, trước khi QĐ duyệt | — | Mọi đơn vị (ghi nhật ký) | — |
| Xác nhận đã điền | Dòng mình | — | — | — | — |
| Duyệt cấp 1 / trả lại | — | Đơn vị mình | — | — | — |
| Duyệt cấp 2 / trả lại | — | — | — | Mọi đơn vị; `nvx` duyệt thẳng | — |
| Đề nghị đổi kế hoạch (bảng đã duyệt) | Dòng mình | — | — | — | — |
| Duyệt đề nghị đổi | — | Đơn vị mình | — | Mọi đơn vị | — |
| Tra cứu khi duyệt app công ty | — | Đơn vị mình | — | Toàn Xưởng | — |
| Xuất phụ lục tờ trình, nhập số tờ trình | — | Đơn vị mình | Toàn Xưởng | Toàn Xưởng | — |
| Quỹ phép, giờ nghỉ bù | Xem của mình | Xem đơn vị | Sửa | Xem | — |
| Công việc: tạo, giao | — | Đơn vị mình | — | Toàn Xưởng | — |
| Công việc: cập nhật %, tình hình, ảnh | Việc được giao | Mọi việc của đơn vị | — | — | — |
| Báo cáo tuần Đội: gửi, cập nhật sau khi gửi | — | Đơn vị mình | — | — | — |
| Báo cáo tuần Đội: xem (tự báo "đã xem"; bỏ nhận / trả lại 16/12) | — | — | — | Có | — |
| Báo cáo tuần Đội: xem bản đã gửi của đơn vị mình (17/12) | Đơn vị mình, sau khi Đội trưởng gửi | Đơn vị mình, cả bản đang soạn | Toàn Xưởng | Toàn Xưởng | — |
| Báo cáo Xưởng: xem (chỉ đọc) (17/12) | Tuần đã được QĐ duyệt & chốt | Mọi tuần | Mọi tuần | Mọi tuần | — |
| Báo cáo Xưởng: soạn, rà | — | — | Có | Có | — |
| Báo cáo Xưởng: duyệt gửi GĐNM | — | — | — | Có | — |
| Danh mục mã, ngày lễ, lịch ca, mẫu báo cáo, người nhận email | — | — | Một phần (lễ, quỹ) | — | Có |
| Nhật ký thay đổi | — | Đơn vị mình | — | Toàn Xưởng | Có |
| Ủy quyền Đội/Tổ trưởng (17/12) | — | Đơn vị mình (chính thức) | — | Mọi đơn vị | Có |

> **17/12/2026 (anh Vinh):** mọi CBCNV xem được Tổng quan Xưởng của tuần sau khi Quản đốc *Duyệt & chốt* (chỉ đọc, số liệu từ bản chốt; tuần chưa duyệt vẫn ẩn). CBCNV xem báo cáo tuần đội mình sau khi Đội trưởng gửi; bản đang soạn chỉ Đội trưởng, Tổ trưởng, Tổng hợp, QĐ/PQĐ thấy. Tài khoản chỉ có vai trò admin không xem. Code: `canReadApprovedXuongWeekly`, `weeklySentOnly` trong `lib/xuong/weekly/access.ts`.

> **16/12/2026 (anh Vinh):** trên menu, mục *Vai trò & tài khoản* và *Nhật ký thay đổi* chỉ hiện cho Quản trị viên (vai trò `admin`). Quyền API theo ma trận trên chưa đổi. Tab Tra cứu khi duyệt đã bỏ khỏi giao diện (xem docs/03 mục 7).

Quy tắc chung:
- **Không tự duyệt của mình**, trừ một ngoại lệ: kế hoạch nghỉ phép của **Quản đốc** (thuộc `nvx`) do **Quản đốc tự duyệt** (anh Vinh chốt 08/12/2026, mục 2 `11-…`). Lần duyệt này vẫn ghi `core_audit_log`.
- Bảng **đã duyệt bị khóa**; muốn đổi phải qua "Đề nghị đổi" hoặc QĐ mở lại (ghi lý do).
- Mọi duyệt, trả lại, mở khóa, sửa sau khóa → `core_audit_log` (ai, lúc nào, cũ → mới).
- **Admin không xem được dữ liệu nghiệp vụ** (ghi chú nơi nghỉ, nội dung báo cáo) nếu không có vai trò nghiệp vụ; chỉ chỉnh cấu hình.

## 5. Đăng nhập

Chốt 08/12/2026: **giữ nguyên đăng nhập hiện có của WebApp_BDTT**, không làm magic link/email.

| Điểm | Cách làm |
|---|---|
| Đăng nhập | Tên đăng nhập + mật khẩu như BDTT (bảng `profiles`, cookie phiên `bdtt-auth-session` 30 ngày). Không sửa route đăng nhập, giữ cả cơ chế mật khẩu ban đầu |
| Nối tài khoản | `profiles.employee_code` = `core_employees.id` → ghi `core_employees.auth_user_id = profiles.id` (cùng uuid với `auth.users.id`). Không tạo tài khoản trùng |
| Khớp hiện tại | 54/55 người đã có tài khoản BDTT. Mai Thái Bảo (001506) → tạo tài khoản `baomt` |
| Không vào cổng Xưởng | Tài khoản BDTT ngoài 55 người: Trần Văn Hậu (`HAUTV`), tài khoản dùng chung `guest`, `zone*` |
| Người đang dùng | Server đọc phiên BDTT → tra `core_employees` theo `auth_user_id` → đơn vị, vai trò. Không có trong `core_employees` → chặn |
| `core_me()` | App không dùng phiên Supabase Auth nên `auth.uid()` rỗng: `core_me()` luôn null, policy SELECT chỉ còn tác dụng chặn đọc từ client. Đọc/ghi đều qua server |
| Phân quyền gắn cứng của BDTT | (`vinhlpp`, `kiaq`, `guest`, `zone*` trong `lib/permissions.ts`, SQL `is_data_admin()`) **giữ nguyên**; chuyển sang `core_role_assignments` để **sau giai đoạn 1** (anh Vinh chốt 08/12/2026) |

Email công việc không cần cho đăng nhập; chỉ dùng để gửi thông báo.

## 6. Thông báo

| Kênh | Dùng cho |
|---|---|
| Trong web (chuông) | Mọi sự kiện: mở bảng tháng, nhắc điền, chờ duyệt, trả lại, được giao việc, nhắc cập nhật |
| Email | Bảng tháng chờ QĐ duyệt; báo cáo đội đã gửi (QĐ + danh sách cc); báo cáo Xưởng gửi GĐNM |
| Danh sách cc | Cấu hình theo đơn vị (`core_settings`), thay cho việc tự chọn người nhận mỗi tuần |

Email chỉ chứa **tóm tắt + link**, không đính kèm dữ liệu nhạy cảm.
