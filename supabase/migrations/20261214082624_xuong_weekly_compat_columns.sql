-- Bản đã chạy trên production BDTT_WebApp ngày 14/12/2026 (version 20261214082624),
-- trước đây không có file trong repo. Đưa vào repo để repo khớp production; giữ nguyên SQL.
-- Cột tương thích cho dữ liệu/code cũ của wr_reports và wr_gsheet_sources.
-- Ghi chú: production còn bảng cũ public.wr_month_numbers (tạo kèm bản 20261214081914);
-- repo dùng public.wr_pm_monthly (docs/13). Bỏ bảng cũ là việc riêng, cần anh Vinh đồng ý.
alter table public.wr_reports
  add column if not exists bddk_kh int check (bddk_kh >= 0),
  add column if not exists bddk_th int check (bddk_th >= 0),
  add column if not exists scdx_total int check (scdx_total >= 0),
  add column if not exists scdx_dat int check (scdx_dat >= 0),
  add column if not exists scdx_chua_dat int check (scdx_chua_dat >= 0),
  add column if not exists scdx_theo_doi int check (scdx_theo_doi >= 0),
  add column if not exists comment text not null default '',
  add column if not exists proposal text not null default '',
  add column if not exists proposal_to_xuong boolean not null default false,
  add column if not exists sent_at timestamptz,
  add column if not exists sent_by text references public.core_employees(id),
  add column if not exists received_at timestamptz,
  add column if not exists received_by text references public.core_employees(id),
  add column if not exists returned_at timestamptz,
  add column if not exists returned_by text references public.core_employees(id),
  add column if not exists return_reason text;

alter table public.wr_gsheet_sources
  add column if not exists enabled boolean not null default true;

-- Cập nhật PostgREST schema cache
notify pgrst, 'reload schema';
