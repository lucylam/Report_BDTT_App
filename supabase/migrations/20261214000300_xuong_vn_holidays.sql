-- Bổ sung đầy đủ ngày nghỉ lễ chính thức của Việt Nam 2026–2028 vào lv_holidays (idempotent)
insert into public.lv_holidays (day, name) values
  -- 2026
  ('2026-01-01', 'Tết Dương lịch'),
  ('2026-02-16', 'Tết Nguyên đán Bính Ngọ (29 Tết)'),
  ('2026-02-17', 'Tết Nguyên đán Bính Ngọ (Mùng 1)'),
  ('2026-02-18', 'Tết Nguyên đán Bính Ngọ (Mùng 2)'),
  ('2026-02-19', 'Tết Nguyên đán Bính Ngọ (Mùng 3)'),
  ('2026-02-20', 'Tết Nguyên đán Bính Ngọ (Mùng 4)'),
  ('2026-04-26', 'Giỗ Tổ Hùng Vương (10/3 ÂL)'),
  ('2026-04-27', 'Nghỉ bù Giỗ Tổ Hùng Vương'),
  ('2026-04-30', 'Ngày Chiến thắng (30/4)'),
  ('2026-05-01', 'Ngày Quốc tế Lao động (1/5)'),
  ('2026-09-01', 'Nghỉ lễ Quốc khánh'),
  ('2026-09-02', 'Ngày Quốc khánh (2/9)'),
  -- 2027 (bổ sung các ngày còn thiếu)
  ('2027-05-01', 'Ngày Quốc tế Lao động (1/5)'),
  ('2027-05-03', 'Nghỉ bù Quốc tế Lao động'),
  ('2027-09-02', 'Ngày Quốc khánh (2/9)'),
  ('2027-09-03', 'Nghỉ lễ Quốc khánh'),
  -- 2028
  ('2028-01-01', 'Tết Dương lịch'),
  ('2028-01-03', 'Nghỉ bù Tết Dương lịch'),
  ('2028-01-25', 'Tết Nguyên đán Mậu Thân (29 Tết)'),
  ('2028-01-26', 'Tết Nguyên đán Mậu Thân (Mùng 1)'),
  ('2028-01-27', 'Tết Nguyên đán Mậu Thân (Mùng 2)'),
  ('2028-01-28', 'Tết Nguyên đán Mậu Thân (Mùng 3)'),
  ('2028-01-29', 'Tết Nguyên đán Mậu Thân (Mùng 4)'),
  ('2028-04-04', 'Giỗ Tổ Hùng Vương (10/3 ÂL)'),
  ('2028-04-30', 'Ngày Chiến thắng (30/4)'),
  ('2028-05-01', 'Ngày Quốc tế Lao động (1/5)'),
  ('2028-09-01', 'Nghỉ lễ Quốc khánh'),
  ('2028-09-02', 'Ngày Quốc khánh (2/9)')
on conflict (day) do nothing;
