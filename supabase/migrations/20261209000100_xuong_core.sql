-- Cổng quản lý Xưởng Điều khiển · Giai đoạn 0 · Nền tảng (core_*)
-- Nguồn: docs/cong-quan-ly-xuong/supabase/migrations/0001_core.sql, viết lại theo quy ước repo:
--   - chỉ THÊM bảng/hàm mới tiền tố core_, không đụng bảng BDTT/AM
--   - chạy lại được (if not exists / create or replace / drop policy if exists)
--   - ngày hiệu lực theo giờ Việt Nam (core_today), không theo UTC
--   - hàm security definer không mở cho anon
--   - tên bảng/cột/giá trị mã tiếng Anh; cột chuẩn created_*/updated_*; luồng duyệt chung core_approvals
--     (quy ước: docs/cong-quan-ly-xuong/docs/13-quy-uoc-du-lieu.md)
-- Nguyên tắc: RLS bật trên mọi bảng. Ghi dữ liệu chỉ qua API server (service role) sau khi
-- lib/xuong/permissions.ts kiểm quyền. Policy SELECT là lớp phòng thủ thứ hai.
-- WebApp_BDTT không dùng phiên Supabase Auth nên auth.uid() rỗng → core_me() luôn null khi chạy app;
-- policy SELECT vì vậy chỉ còn tác dụng chặn đọc từ client. Đọc/ghi đều qua server.
-- KHÔNG lưu CCCD, ngày sinh, địa chỉ nhà.

-- ---------- Bảng ----------
create table if not exists public.core_org_units (
  id          text primary key,                       -- xdk, tbch, tbhtdk, tbdl, tructa, nvx
  name        text not null,
  short_name  text not null,                          -- viết tắt in trên phụ lục: TBCH, TBHTĐK...
  kind        text not null check (kind in ('workshop','team','section','group')),
  parent_id   text references public.core_org_units(id),
  sort        smallint not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  text,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

create table if not exists public.core_employees (
  id            text primary key check (id ~ '^[0-9]{6}$'),   -- mã NV
  full_name     text not null,
  title         text not null,                                -- chức danh thật
  work_mode     text not null default 'office' check (work_mode in ('office','shift')),  -- HC / trực ca
  email         text unique,
  auth_user_id  uuid unique references auth.users(id) on delete set null,  -- = public.profiles.id của tài khoản BDTT
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    text,
  updated_at    timestamptz not null default now(),
  updated_by    text
);
-- created_by/updated_by của 2 bảng trên trỏ core_employees: thêm khóa ngoại sau khi có bảng
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'core_org_units_created_by_fkey') then
    alter table public.core_org_units add constraint core_org_units_created_by_fkey foreign key (created_by) references public.core_employees(id);
    alter table public.core_org_units add constraint core_org_units_updated_by_fkey foreign key (updated_by) references public.core_employees(id);
    alter table public.core_employees add constraint core_employees_created_by_fkey foreign key (created_by) references public.core_employees(id);
    alter table public.core_employees add constraint core_employees_updated_by_fkey foreign key (updated_by) references public.core_employees(id);
  end if;
end $$;
comment on column public.core_employees.auth_user_id is
  'Tài khoản đăng nhập BDTT: bằng public.profiles.id (cùng uuid với auth.users.id). Nối theo profiles.employee_code = id.';

create table if not exists public.core_employee_assignments (
  employee_id  text not null references public.core_employees(id),
  org_unit_id  text not null references public.core_org_units(id),
  crew         smallint check (crew between 1 and 4),         -- kíp trực ca (chỉ Tổ trực ca)
  valid_from   date not null,
  valid_to     date,
  created_at   timestamptz not null default now(),
  created_by   text references public.core_employees(id),
  updated_at   timestamptz not null default now(),
  updated_by   text references public.core_employees(id),
  primary key (employee_id, valid_from),
  check (valid_to is null or valid_to >= valid_from)
);
create index if not exists core_emp_assign_unit_idx on public.core_employee_assignments (org_unit_id);

create table if not exists public.core_settings (
  key         text primary key,        -- vd: leave.deadlines, wr.cc.tbch, wr.areas.tbdl
  value       jsonb not null,
  created_at  timestamptz not null default now(),
  created_by  text references public.core_employees(id),
  updated_at  timestamptz not null default now(),
  updated_by  text references public.core_employees(id)
);

create table if not exists public.core_audit_log (
  id          bigint generated always as identity primary key,
  entity      text not null,            -- lv_plan_rows, lv_plans, task_items, wr_reports, core_role_assignments...
  entity_id   text not null,
  action      text not null,            -- insert, update, delete, approve, return, reopen, submit...
  old_value   jsonb,
  new_value   jsonb,
  reason      text,
  created_at  timestamptz not null default now(),
  created_by  text references public.core_employees(id)   -- null = hệ thống/migration
);
create index if not exists core_audit_entity_idx on public.core_audit_log (entity, entity_id, created_at desc);

-- Luồng duyệt chung cho mọi module (docs/13 mục 3): bảng nghiệp vụ chỉ giữ status.
create table if not exists public.core_approvals (
  id          uuid primary key default gen_random_uuid(),
  entity      text not null,            -- lv_plans, wr_reports, lv_change_requests...
  entity_id   uuid not null,
  action      text not null check (action in ('submit','approve','return','reject','reopen')),
  level       smallint check (level between 1 and 2),   -- 1 = trưởng đơn vị, 2 = Quản đốc
  reason      text,
  created_at  timestamptz not null default now(),
  created_by  text references public.core_employees(id),
  check (action not in ('return','reject','reopen') or btrim(coalesce(reason,'')) <> '')
);
create index if not exists core_approvals_entity_idx on public.core_approvals (entity, entity_id, created_at);

create table if not exists public.core_files (
  id          uuid primary key default gen_random_uuid(),
  bucket      text not null,
  path        text not null,
  mime        text,
  size_bytes  bigint,
  entity      text,
  entity_id   text,
  created_by  text references public.core_employees(id),
  created_at  timestamptz not null default now(),
  unique (bucket, path)
);

create table if not exists public.core_notifications (
  id           bigint generated always as identity primary key,
  employee_id  text not null references public.core_employees(id),
  kind         text not null,
  title        text not null,
  body         text,
  link         text,
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  emailed_at   timestamptz,
  created_by   text references public.core_employees(id)   -- người/thao tác sinh thông báo; null = hệ thống
);
create index if not exists core_notif_emp_idx on public.core_notifications (employee_id, read_at);

-- ---------- Hàm tiện ích ----------
-- Ngày hôm nay theo giờ Việt Nam (DB chạy UTC; tránh lệch 7 giờ quanh nửa đêm)
create or replace function public.core_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Ho_Chi_Minh')::date
$$;

create table if not exists public.core_role_assignments (
  id             uuid primary key default gen_random_uuid(),
  employee_id    text not null references public.core_employees(id),
  role           text not null check (role in ('manager','deputy_manager','unit_head','coordinator','admin')),
  scope_unit_id  text references public.core_org_units(id),   -- null = toàn Xưởng
  valid_from     date not null default public.core_today(),
  valid_to       date,
  delegated_by   text references public.core_employees(id),   -- ủy quyền có thời hạn
  note           text,
  created_at     timestamptz not null default now(),
  created_by     text references public.core_employees(id),
  updated_at     timestamptz not null default now(),
  updated_by     text references public.core_employees(id),
  check (role <> 'unit_head' or scope_unit_id is not null),
  check (valid_to is null or valid_to >= valid_from)
);
create index if not exists core_role_emp_idx on public.core_role_assignments (employee_id);

create or replace function public.core_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
-- updated_at tự đặt trên mọi bảng core_ có cột này
do $$
declare t text;
begin
  foreach t in array array['core_org_units','core_employees','core_employee_assignments','core_role_assignments','core_settings'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.core_touch()', t || '_touch', t);
  end loop;
end $$;

-- Nhân viên ứng với người đăng nhập bằng phiên Supabase Auth (WebApp_BDTT hiện không dùng → null)
create or replace function public.core_me() returns text
language sql stable security definer set search_path = public as $$
  select id from public.core_employees where auth_user_id = auth.uid() and active
$$;

-- Đơn vị của một người tại một ngày
create or replace function public.core_unit_of(emp text, d date default null) returns text
language sql stable security definer set search_path = public as $$
  select org_unit_id from public.core_employee_assignments
  where employee_id = emp
    and valid_from <= coalesce(d, public.core_today())
    and (valid_to is null or valid_to >= coalesce(d, public.core_today()))
  order by valid_from desc limit 1
$$;

-- Có vai trò r (còn hiệu lực hôm nay) trên đơn vị unit? unit null = bất kỳ phạm vi nào
create or replace function public.core_has_role(emp text, r text, unit text default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.core_role_assignments
    where employee_id = emp and role = r
      and valid_from <= public.core_today()
      and (valid_to is null or valid_to >= public.core_today())
      and (scope_unit_id is null or unit is null or scope_unit_id = unit))
$$;

create or replace function public.core_is_xuong_viewer(emp text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.core_has_role(emp,'manager') or public.core_has_role(emp,'deputy_manager')
      or public.core_has_role(emp,'coordinator')
$$;

create or replace function public.core_can_view_unit(emp text, unit text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.core_unit_of(emp) = unit or public.core_is_xuong_viewer(emp)
      or public.core_has_role(emp,'unit_head',unit)
$$;

-- Không mở hàm security definer cho anon (PostgREST /rpc)
revoke execute on function public.core_me()                          from public, anon;
revoke execute on function public.core_unit_of(text, date)           from public, anon;
revoke execute on function public.core_has_role(text, text, text)    from public, anon;
revoke execute on function public.core_is_xuong_viewer(text)         from public, anon;
revoke execute on function public.core_can_view_unit(text, text)     from public, anon;
grant  execute on function public.core_me()                          to authenticated, service_role;
grant  execute on function public.core_unit_of(text, date)           to authenticated, service_role;
grant  execute on function public.core_has_role(text, text, text)    to authenticated, service_role;
grant  execute on function public.core_is_xuong_viewer(text)         to authenticated, service_role;
grant  execute on function public.core_can_view_unit(text, text)     to authenticated, service_role;

-- ---------- RLS ----------
alter table public.core_org_units            enable row level security;
alter table public.core_employees            enable row level security;
alter table public.core_employee_assignments enable row level security;
alter table public.core_role_assignments     enable row level security;
alter table public.core_settings             enable row level security;
alter table public.core_audit_log            enable row level security;
alter table public.core_files                enable row level security;
alter table public.core_notifications        enable row level security;
alter table public.core_approvals            enable row level security;

-- Chỉ policy SELECT cho authenticated; KHÔNG có policy ghi → client không ghi được.
drop policy if exists read_all on public.core_org_units;
create policy read_all on public.core_org_units for select to authenticated using (true);
drop policy if exists read_all on public.core_employees;
create policy read_all on public.core_employees for select to authenticated using (true);
drop policy if exists read_all on public.core_employee_assignments;
create policy read_all on public.core_employee_assignments for select to authenticated using (true);
drop policy if exists read_own on public.core_role_assignments;
create policy read_own on public.core_role_assignments for select to authenticated
  using (employee_id = public.core_me() or public.core_has_role(public.core_me(),'manager')
         or public.core_has_role(public.core_me(),'admin'));
drop policy if exists read_all on public.core_settings;
create policy read_all on public.core_settings for select to authenticated using (true);
-- Nhật ký chứa giá trị cũ/mới (có ghi chú nơi nghỉ...) → chỉ QĐ đọc; admin KHÔNG đọc.
drop policy if exists read_qd on public.core_audit_log;
create policy read_qd on public.core_audit_log for select to authenticated
  using (public.core_has_role(public.core_me(),'manager'));
drop policy if exists read_own on public.core_notifications;
create policy read_own on public.core_notifications for select to authenticated
  using (employee_id = public.core_me());
-- core_files: chỉ đọc qua URL ký từ server (không policy).
-- core_approvals: chỉ server đọc (ghép với bảng nghiệp vụ sau khi kiểm quyền), không policy.
