-- Bản đã chạy trên production BDTT_WebApp ngày 14/12/2026 (version 20261214082653),
-- trước đây không có file trong repo. Đưa vào repo để repo khớp production; giữ nguyên SQL.
-- Cho wr_reports.status nhận cả giá trị cũ (tiếng Việt) lẫn mới (tiếng Anh, docs/13).
alter table public.wr_reports drop constraint if exists wr_reports_status_check;
alter table public.wr_reports
  add constraint wr_reports_status_check
  check (status in ('nhap','da_gui','da_nhan','tra_lai','draft','pending','approved','returned'));
alter table public.wr_reports alter column status set default 'nhap';
notify pgrst, 'reload schema';
