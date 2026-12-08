-- 0002 · Kế hoạch làm việc / nghỉ phép tháng (docs/03, docs/04)

create table lv_codes (
  code          text primary key,                 -- NM, N, Đ, H, O/H, NBL, HT, CT, VP, ĐT, P, ĐB, RO, NBN, NBNB, ĐCN, ĐCĐ
  typing_key    text not null unique,             -- gõ không dấu: D, DB, DT, OH, DCN, DCD...
  name          text not null,
  sum_col       text check (sum_col in ('HC','VP','CN','CĐ','HTCT','TĐT','P','ĐB','NBN','NBNB','H','RO','BDTT')),
  quota         text not null default 'none' check (quota in ('none','day','hour')),
  quota_amount  numeric(4,1) not null default 0,  -- P: 1 ngày; NBN/NBNB: 8 giờ
  away          boolean not null default false,   -- vắng mặt tại nhà máy (tra cứu)
  legend_style  text,                             -- lớp màu trên phụ lục: b, vp, dt, ct, o, n, d, r, k
  sort          smallint not null,
  active        boolean not null default true
);

create table lv_holidays (
  day   date primary key,
  name  text not null
);

-- Lịch ca: ca của kíp k (1..4) ngày d = cycle[((d - anchor) + (k-1)*crew_offset) mod len]
create table lv_shift_patterns (
  id            smallint primary key default 1,
  cycle         text[] not null,                  -- vd {N,N,Đ,Đ,'','','',''}
  anchor        date not null,
  crew_offset   smallint not null default 2,
  note          text
);

create table lv_plans (
  id              uuid primary key default gen_random_uuid(),
  org_unit_id     text not null references core_org_units(id),
  month           date not null check (extract(day from month) = 1),
  status          text not null default 'nhap' check (status in ('nhap','cho_qd','da_duyet','tra_lai')),
  l1_by           text references core_employees(id),
  l1_at           timestamptz,
  qd_by           text references core_employees(id),
  qd_at           timestamptz,
  returned_by     text references core_employees(id),
  returned_at     timestamptz,
  return_reason   text,
  to_trinh_no     text,                           -- "12/TTr-TBCH" in trên phụ lục
  created_at      timestamptz not null default now(),
  unique (org_unit_id, month),
  check (status <> 'tra_lai' or coalesce(return_reason,'') <> '')
);

create table lv_plan_rows (
  plan_id       uuid not null references lv_plans(id) on delete cascade,
  employee_id   text not null references core_employees(id),
  cells         text[] not null,                  -- cells[1..số ngày], '' = trống
  note          text not null default '',         -- lý do, nơi nghỉ (nhiều dòng)
  confirmed_at  timestamptz,                      -- CBCNV bấm "Xác nhận đã điền"
  updated_by    text references core_employees(id),
  updated_at    timestamptz not null default now(),
  primary key (plan_id, employee_id)
);

create table lv_balances (
  employee_id     text not null references core_employees(id),
  year            smallint not null,
  phep_duoc_nghi  numeric(5,1) not null default 0, -- gồm phép năm trước chuyển sang + ngày đi đường
  start_month     date not null check (extract(day from start_month) = 1),
  ton_phep_dau    numeric(5,1) not null default 0, -- còn lại đến hết tháng trước start_month
  ton_gio_nb_dau  numeric(6,1) not null default 0,
  note            text,
  primary key (employee_id, year)
);

create table lv_balance_adjustments (
  id           bigint generated always as identity primary key,
  employee_id  text not null references core_employees(id),
  month        date not null check (extract(day from month) = 1),
  kind         text not null check (kind in ('phep','gio_nb')),
  delta        numeric(6,1) not null,
  reason       text not null,
  created_by   text references core_employees(id),
  created_at   timestamptz not null default now()
);

create table lv_change_requests (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references lv_plans(id),
  employee_id  text not null references core_employees(id),
  days         smallint[] not null,
  old_codes    text[] not null,
  new_code     text not null,
  reason       text not null,
  status       text not null default 'cho' check (status in ('cho','duyet','tu_choi')),
  decided_by   text references core_employees(id),
  decided_at   timestamptz,
  decide_note  text,
  created_at   timestamptz not null default now()
);

create table lv_adhoc_logs (
  id           bigint generated always as identity primary key,
  employee_id  text not null references core_employees(id),
  day          date not null,
  logged_by    text references core_employees(id),
  note         text,
  created_at   timestamptz not null default now()
);

-- ---------- Mã ô ----------
-- Mã gốc của ô: 'P N.472' -> P ; 'Đ.100' -> Đ ; 'NM' -> NM
create or replace function lv_base_code(c text) returns text language sql immutable as $$
  select case
    when c is null or c = '' then null
    when c ~ '^(P|NBN) [NĐ]\.[0-9A-Z]+$' then split_part(c, ' ', 1)
    when c ~ '^[NĐ]\.[0-9A-Z]+$' then split_part(c, '.', 1)
    else c end
$$;

-- Kiểm tra dòng: đủ số ngày, mọi ô là mã hợp lệ hoặc mã ghép
create or replace function lv_rows_validate() returns trigger language plpgsql as $$
declare m date; n int; bad text;
begin
  select month into m from lv_plans where id = new.plan_id;
  n := extract(day from (m + interval '1 month' - interval '1 day'));
  if coalesce(array_length(new.cells,1),0) <> n then
    raise exception 'Dòng phải có % ô (tháng %), nhận %', n, to_char(m,'MM/YYYY'), coalesce(array_length(new.cells,1),0);
  end if;
  select c into bad from unnest(new.cells) c
   where c <> '' and not exists (select 1 from lv_codes k where k.active and k.code = lv_base_code(c))
   limit 1;
  if bad is not null then raise exception 'Không có mã "%"', bad; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger lv_rows_validate before insert or update on lv_plan_rows
  for each row execute function lv_rows_validate();

-- Cột tổng của một dòng: {"HC":20,"P":3,...,"TOT":23}
create or replace function lv_sums(cells text[]) returns jsonb language sql stable as $$
  with x as (
    select k.sum_col, count(*)::int n
    from unnest(cells) u(c) join lv_codes k on k.code = lv_base_code(u.c)
    where k.sum_col is not null group by k.sum_col)
  select coalesce((select jsonb_object_agg(sum_col, n) from x), '{}'::jsonb)
      || jsonb_build_object('TOT', coalesce((select sum(n) from x
           where sum_col in ('HC','VP','CN','CĐ','HTCT','TĐT','P','ĐB','NBN','NBNB','H')),0))
$$;

-- Ngày phép / giờ nghỉ bù đăng ký trong một dòng
create or replace function lv_quota_used(cells text[], q text) returns numeric language sql stable as $$
  select coalesce(sum(k.quota_amount),0)
  from unnest(cells) u(c) join lv_codes k on k.code = lv_base_code(u.c)
  where k.quota = q
$$;

-- Bảng thông tin phép/giờ nghỉ bù của một người cho tháng m (docs/03 mục 2, docs/04 mục 4)
create or replace function lv_balance_at(emp text, m date)
returns table (phep_duoc_nghi numeric, phep_con_truoc numeric, gio_nb_con_truoc numeric,
               phep_dk numeric, gio_nb_dk numeric, phep_da_nghi numeric, phep_con numeric, gio_nb_con numeric)
language sql stable as $$
  with b as (select * from lv_balances where employee_id = emp and year = extract(year from m)),
  prev as (
    select coalesce(sum(lv_quota_used(r.cells,'day')),0) d, coalesce(sum(lv_quota_used(r.cells,'hour')),0) h
    from lv_plan_rows r join lv_plans p on p.id = r.plan_id, b
    where r.employee_id = emp and p.status = 'da_duyet' and p.month >= b.start_month and p.month < m),
  adj as (
    select coalesce(sum(delta) filter (where kind='phep'),0) d, coalesce(sum(delta) filter (where kind='gio_nb'),0) h
    from lv_balance_adjustments a, b
    where a.employee_id = emp and a.month >= b.start_month and a.month < m),
  cur as (
    select coalesce(sum(lv_quota_used(r.cells,'day')),0) d, coalesce(sum(lv_quota_used(r.cells,'hour')),0) h
    from lv_plan_rows r join lv_plans p on p.id = r.plan_id
    where r.employee_id = emp and p.month = m),
  t as (
    select b.phep_duoc_nghi,
           b.ton_phep_dau - prev.d + adj.d as pc, b.ton_gio_nb_dau - prev.h + adj.h as hc, cur.d, cur.h
    from b, prev, adj, cur)
  select phep_duoc_nghi, pc, hc, d, h, phep_duoc_nghi - (pc - d), pc - d, hc - h from t
$$;

-- ---------- RLS ----------
alter table lv_codes               enable row level security;
alter table lv_holidays            enable row level security;
alter table lv_shift_patterns      enable row level security;
alter table lv_plans               enable row level security;
alter table lv_plan_rows           enable row level security;
alter table lv_balances            enable row level security;
alter table lv_balance_adjustments enable row level security;
alter table lv_change_requests     enable row level security;
alter table lv_adhoc_logs          enable row level security;

create policy read_all  on lv_codes          for select to authenticated using (true);
create policy read_all  on lv_holidays       for select to authenticated using (true);
create policy read_all  on lv_shift_patterns for select to authenticated using (true);
create policy read_unit on lv_plans          for select to authenticated using (core_can_view_unit(core_me(), org_unit_id));
create policy read_unit on lv_plan_rows      for select to authenticated
  using (exists (select 1 from lv_plans p where p.id = plan_id and core_can_view_unit(core_me(), p.org_unit_id)));
create policy read_bal  on lv_balances       for select to authenticated
  using (employee_id = core_me() or core_is_xuong_viewer(core_me())
         or core_has_role(core_me(),'truong_don_vi', core_unit_of(employee_id)));
create policy read_bal  on lv_balance_adjustments for select to authenticated
  using (employee_id = core_me() or core_is_xuong_viewer(core_me()));
create policy read_req  on lv_change_requests for select to authenticated
  using (employee_id = core_me() or core_is_xuong_viewer(core_me())
         or core_has_role(core_me(),'truong_don_vi', core_unit_of(employee_id)));
create policy read_adhoc on lv_adhoc_logs    for select to authenticated
  using (core_has_role(core_me(),'quan_doc') or core_has_role(core_me(),'truong_don_vi', core_unit_of(employee_id)));
