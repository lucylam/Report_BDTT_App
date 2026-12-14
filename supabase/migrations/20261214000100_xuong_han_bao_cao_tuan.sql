-- Cổng Xưởng · GĐ1T · Hạn gửi báo cáo tuần đội: T5 17:00 (anh Vinh chọn 14/12/2026, docs/11 #13).
-- Báo cáo thật của 3 đội ký thứ Năm. Chỉ đổi cấu hình, không đổi bảng. Chạy lại nhiều lần được.
insert into public.core_settings (key, value) values
  ('weekly.deadline', '{"weekday":4,"time":"17:00","note":"Chốt 14/12/2026, docs/11 #13"}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();
