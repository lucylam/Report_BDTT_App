-- 0001 · Nền tảng: đơn vị, nhân sự, vai trò, cấu hình, nhật ký, tệp, thông báo
-- Nguyên tắc: RLS bật trên mọi bảng. Ghi dữ liệu chỉ qua API server (service role) sau khi
-- module phân quyền trong code kiểm tra. Policy SELECT bên dưới là lớp phòng thủ thứ hai
-- cho trường hợp đọc bằng client của người dùng.
-- KHÔNG lưu CCCD, ngày sinh, địa chỉ nhà.

create extension if not exists pgcrypto;

create table core_org_units (
  id          text primary key,                       -- xdk, tbch, tbhtdk, tbdl, tructa, nvx
  name        text not null,
  short_name  text not null,                          -- viết tắt in trên phụ lục: TBCH, TBHTĐK...
  kind        text not null check (kind in ('xuong','doi','to','nhom')),
  parent_id   text references core_org_units(id),
  sort        smallint not null default 0,
  active      boolean not null default true
);

create table core_employees (
  id            text primary key check (id ~ '^[0-9]{6}$'),   -- mã NV
  full_name     text not null,
  title         text not null,                                -- chức danh: Đội trưởng, Kỹ sư, Kỹ thuật viên...
  work_mode     text not null default 'HC' check (work_mode in ('HC','CA')),
  email         text unique,
  auth_user_id  uuid unique references auth.users(id) on delete set null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table core_employee_assignments (
  employee_id  text not null references core_employees(id),
  org_unit_id  text not null references core_org_units(id),
  crew         smallint check (crew between 1 and 4),         -- kíp trực ca (chỉ Tổ trực ca)
  valid_from   date not null,
  valid_to     date,
  primary key (employee_id, valid_from),
  check (valid_to is null or valid_to >= valid_from)
);
create index core_emp_assign_unit_idx on core_employee_assignments (org_unit_id);

create table core_role_assignments (
  id             bigint generated always as identity primary key,
  employee_id    text not null references core_employees(id),
  role           text not null check (role in ('quan_doc','pho_quan_doc','truong_don_vi','tong_hop','admin')),
  scope_unit_id  text references core_org_units(id),          -- null = toàn Xưởng
  valid_from     date not null default current_date,
  valid_to       date,
  delegated_by   text references core_employees(id),          -- ủy quyền có thời hạn
  note           text,
  check (role <> 'truong_don_vi' or scope_unit_id is not null),
  check (valid_to is null or valid_to >= valid_from)
);
create index core_role_emp_idx on core_role_assignments (employee_id);

create table core_settings (
  key         text primary key,        -- vd: leave.deadlines, wr.cc.tbch, wr.areas.tbdl
  value       jsonb not null,
  updated_by  text references core_employees(id),
  updated_at  timestamptz not null default now()
);

create table core_audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   text references core_employees(id),
  entity     text not null,            -- lv_plan_rows, lv_plans, cv_tasks, wr_reports...
  entity_id  text not null,
  action     text not null,            -- insert, update, delete, approve, return, unlock, send...
  old_value  jsonb,
  new_value  jsonb,
  reason     text
);
create index core_audit_entity_idx on core_audit_log (entity, entity_id, at desc);

create table core_files (
  id          uuid primary key default gen_random_uuid(),
  bucket      text not null,
  path        text not null,
  mime        text,
  size_bytes  bigint,
  entity      text,
  entity_id   text,
  created_by  text references core_employees(id),
  created_at  timestamptz not null default now(),
  unique (bucket, path)
);

create table core_notifications (
  id           bigint generated always as identity primary key,
  employee_id  text not null references core_employees(id),
  kind         text not null,
  title        text not null,
  body         text,
  link         text,
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  emailed_at   timestamptz
);
create index core_notif_emp_idx on core_notifications (employee_id, read_at);

-- ---------- Hàm tiện ích ----------
create or replace function core_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger core_employees_touch before update on core_employees for each row execute function core_touch();

-- Nhân viên ứng với người đăng nhập (client của người dùng)
create or replace function core_me() returns text
language sql stable security definer set search_path = public as $$
  select id from core_employees where auth_user_id = auth.uid() and active
$$;

-- Đơn vị của một người tại một ngày
create or replace function core_unit_of(emp text, d date default current_date) returns text
language sql stable security definer set search_path = public as $$
  select org_unit_id from core_employee_assignments
  where employee_id = emp and valid_from <= d and (valid_to is null or valid_to >= d)
  order by valid_from desc limit 1
$$;

-- Có vai trò r (còn hiệu lực) trên đơn vị unit? unit null = bất kỳ phạm vi nào
create or replace function core_has_role(emp text, r text, unit text default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from core_role_assignments
    where employee_id = emp and role = r
      and valid_from <= current_date and (valid_to is null or valid_to >= current_date)
      and (scope_unit_id is null or unit is null or scope_unit_id = unit))
$$;

create or replace function core_is_xuong_viewer(emp text) returns boolean
language sql stable security definer set search_path = public as $$
  select core_has_role(emp,'quan_doc') or core_has_role(emp,'pho_quan_doc') or core_has_role(emp,'tong_hop')
$$;

create or replace function core_can_view_unit(emp text, unit text) returns boolean
language sql stable security definer set search_path = public as $$
  select core_unit_of(emp) = unit or core_is_xuong_viewer(emp) or core_has_role(emp,'truong_don_vi',unit)
$$;

-- ---------- RLS ----------
alter table core_org_units            enable row level security;
alter table core_employees            enable row level security;
alter table core_employee_assignments enable row level security;
alter table core_role_assignments     enable row level security;
alter table core_settings             enable row level security;
alter table core_audit_log            enable row level security;
alter table core_files                enable row level security;
alter table core_notifications        enable row level security;

create policy read_all on core_org_units            for select to authenticated using (true);
create policy read_all on core_employees            for select to authenticated using (true);
create policy read_all on core_employee_assignments for select to authenticated using (true);
create policy read_own on core_role_assignments     for select to authenticated
  using (employee_id = core_me() or core_has_role(core_me(),'quan_doc') or core_has_role(core_me(),'admin'));
create policy read_all on core_settings             for select to authenticated using (true);
-- Nhật ký chứa giá trị cũ/mới (có ghi chú nơi nghỉ...) → chỉ QĐ đọc; admin KHÔNG đọc.
create policy read_qd  on core_audit_log            for select to authenticated
  using (core_has_role(core_me(),'quan_doc'));
create policy read_own on core_notifications        for select to authenticated using (employee_id = core_me());
-- core_files: chỉ đọc qua URL ký từ server (không policy).
