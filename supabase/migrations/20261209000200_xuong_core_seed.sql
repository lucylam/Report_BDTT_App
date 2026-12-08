-- Cổng quản lý Xưởng · Giai đoạn 0 · Dữ liệu nền: 6 đơn vị, 55 nhân sự, phân công, vai trò.
-- Nguồn: docs/cong-quan-ly-xuong/supabase/seed/01_core.sql. Chỉ ghi vào bảng core_*. Chạy lại được.
-- Không có CCCD/ngày sinh/địa chỉ. Kíp (crew) của Tổ trực ca là GIẢ ĐỊNH (docs/11 #5).
-- Việc nối tài khoản BDTT (core_employees.auth_user_id) làm ở bước riêng, không nằm trong file này.

insert into public.core_org_units (id,name,short_name,kind,parent_id,sort) values
  ('xdk','Xưởng Điều khiển','XĐK','xuong',null,0),
  ('tbch','Đội TB Chấp hành','TBCH','doi','xdk',1),
  ('tbhtdk','Đội TB Hệ thống điều khiển','TBHTĐK','doi','xdk',2),
  ('tbdl','Đội TB Đo lường','TBĐL','doi','xdk',3),
  ('tructa','Tổ Trực ca điều khiển','TCĐK','to','xdk',4),
  ('nvx','Nhân viên Xưởng','XĐK','nhom','xdk',5)
on conflict do nothing;

insert into public.core_employees (id,full_name,title,work_mode) values
  ('000101','Quách Kía','Quản đốc','HC'),
  ('001506','Mai Thái Bảo','Kỹ sư','HC'),
  ('001496','Lâm Phùng Phước Vinh','Kỹ sư','HC'),
  ('000326','Trần Tuyết Quyên','Cán sự','HC'),
  ('000685','Nguyễn Hoàng Mai','Kỹ thuật viên','HC'),
  ('000126','Lý Ngọc Lĩnh','Đội trưởng','HC'),
  ('000333','Nguyễn Văn Bình','Tổ trưởng','HC'),
  ('001038','Hữu Văn Cưng','Kỹ sư','HC'),
  ('000246','Phạm Minh Nhật','Kỹ sư','HC'),
  ('000247','Phạm Văn Tuyên','Kỹ sư','HC'),
  ('000172','Nguyễn Văn Vũ','Kỹ sư','HC'),
  ('001422','Trương Đức Anh','Kỹ thuật viên','HC'),
  ('001270','Lê Hữu Duyên','Kỹ thuật viên','HC'),
  ('000469','Dương Văn Hằng','Kỹ thuật viên','HC'),
  ('000466','Đào Văn Khanh','Kỹ thuật viên','HC'),
  ('001416','Ngô Thanh Lâm','Kỹ thuật viên','HC'),
  ('000331','Nguyễn Ngọc Sơn','Kỹ thuật viên','HC'),
  ('000465','Lê Đình Sơn','Kỹ thuật viên','HC'),
  ('001088','Hồ Đức Trung','Kỹ thuật viên','HC'),
  ('000125','Võ Quang Minh','Đội trưởng','HC'),
  ('000128','Trịnh Văn Kiều','Tổ trưởng','HC'),
  ('001373','Lê Minh Hải','Kỹ sư','HC'),
  ('001124','Nguyễn Cao Minh','Kỹ sư','HC'),
  ('001262','Phạm Thanh Quyền','Kỹ sư','HC'),
  ('001298','Nguyễn Mạnh Quỳnh','Kỹ sư','HC'),
  ('001207','Phan Trung Kiên','Kỹ thuật viên','HC'),
  ('000330','Nguyễn Hữu Tiến','Kỹ thuật viên','HC'),
  ('000470','Lê Bá Tứ','Kỹ thuật viên','HC'),
  ('001304','Nguyễn Văn Đình','Kỹ thuật viên','HC'),
  ('000332','Nguyễn Thanh Hải','Đội trưởng','HC'),
  ('000248','Trần Chí Bằng','Tổ trưởng','HC'),
  ('001160','Võ Minh Hoàng','Kỹ sư','HC'),
  ('000334','Phan Thanh Sang','Kỹ sư','HC'),
  ('001068','Đàm Trung Hiếu','Kỹ thuật viên','HC'),
  ('000329','Huỳnh Chí Hiền','Kỹ thuật viên','HC'),
  ('001260','Trần Trương Kiên','Kỹ thuật viên','HC'),
  ('000881','Lưu Quang Linh','Kỹ thuật viên','HC'),
  ('001261','Nguyễn Văn Ngà','Kỹ thuật viên','HC'),
  ('000350','Trần Nhựt Quang','Kỹ thuật viên','HC'),
  ('000682','Cù Minh Thành','Kỹ thuật viên','HC'),
  ('001382','Trịnh Phước Tùng','Kỹ thuật viên','HC'),
  ('000100','Phạm Quyết Chiến','Tổ trưởng','CA'),
  ('000103','Trịnh Thạnh Lợi','Tổ trưởng','CA'),
  ('000097','Dương Quốc Thạnh','Tổ trưởng','CA'),
  ('000099','Nguyễn Tấn Đời','Tổ trưởng','CA'),
  ('000467','Dương Chí Chiến','Kỹ thuật viên','CA'),
  ('000472','Nguyễn Văn Hiếu','Kỹ thuật viên','CA'),
  ('000935','Trần Trung Hiếu','Kỹ thuật viên','CA'),
  ('001303','Trần Khánh Hòa','Kỹ thuật viên','CA'),
  ('000473','Trịnh Tấn Hưng','Kỹ thuật viên','CA'),
  ('000952','Đặng Trung Hậu','Kỹ thuật viên','CA'),
  ('001083','Đào Văn Thành','Kỹ thuật viên','CA'),
  ('000327','Nguyễn Quốc Toản','Kỹ thuật viên','CA'),
  ('000328','Đinh Văn Triển','Kỹ thuật viên','CA'),
  ('000471','Nguyễn Mạnh Trung','Kỹ thuật viên','CA')
on conflict do nothing;

insert into public.core_employee_assignments (employee_id,org_unit_id,crew,valid_from) values
  ('000101','nvx',null,'2026-01-01'),
  ('001506','nvx',null,'2026-01-01'),
  ('001496','nvx',null,'2026-01-01'),
  ('000326','nvx',null,'2026-01-01'),
  ('000685','nvx',null,'2026-01-01'),
  ('000126','tbch',null,'2026-01-01'),
  ('000333','tbch',null,'2026-01-01'),
  ('001038','tbch',null,'2026-01-01'),
  ('000246','tbch',null,'2026-01-01'),
  ('000247','tbch',null,'2026-01-01'),
  ('000172','tbch',null,'2026-01-01'),
  ('001422','tbch',null,'2026-01-01'),
  ('001270','tbch',null,'2026-01-01'),
  ('000469','tbch',null,'2026-01-01'),
  ('000466','tbch',null,'2026-01-01'),
  ('001416','tbch',null,'2026-01-01'),
  ('000331','tbch',null,'2026-01-01'),
  ('000465','tbch',null,'2026-01-01'),
  ('001088','tbch',null,'2026-01-01'),
  ('000125','tbhtdk',null,'2026-01-01'),
  ('000128','tbhtdk',null,'2026-01-01'),
  ('001373','tbhtdk',null,'2026-01-01'),
  ('001124','tbhtdk',null,'2026-01-01'),
  ('001262','tbhtdk',null,'2026-01-01'),
  ('001298','tbhtdk',null,'2026-01-01'),
  ('001207','tbhtdk',null,'2026-01-01'),
  ('000330','tbhtdk',null,'2026-01-01'),
  ('000470','tbhtdk',null,'2026-01-01'),
  ('001304','tbhtdk',null,'2026-01-01'),
  ('000332','tbdl',null,'2026-01-01'),
  ('000248','tbdl',null,'2026-01-01'),
  ('001160','tbdl',null,'2026-01-01'),
  ('000334','tbdl',null,'2026-01-01'),
  ('001068','tbdl',null,'2026-01-01'),
  ('000329','tbdl',null,'2026-01-01'),
  ('001260','tbdl',null,'2026-01-01'),
  ('000881','tbdl',null,'2026-01-01'),
  ('001261','tbdl',null,'2026-01-01'),
  ('000350','tbdl',null,'2026-01-01'),
  ('000682','tbdl',null,'2026-01-01'),
  ('001382','tbdl',null,'2026-01-01'),
  ('000100','tructa',2,'2026-01-01'),
  ('000103','tructa',3,'2026-01-01'),
  ('000097','tructa',4,'2026-01-01'),
  ('000099','tructa',1,'2026-01-01'),
  ('000467','tructa',2,'2026-01-01'),
  ('000472','tructa',4,'2026-01-01'),
  ('000935','tructa',2,'2026-01-01'),
  ('001303','tructa',2,'2026-01-01'),
  ('000473','tructa',1,'2026-01-01'),
  ('000952','tructa',3,'2026-01-01'),
  ('001083','tructa',1,'2026-01-01'),
  ('000327','tructa',4,'2026-01-01'),
  ('000328','tructa',1,'2026-01-01'),
  ('000471','tructa',3,'2026-01-01')
on conflict do nothing;


-- Vai trò (người tổng hợp báo cáo Xưởng: CHƯA CÓ TÊN → bổ sung khi QĐ chốt, docs/11 #1)
-- Chạy lại không nhân đôi: chỉ thêm khi chưa có dòng cùng (người, vai trò, phạm vi) còn hiệu lực.
insert into public.core_role_assignments (employee_id,role,scope_unit_id,valid_from,note)
select v.employee_id, v.role, v.scope_unit_id, v.valid_from::date, v.note
from (values
  ('000101','quan_doc',null,'2026-01-01','Quản đốc'),
  ('000126','truong_don_vi','tbch','2026-01-01','Đội trưởng TBCH'),
  ('000125','truong_don_vi','tbhtdk','2026-01-01','Đội trưởng TBHTĐK'),
  ('000332','truong_don_vi','tbdl','2026-01-01','Đội trưởng TBĐL'),
  ('000103','truong_don_vi','tructa','2026-01-01','Người duyệt Tổ trực ca (chốt 08/12/2026)'),
  ('001496','admin',null,'2026-01-01','Quản trị cấu hình')
) as v(employee_id,role,scope_unit_id,valid_from,note)
where not exists (
  select 1 from public.core_role_assignments r
  where r.employee_id = v.employee_id and r.role = v.role
    and r.scope_unit_id is not distinct from v.scope_unit_id and r.valid_to is null);
