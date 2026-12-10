-- Seed kế hoạch nghỉ phép: danh mục mã (tờ trình 12/2026), ngày lễ 2027 (GIẢ ĐỊNH, cần đối chiếu
-- lịch nghỉ chính thức), lịch ca (GIẢ ĐỊNH, cần lịch ca thật của Tổ trực ca).

insert into lv_codes (code,typing_key,name,sum_col,quota,quota_amount,away,legend_style,sort) values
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
  ('ĐCĐ','DCD','Đổi ca đêm','CĐ','none',0,false,'o',17);

insert into lv_holidays (day,name) values
  ('2027-01-01','Tết Dương lịch'),
  ('2027-02-04','Tết Nguyên đán'),('2027-02-05','Tết Nguyên đán'),('2027-02-06','Tết Nguyên đán'),
  ('2027-02-07','Tết Nguyên đán'),('2027-02-08','Tết Nguyên đán'),('2027-02-09','Tết Nguyên đán'),
  ('2027-02-10','Tết Nguyên đán'),
  ('2027-04-16','Giỗ Tổ Hùng Vương'),('2027-04-30','Giải phóng miền Nam');

insert into lv_shift_patterns (id,cycle,anchor,crew_offset,note) values
  (1, array['N','N','Đ','Đ','','','',''], '2027-01-01', 2, 'GIẢ ĐỊNH theo mockup; thay bằng lịch ca thật');
