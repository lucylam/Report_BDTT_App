-- Cổng quản lý Xưởng · Giai đoạn 1 · Dữ liệu nền kế hoạch nghỉ phép. Chạy lại được.
-- Nguồn: docs/cong-quan-ly-xuong/supabase/seed/02_leave.sql.
--   - Danh mục mã: theo tờ trình 12/2026 (docs/03 mục 1.2).
--   - Ngày lễ 2027: TẠM (docs/11 #11), cần đối chiếu lịch nghỉ chính thức.
--   - Lịch ca: TẠM (docs/11 #5), chu kỳ N N Đ Đ – – – –, kíp lệch 2 ngày, mốc 01/01/2027.
--   - Hạn các bước: TẠM (docs/11 #12) trong core_settings 'leave.deadlines'.
--   - Vai trò Tổng hợp: TẠM gán Lâm Phùng Phước Vinh như mockup (docs/11 #1 còn Mở) để có người nhập quỹ phép.
--     Đổi người: đặt valid_to cho dòng này và thêm dòng mới.
-- Chỉ thêm khi chưa có (on conflict do nothing): không ghi đè cấu hình đã chỉnh trên web.

insert into public.lv_codes (code,typing_key,name,sum_col,quota,quota_amount,away,legend_style,sort) values
  ('NM','NM','Làm việc tại Nhà máy','HC','none',0,false,'k',1),
  ('N','N','Ngày công ca ngày','CN','none',0,false,'n',2),
  ('Đ','D','Ngày công ca đêm','CĐ','none',0,false,'d',3),
  ('H','H','Nghỉ lễ','H','none',0,false,'r',4),
  ('O/H','OH','Nghỉ ca trùng vào ngày lễ','H','none',0,false,'k',5),
  ('NBL','NBL','Nghỉ bù lễ','H','none',0,true,'k',6),
  ('HT','HT','Ngày công học tập/ hội thảo','HTCT','none',0,true,'k',7),
  ('CT','CT','Ngày công tác','HTCT','none',0,true,'ct',8),
  ('VP','VP','Làm việc tại VP công ty','VP','none',0,false,'vp',9),
  ('ĐT','DT','Ngày công làm việc online','TĐT','none',0,false,'dt',10),
  ('P','P','Nghỉ phép','P','day',1,true,'b',11),
  ('ĐB','DB','Nghỉ đặc biệt','ĐB','none',0,true,'b',12),
  ('RO','RO','Nghỉ không lương','RO','none',0,true,'b',13),
  ('NBN','NBN','Nghỉ bù ca','NBN','hour',8,true,'b',14),
  ('NBNB','NBNB','Nghỉ bù nội bộ','NBNB','hour',8,true,'b',15),
  ('ĐCN','DCN','Đổi ca ngày','CN','none',0,false,'o',16),
  ('ĐCĐ','DCD','Đổi ca đêm','CĐ','none',0,false,'o',17)
on conflict do nothing;

insert into public.lv_holidays (day,name) values
  ('2027-01-01','Tết Dương lịch'),
  ('2027-02-04','Tết Nguyên đán'),('2027-02-05','Tết Nguyên đán'),('2027-02-06','Tết Nguyên đán'),
  ('2027-02-07','Tết Nguyên đán'),('2027-02-08','Tết Nguyên đán'),('2027-02-09','Tết Nguyên đán'),
  ('2027-02-10','Tết Nguyên đán'),
  ('2027-04-16','Giỗ Tổ Hùng Vương'),('2027-04-30','Giải phóng miền Nam')
on conflict do nothing;

insert into public.lv_shift_patterns (id,cycle,anchor,crew_offset,note) values
  (1, array['N','N','Đ','Đ','','','',''], '2027-01-01', 2, 'TẠM theo mockup (docs/11 #5); thay bằng lịch ca thật')
on conflict do nothing;

insert into public.core_settings (key,value) values
  ('leave.deadlines', '{"open":20,"fill":24,"unitHead":25,"manager":27,"annex":28,"note":"TẠM, docs/11 #12"}'::jsonb)
on conflict do nothing;

insert into public.core_role_assignments (employee_id,role,scope_unit_id,valid_from,note)
select '001496','coordinator',null,'2026-12-01'::date,'TẠM theo mockup (docs/11 #1): nhập quỹ phép, xem toàn Xưởng'
where not exists (
  select 1 from public.core_role_assignments r
  where r.role = 'coordinator' and r.valid_to is null);
