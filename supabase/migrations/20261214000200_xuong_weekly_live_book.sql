-- Cổng quản lý Xưởng · Giai đoạn 2 · Báo cáo tuần Hướng 1 (Sổ công việc sống + Chốt tuần + Báo cáo Xưởng)
-- Quy ước repo (docs/13-quy-uoc-du-lieu.md):
--   - Chỉ THÊM bảng mới (cv_*, pr_*) và bổ sung cột cho wr_reports; không đụng bảng BDTT/AM/core_*/lv_*
--   - Chạy lại được (if not exists / add column if not exists / drop policy if exists)
--   - Bật RLS trên mọi bảng mới; KHÔNG tạo policy ghi cho authenticated; ghi qua API server (service_role)
--   - Cấp quyền service_role và thu hồi anon cho mọi bảng/sequence mới

-- ---------- 1. Sổ công việc sống (cv_tasks) ----------
create table if not exists public.cv_tasks (
  id                  uuid primary key default gen_random_uuid(),
  org_unit_id         text not null references public.core_org_units(id),
  kind                text not null check (kind in ('bddk_ton','scdx','phat_sinh','khac','khmt','du_an','chuyen_nganh','tuan_toi')),
  title               text not null default '',
  detail              jsonb not null default '{}'::jsonb,
  assignee_id         text references public.core_employees(id),
  assignee_text       text not null default '',
  created_by          text references public.core_employees(id),
  progress            smallint not null default 0 check (progress >= 0),
  status_text         text not null default '',
  state               text not null default 'mo' check (state in ('mo','xong','huy')),
  closed              boolean not null default false,
  done_at             timestamptz,
  report_to_xuong     boolean not null default false,
  repeat_weekly       boolean not null default false,
  last_confirmed_week text check (last_confirmed_week is null or last_confirmed_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  sort_order          int not null default 0,
  source              text not null default 'web' check (source in ('web','gsheet','wo_import')),
  external_ref        text,
  image_file_ids      uuid[] not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (org_unit_id, source, external_ref)
);

create index if not exists cv_tasks_unit_kind_state_idx
  on public.cv_tasks (org_unit_id, kind, state, sort_order, created_at);
create index if not exists cv_tasks_unit_done_idx
  on public.cv_tasks (org_unit_id, done_at desc)
  where state = 'xong';
create index if not exists cv_tasks_assignee_open_idx
  on public.cv_tasks (assignee_id)
  where state = 'mo' and assignee_id is not null;

-- ---------- 2. Lịch sử cập nhật công việc (cv_task_updates) ----------
create table if not exists public.cv_task_updates (
  id           bigint generated always as identity primary key,
  task_id      uuid not null references public.cv_tasks(id) on delete cascade,
  at           timestamptz not null default now(),
  by_id        text references public.core_employees(id),
  iso_week     text check (iso_week is null or iso_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  progress     smallint,
  status_text  text,
  detail_diff  jsonb,
  state        text,
  no_change    boolean not null default false
);

create index if not exists cv_task_updates_task_at_idx
  on public.cv_task_updates (task_id, at desc);

-- ---------- 3. Bổ sung cột cho wr_reports ----------
alter table public.wr_reports
  add column if not exists bddk_groups jsonb,
  add column if not exists next_week_leaves jsonb;

-- ---------- 4. Báo cáo tuần cấp Xưởng (pr_reports) ----------
create table if not exists public.pr_reports (
  id                 uuid primary key default gen_random_uuid(),
  iso_week           text not null unique check (iso_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  week_start         date not null,
  status             text not null default 'nhap' check (status in ('nhap','cho_qd','da_gui')),
  backlog_text       text not null default '',
  highlights         text not null default '',
  qd_comment         text not null default '',
  submitted_by       text references public.core_employees(id),
  submitted_at       timestamptz,
  approved_by        text references public.core_employees(id),
  approved_at        timestamptz,
  snapshot           jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists pr_reports_week_idx on public.pr_reports (iso_week desc);

-- ---------- 5. RLS (chỉ policy đọc; không có policy ghi cho authenticated) ----------
alter table public.cv_tasks        enable row level security;
alter table public.cv_task_updates enable row level security;
alter table public.pr_reports      enable row level security;

drop policy if exists read_unit on public.cv_tasks;
create policy read_unit on public.cv_tasks for select to authenticated
  using (public.core_can_view_unit(public.core_me(), org_unit_id));

drop policy if exists read_unit on public.cv_task_updates;
create policy read_unit on public.cv_task_updates for select to authenticated
  using (
    exists (
      select 1 from public.cv_tasks t
      where t.id = task_id and public.core_can_view_unit(public.core_me(), t.org_unit_id)
    )
  );

drop policy if exists read_xuong on public.pr_reports;
create policy read_xuong on public.pr_reports for select to authenticated
  using (
    public.core_has_role(public.core_me(), 'manager', null)
    or public.core_has_role(public.core_me(), 'deputy_manager', null)
    or public.core_has_role(public.core_me(), 'coordinator', null)
    or public.core_has_role(public.core_me(), 'unit_head', null)
  );

-- ---------- 6. Quyền Data API: chỉ service_role ----------
do $$
declare r record;
begin
  for r in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and (c.relname like 'cv\_%' or c.relname like 'pr\_%')
      and c.relkind in ('r', 'S')
  loop
    if r.relkind = 'r' then
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
      execute format('revoke all on public.%I from anon', r.relname);
    else
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    end if;
  end loop;
end $$;

-- ---------- 7. Cấu hình mặc định (chỉ thêm khi chưa có) ----------
insert into public.core_settings (key, value) values
  (
    'weekly.active_units',
    '["tbch","tbhtdk","tbdl"]'::jsonb
  ),
  (
    'weekly.bddk_groups',
    '{
      "tbdl": [
        {"code": "BEN-TT", "name": "Bảo dưỡng thiết bị Nhiệt độ - Độ rung"},
        {"code": "HCSC", "name": "Bảo dưỡng thiết bị tổ HC-SC"},
        {"code": "MALL", "name": "Bảo dưỡng thiết bị Mức - Áp - Lưu lượng"},
        {"code": "NPK", "name": "Bảo dưỡng thiết bị NPK"}
      ],
      "tbch": [
        {"code": "DB-XH", "name": "Bảo dưỡng thiết bị Sản phẩm"},
        {"code": "VAN-JB", "name": "Bảo dưỡng thiết bị Van - JB"},
        {"code": "PT", "name": "Bảo dưỡng thiết bị Phân tích"},
        {"code": "NPK", "name": "Bảo dưỡng thiết bị xưởng NPK"}
      ],
      "tbhtdk": [
        {"code": "DCS-ESD-PLC", "name": "Hệ thống DCS / ESD / PLC"},
        {"code": "FG-PCCC", "name": "Hệ thống F&G / PCCC"},
        {"code": "MANG-KHAC", "name": "Hệ thống Mạng / Khác"}
      ],
      "tructa": [
        {"code": "TCDK", "name": "Công tác trực ca điều khiển"}
      ]
    }'::jsonb
  )
on conflict do nothing;
