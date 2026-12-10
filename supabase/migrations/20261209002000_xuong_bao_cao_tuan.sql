-- Cổng quản lý Xưởng · Giai đoạn 1T · Báo cáo tuần chuyển tiếp (đọc Google Sheet theo mẫu chung)
-- Nguồn: docs/cong-quan-ly-xuong/supabase/migrations/0004_reports.sql (phần wr_*), viết lại theo quy ước repo:
--   - chỉ THÊM bảng mới tiền tố wr_, không đụng bảng BDTT/AM, không đổi bảng core_*/lv_*
--   - chạy lại được (if not exists / add column if not exists / drop policy if exists)
--   - cấp quyền service_role (Supabase không tự cấp cho bảng mới, changelog 45329)
-- Bổ sung so với gói (giai đoạn chuyển tiếp, docs/06 mục 6):
--   - wr_reports.data: nội dung đọc từ sheet lần đồng bộ gần nhất (10 mục, theo ID của đội);
--     snapshot: đóng băng khi Đội trưởng gửi (xem tuần cũ = đọc snapshot, docs/06 mục 5)
--   - wr_reports.synced_*, sheet_checksum, error_count; wr_gsheet_sources.active
-- Báo cáo Xưởng (duyệt + email GĐNM) để giai đoạn 3; 1T tính Tổng quan Xưởng từ báo cáo đội.
-- Quy ước dữ liệu (docs/13): tên tiếng Anh, cột chuẩn, status chung; gửi/nhận/trả lại ghi core_approvals.
-- Số BDĐK/SCĐX của tuần nằm trong data/snapshot (JSON khóa tiếng Anh), không tách cột.
-- Nguyên tắc: RLS bật mọi bảng; không có policy ghi. Ghi qua API server (service role) sau khi
-- lib/xuong/permissions.ts kiểm quyền; mọi đồng bộ/gửi/nhận/trả lại/đổi nguồn ghi core_audit_log.
-- Không lưu %: %, nhịp đều, ngày làm việc còn lại tính trong lib/xuong/weekly/compute.ts.

-- ---------- Bảng ----------
create table if not exists public.wr_reports (
  id                 uuid primary key default gen_random_uuid(),
  org_unit_id        text not null references public.core_org_units(id),
  iso_week           text not null check (iso_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  week_start         date not null,                 -- thứ Hai
  -- draft: đang soạn · pending: đã gửi, chờ QĐ · approved: QĐ đã nhận · returned: bị trả lại
  status             text not null default 'draft' check (status in ('draft','pending','approved','returned')),
  cutoff_date        date,                          -- ngày chốt số BDĐK
  late_minutes       int,                           -- số phút trễ hạn, chốt lúc gửi
  snapshot           jsonb,                         -- đóng băng khi gửi
  source             text not null default 'gsheet' check (source in ('web','gsheet','xlsx')),
  data               jsonb,                         -- nội dung đồng bộ gần nhất (chưa gửi)
  synced_at          timestamptz,
  synced_by          text references public.core_employees(id),
  sheet_checksum     text,
  error_count        int not null default 0,
  created_at         timestamptz not null default now(),
  created_by         text references public.core_employees(id),
  updated_at         timestamptz not null default now(),
  updated_by         text references public.core_employees(id),
  unique (org_unit_id, iso_week)
);
create index if not exists wr_reports_week_idx on public.wr_reports (iso_week);

-- KH/TH BDĐK (bảo dưỡng định kỳ) theo tháng cho lũy kế năm (đọc từ tab 2_LuyKeNam)
create table if not exists public.wr_pm_monthly (
  org_unit_id  text not null references public.core_org_units(id),
  month        date not null check (extract(day from month) = 1),
  planned      int not null check (planned >= 0),
  done         int not null check (done >= 0),
  created_at   timestamptz not null default now(),
  created_by   text references public.core_employees(id),
  updated_at   timestamptz not null default now(),
  updated_by   text references public.core_employees(id),
  primary key (org_unit_id, month)
);

-- Nguồn Google Sheet theo mẫu chung của từng đội (chỉ server đọc)
create table if not exists public.wr_gsheet_sources (
  org_unit_id   text primary key references public.core_org_units(id),
  sheet_id      text not null,
  active        boolean not null default true,
  last_sync_at  timestamptz,
  last_status   text check (last_status in ('ok','error')),
  last_errors   jsonb,                              -- [{tab, row, col, msg, level}]
  created_at    timestamptz not null default now(),
  created_by    text references public.core_employees(id),
  updated_at    timestamptz not null default now(),
  updated_by    text references public.core_employees(id)
);

do $$
declare t text;
begin
  foreach t in array array['wr_reports','wr_pm_monthly','wr_gsheet_sources'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.core_touch()', t || '_touch', t);
  end loop;
end $$;

-- ---------- RLS ----------
alter table public.wr_reports        enable row level security;
alter table public.wr_pm_monthly     enable row level security;
alter table public.wr_gsheet_sources enable row level security;

-- Chỉ policy SELECT (lớp chặn thứ hai; app đọc qua server). KHÔNG có policy ghi.
drop policy if exists read_unit on public.wr_reports;
create policy read_unit on public.wr_reports for select to authenticated
  using (public.core_can_view_unit(public.core_me(), org_unit_id));
drop policy if exists read_unit on public.wr_pm_monthly;
create policy read_unit on public.wr_pm_monthly for select to authenticated
  using (public.core_can_view_unit(public.core_me(), org_unit_id));
-- wr_gsheet_sources: chỉ server.

-- ---------- Quyền Data API: chỉ service_role ----------
do $$
declare r record;
begin
  for r in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'wr\_%' and c.relkind in ('r', 'S')
  loop
    if r.relkind = 'r' then
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
      execute format('revoke all on public.%I from anon', r.relname);
    else
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    end if;
  end loop;
end $$;

-- ---------- Cấu hình TẠM (docs/11 #13) ----------
-- Hạn gửi báo cáo đội: T6 14:00 (weekday 5 = thứ Sáu). Chỉ thêm khi chưa có.
insert into public.core_settings (key, value) values
  ('weekly.deadline', '{"weekday":5,"time":"14:00","note":"TẠM, docs/11 #13"}'::jsonb)
on conflict do nothing;
