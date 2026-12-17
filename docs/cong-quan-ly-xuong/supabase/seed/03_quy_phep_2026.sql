-- Quỹ phép năm 2026 THẬT của 55 CBCNV Xưởng Điều khiển (bảng anh Vinh gửi 17/12/2026).
-- Mốc bắt đầu dùng web: 12/2026. opening_days/opening_comp_hours = còn lại đến hết tháng 11/2026.
-- Số "còn lại" sau đó do web tính từ bảng tháng đã duyệt (không lưu).
-- CHỈ CHẠY TRÊN PRODUCTION KHI anh Vinh đồng ý và đã có backup thử khôi phục. Chạy lại được (ghi đè).
-- Dữ liệu này khớp lib/xuong/leave/balances2026.ts (tests/xuong-leave-balances-seed.test.ts).

begin;

insert into public.lv_balances (employee_id, year, entitled_days, start_month, opening_days, opening_comp_hours, note) values
  ('000126', 2026, 33.5, '2026-12-01', 22, 12, null),-- tbch
  ('000333', 2026, 31.5, '2026-12-01', 21.5, 8, null),-- tbch
  ('000246', 2026, 27, '2026-12-01', 12, 3, null),-- tbch
  ('000172', 2026, 35.5, '2026-12-01', 13.5, 8, null),-- tbch
  ('000247', 2026, 39, '2026-12-01', 14, 0.5, null),-- tbch
  ('001038', 2026, 36.5, '2026-12-01', 28.5, 265, null),-- tbch
  ('000331', 2026, 30.5, '2026-12-01', 8.5, 7.5, null),-- tbch
  ('000469', 2026, 30.5, '2026-12-01', 9.5, 15, null),-- tbch
  ('000466', 2026, 30, '2026-12-01', 13.5, 2.5, null),-- tbch
  ('001270', 2026, 24.5, '2026-12-01', 11.5, 32, null),-- tbch
  ('001088', 2026, 25, '2026-12-01', 10, 2.5, null),-- tbch
  ('000465', 2026, 38.5, '2026-12-01', 7, 10.5, null),-- tbch
  ('001416', 2026, 24, '2026-12-01', 9, 1, null),-- tbch
  ('001422', 2026, 21.5, '2026-12-01', 0.5, 0, null),-- tbch
  ('000125', 2026, 35.5, '2026-12-01', 22, 0, null),-- tbhtdk
  ('000128', 2026, 41, '2026-12-01', 26.5, 0, null),-- tbhtdk
  ('001124', 2026, 54, '2026-12-01', 36, 0, null),-- tbhtdk
  ('001262', 2026, 40.5, '2026-12-01', 32, 0, null),-- tbhtdk
  ('001207', 2026, 20.5, '2026-12-01', 3.5, 0, null),-- tbhtdk
  ('000470', 2026, 24, '2026-12-01', 0.5, 0, null),-- tbhtdk
  ('001298', 2026, 27.5, '2026-12-01', 11.5, 0, null),-- tbhtdk
  ('000330', 2026, 30.5, '2026-12-01', 9, 0, null),-- tbhtdk
  ('001373', 2026, 29.5, '2026-12-01', 8.5, 0, null),-- tbhtdk
  ('001304', 2026, 29.5, '2026-12-01', 10.5, 0, null),-- tbhtdk
  ('000101', 2026, 34.5, '2026-12-01', 19.5, 0, null),-- nvx
  ('000326', 2026, 28, '2026-12-01', 11, 0, null),-- nvx
  ('000685', 2026, 22, '2026-12-01', 4, 1, null),-- nvx
  ('001496', 2026, 14, '2026-12-01', 6, 0, null),-- nvx
  ('001506', 2026, 14, '2026-12-01', 8, 0, null),-- nvx
  ('000332', 2026, 33.5, '2026-12-01', 20, 1.5, 'Bảng TBĐL: còn lại 16 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000334', 2026, 38, '2026-12-01', 21, 11.5, 'Bảng TBĐL: còn lại 17 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000248', 2026, 35.5, '2026-12-01', 23.5, 4, 'Bảng TBĐL: còn lại 19.5 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000350', 2026, 27.5, '2026-12-01', 6.5, 6.5, 'Bảng TBĐL: còn lại 5.5 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000329', 2026, 29, '2026-12-01', 11, 0, 'Bảng TBĐL: còn lại 9 + nghỉ T12 2 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('001261', 2026, 22.5, '2026-12-01', 5.5, 7, 'Bảng TBĐL: còn lại 5.5 + nghỉ T12 0 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('001160', 2026, 22, '2026-12-01', 8.5, 2.5, 'Bảng TBĐL: còn lại 5.5 + nghỉ T12 3 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000682', 2026, 28, '2026-12-01', 12.5, 2, 'Bảng TBĐL: còn lại 11.5 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('001068', 2026, 23.5, '2026-12-01', 5, 1.5, 'Bảng TBĐL: còn lại 4 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('001382', 2026, 26.5, '2026-12-01', 13, 0, 'Bảng TBĐL: còn lại 12 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000881', 2026, 32, '2026-12-01', 17, 14.5, 'Bảng TBĐL: còn lại 13 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('001260', 2026, 29.5, '2026-12-01', 10.5, 25, 'Bảng TBĐL: còn lại 10.5 + nghỉ T12 0 (tạm hiểu còn lại đã trừ T12)'),-- tbdl
  ('000099', 2026, 27.5, '2026-12-01', 14, 84, 'Giờ nghỉ bù = NBNB 0 + off ca 84'),-- tructa
  ('000467', 2026, 30.5, '2026-12-01', 15.5, 184.5, 'Giờ nghỉ bù = NBNB 16.5 + off ca 168'),-- tructa
  ('000327', 2026, 34, '2026-12-01', 10, 69, 'Giờ nghỉ bù = NBNB 21 + off ca 48'),-- tructa
  ('000935', 2026, 23.5, '2026-12-01', 2.5, 36.5, 'Giờ nghỉ bù = NBNB 12.5 + off ca 24'),-- tructa
  ('000100', 2026, 39, '2026-12-01', 26.5, 72, 'Giờ nghỉ bù = NBNB 0 + off ca 72'),-- tructa
  ('000328', 2026, 34.5, '2026-12-01', 25, 66.5, 'Giờ nghỉ bù = NBNB 18.5 + off ca 48'),-- tructa
  ('001083', 2026, 29.5, '2026-12-01', 2.5, 96.5, 'Giờ nghỉ bù = NBNB 8.5 + off ca 88'),-- tructa
  ('000097', 2026, 34.5, '2026-12-01', 9, 0, 'Giờ nghỉ bù = NBNB 0 + off ca 0'),-- tructa
  ('000472', 2026, 38.5, '2026-12-01', 23.5, 36, 'Giờ nghỉ bù = NBNB 0 + off ca 36'),-- tructa
  ('000952', 2026, 23, '2026-12-01', 6.5, 108, 'Giờ nghỉ bù = NBNB 0 + off ca 108'),-- tructa
  ('000103', 2026, 40.5, '2026-12-01', 30, 118, 'Giờ nghỉ bù = NBNB 30 + off ca 88'),-- tructa
  ('000471', 2026, 28.5, '2026-12-01', 12, 12, 'Giờ nghỉ bù = NBNB 0 + off ca 12'),-- tructa
  ('001303', 2026, 24.5, '2026-12-01', 6.5, 36, 'Giờ nghỉ bù = NBNB 0 + off ca 36'),-- tructa
  ('000473', 2026, 31.5, '2026-12-01', 13.5, 26, 'Giờ nghỉ bù = NBNB 14 + off ca 12') -- tructa
on conflict (employee_id, year) do update set
  entitled_days = excluded.entitled_days,
  start_month = excluded.start_month,
  opening_days = excluded.opening_days,
  opening_comp_hours = excluded.opening_comp_hours,
  note = excluded.note,
  updated_at = now();

insert into public.core_audit_log (entity, entity_id, action, new_value, reason)
values ('lv_balances', '2026', 'import', jsonb_build_object('rows', 55, 'start_month', '2026-12-01'),
        'Nạp quỹ phép 2026 thật 55 CBCNV (bảng anh Vinh gửi 17/12/2026)');

commit;
