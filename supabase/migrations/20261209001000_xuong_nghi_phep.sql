-- Cổng quản lý Xưởng · Giai đoạn 1 · Kế hoạch làm việc / nghỉ phép tháng (lv_*)
-- Nguồn: docs/cong-quan-ly-xuong/supabase/migrations/0002_leave.sql, viết lại theo quy ước repo:
--   - chỉ THÊM bảng/hàm mới tiền tố lv_, không đụng bảng BDTT/AM, không đổi bảng core_*
--   - chạy lại được (if not exists / create or replace / drop ... if exists)
--   - hàm đặt search_path = public; không mở cho anon
--   - cấp quyền service_role (Supabase không tự cấp cho bảng mới, changelog 45329)
-- Bổ sung so với gói: lv_plan_rows.adjusted_days (ô đã điều chỉnh qua đề nghị đổi), chỉ mục theo người/tháng.
-- Quy ước dữ liệu (docs/13): tên tiếng Anh, cột chuẩn created_*/updated_*, status chung
--   draft/pending/approved/returned/rejected; ai duyệt/trả lại/mở lại lúc nào ghi core_approvals.
-- Nguyên tắc: RLS bật mọi bảng; không có policy ghi → client không ghi được. Ghi qua API server
-- (service role) sau khi lib/xuong/permissions.ts kiểm quyền; mọi duyệt/trả lại/mở lại/sửa ghi core_audit_log.
-- Không lưu số "còn lại": quỹ phép tính bằng lv_balance_at (và lib/xuong/leave/balance.ts).

-- ---------- Bảng ----------
create table if not exists public.lv_codes (
  code          text primary key,                 -- NM, N, Đ, H, O/H, NBL, HT, CT, VP, ĐT, P, ĐB, RO, NBN, NBNB, ĐCN, ĐCĐ
  typing_key    text not null unique,             -- gõ không dấu: D, DB, DT, OH, DCN, DCD...
  name          text not null,
  sum_col       text check (sum_col in ('HC','VP','CN','CĐ','HTCT','TĐT','P','ĐB','NBN','NBNB','H','RO','BDTT')),
  quota         text not null default 'none' check (quota in ('none','day','hour')),
  quota_amount  numeric(4,1) not null default 0,  -- P: 1 ngày; NBN/NBNB: 8 giờ (docs/11 #8, Tạm)
  away          boolean not null default false,   -- vắng mặt tại nhà máy (tra cứu)
  legend_style  text,                             -- lớp màu trên phụ lục: b, vp, dt, ct, o, n, d, r, k
  sort          smallint not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    text references public.core_employees(id),
  updated_at    timestamptz not null default now(),
  updated_by    text references public.core_employees(id)
);

create table if not exists public.lv_holidays (
  day         date primary key,
  name        text not null,
  created_at  timestamptz not null default now(),
  created_by  text references public.core_employees(id),
  updated_at  timestamptz not null default now(),
  updated_by  text references public.core_employees(id)
);

-- Lịch ca: ca của kíp k (1..4) ngày d = cycle[((d - anchor) + (k-1)*crew_offset) mod len]
create table if not exists public.lv_shift_patterns (
  id            smallint primary key default 1,
  cycle         text[] not null,                  -- vd {N,N,Đ,Đ,'','','',''}
  anchor        date not null,
  crew_offset   smallint not null default 2,
  note          text,
  created_at    timestamptz not null default now(),
  created_by    text references public.core_employees(id),
  updated_at    timestamptz not null default now(),
  updated_by    text references public.core_employees(id)
);

create table if not exists public.lv_plans (
  id              uuid primary key default gen_random_uuid(),
  org_unit_id     text not null references public.core_org_units(id),
  month           date not null check (extract(day from month) = 1),
  -- draft: đang nhập (chờ trưởng đơn vị) · pending: trưởng đơn vị đã duyệt, chờ QĐ · approved · returned
  status          text not null default 'draft' check (status in ('draft','pending','approved','returned')),
  memo_no         text,                           -- số tờ trình "12/TTr-TBCH" in trên phụ lục
  created_at      timestamptz not null default now(),
  created_by      text references public.core_employees(id),
  updated_at      timestamptz not null default now(),
  updated_by      text references public.core_employees(id),
  unique (org_unit_id, month)
);

create table if not exists public.lv_plan_rows (
  plan_id        uuid not null references public.lv_plans(id) on delete cascade,
  employee_id    text not null references public.core_employees(id),
  cells          text[] not null,                 -- cells[1..số ngày], '' = trống
  note           text not null default '',        -- lý do, nơi nghỉ (nhiều dòng)
  confirmed_at   timestamptz,                     -- CBCNV bấm "Xác nhận đã điền"
  adjusted_days  smallint[] not null default '{}',-- ngày đổi qua đề nghị đổi đã duyệt
  created_at     timestamptz not null default now(),
  created_by     text references public.core_employees(id),
  updated_at     timestamptz not null default now(),
  updated_by     text references public.core_employees(id),
  primary key (plan_id, employee_id)
);
create index if not exists lv_plan_rows_emp_idx on public.lv_plan_rows (employee_id);

create table if not exists public.lv_balances (
  employee_id     text not null references public.core_employees(id),
  year                smallint not null,
  entitled_days       numeric(5,1) not null default 0, -- phép được nghỉ: gồm phép năm trước chuyển sang + ngày đi đường
  start_month         date not null check (extract(day from start_month) = 1),
  opening_days        numeric(5,1) not null default 0, -- phép còn lại đến hết tháng trước start_month
  opening_comp_hours  numeric(6,1) not null default 0, -- giờ nghỉ bù còn lại đến hết tháng trước start_month
  note                text,
  created_at          timestamptz not null default now(),
  created_by          text references public.core_employees(id),
  updated_at          timestamptz not null default now(),
  updated_by          text references public.core_employees(id),
  primary key (employee_id, year)
);

create table if not exists public.lv_balance_adjustments (
  id           uuid primary key default gen_random_uuid(),
  employee_id  text not null references public.core_employees(id),
  month        date not null check (extract(day from month) = 1),
  kind         text not null check (kind in ('leave_days','comp_hours')),
  delta        numeric(6,1) not null,
  reason       text not null check (btrim(reason) <> ''),
  created_by   text references public.core_employees(id),
  created_at   timestamptz not null default now()
);
create index if not exists lv_bal_adj_emp_idx on public.lv_balance_adjustments (employee_id, month);

create table if not exists public.lv_change_requests (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.lv_plans(id),
  employee_id  text not null references public.core_employees(id),
  days         smallint[] not null,
  old_codes    text[] not null,
  new_code     text not null,
  reason       text not null check (btrim(reason) <> ''),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at   timestamptz not null default now(),
  created_by   text references public.core_employees(id),
  updated_at   timestamptz not null default now(),
  updated_by   text references public.core_employees(id)
);
create index if not exists lv_change_req_plan_idx on public.lv_change_requests (plan_id, status);

create table if not exists public.lv_adhoc_logs (
  id           uuid primary key default gen_random_uuid(),
  employee_id  text not null references public.core_employees(id),
  day          date not null,
  note         text,
  created_at   timestamptz not null default now(),
  created_by   text references public.core_employees(id)
);
create index if not exists lv_adhoc_emp_idx on public.lv_adhoc_logs (employee_id, day);

-- ---------- Mã ô ----------
-- Mã gốc của ô: 'P N.472' -> P ; 'Đ.100' -> Đ ; 'NM' -> NM (docs/03 mục 1.2)
create or replace function public.lv_base_code(c text) returns text
language sql immutable set search_path = public as $$
  select case
    when c is null or c = '' then null
    when c ~ '^(P|NBN) [NĐ]\.[0-9A-Z]+$' then split_part(c, ' ', 1)
    when c ~ '^[NĐ]\.[0-9A-Z]+$' then split_part(c, '.', 1)
    else c end
$$;

-- Kiểm tra dòng: đủ số ngày, mọi ô là mã hợp lệ hoặc mã ghép
create or replace function public.lv_rows_validate() returns trigger
language plpgsql set search_path = public as $$
declare m date; n int; bad text;
begin
  select month into m from public.lv_plans where id = new.plan_id;
  n := extract(day from (m + interval '1 month' - interval '1 day'));
  if coalesce(array_length(new.cells,1),0) <> n then
    raise exception 'Dòng phải có % ô (tháng %), nhận %', n, to_char(m,'MM/YYYY'), coalesce(array_length(new.cells,1),0);
  end if;
  select c into bad from unnest(new.cells) c
   where c <> '' and not exists (select 1 from public.lv_codes k where k.active and k.code = public.lv_base_code(c))
   limit 1;
  if bad is not null then raise exception 'Không có mã "%"', bad; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lv_rows_validate on public.lv_plan_rows;
create trigger lv_rows_validate before insert or update on public.lv_plan_rows
  for each row execute function public.lv_rows_validate();

-- updated_at tự đặt (lv_plan_rows đặt trong lv_rows_validate)
do $$
declare t text;
begin
  foreach t in array array['lv_codes','lv_holidays','lv_shift_patterns','lv_plans','lv_balances','lv_change_requests'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.core_touch()', t || '_touch', t);
  end loop;
end $$;

-- Cột tổng của một dòng: {"HC":20,"P":3,...,"TOT":23} (docs/03 mục 1.3; TOT không cộng RO, BDTT)
create or replace function public.lv_sums(cells text[]) returns jsonb
language sql stable set search_path = public as $$
  with x as (
    select k.sum_col, count(*)::int n
    from unnest(cells) u(c) join public.lv_codes k on k.code = public.lv_base_code(u.c)
    where k.sum_col is not null group by k.sum_col)
  select coalesce((select jsonb_object_agg(sum_col, n) from x), '{}'::jsonb)
      || jsonb_build_object('TOT', coalesce((select sum(n) from x
           where sum_col in ('HC','VP','CN','CĐ','HTCT','TĐT','P','ĐB','NBN','NBNB','H')),0))
$$;

-- Ngày phép / giờ nghỉ bù đăng ký trong một dòng
create or replace function public.lv_quota_used(cells text[], q text) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(k.quota_amount),0)
  from unnest(cells) u(c) join public.lv_codes k on k.code = public.lv_base_code(u.c)
  where k.quota = q
$$;

-- Bảng thông tin phép/giờ nghỉ bù của một người cho tháng m (docs/03 mục 2, docs/04 mục 4)
drop function if exists public.lv_balance_at(text, date);  -- đổi tên cột kết quả không làm được bằng "or replace"
create or replace function public.lv_balance_at(emp text, m date)
returns table (entitled_days numeric, prev_days_left numeric, prev_comp_hours_left numeric,
               planned_days numeric, planned_comp_hours numeric, used_days numeric, days_left numeric, comp_hours_left numeric)
language sql stable set search_path = public as $$
  with b as (select * from public.lv_balances where employee_id = emp and year = extract(year from m)),
  prev as (
    select coalesce(sum(public.lv_quota_used(r.cells,'day')),0) d, coalesce(sum(public.lv_quota_used(r.cells,'hour')),0) h
    from public.lv_plan_rows r join public.lv_plans p on p.id = r.plan_id, b
    where r.employee_id = emp and p.status = 'approved' and p.month >= b.start_month and p.month < m),
  adj as (
    select coalesce(sum(delta) filter (where kind='leave_days'),0) d, coalesce(sum(delta) filter (where kind='comp_hours'),0) h
    from public.lv_balance_adjustments a, b
    where a.employee_id = emp and a.month >= b.start_month and a.month < m),
  cur as (
    select coalesce(sum(public.lv_quota_used(r.cells,'day')),0) d, coalesce(sum(public.lv_quota_used(r.cells,'hour')),0) h
    from public.lv_plan_rows r join public.lv_plans p on p.id = r.plan_id
    where r.employee_id = emp and p.month = m),
  t as (
    select b.entitled_days as ent,
           b.opening_days - prev.d + adj.d as pc, b.opening_comp_hours - prev.h + adj.h as hc, cur.d, cur.h
    from b, prev, adj, cur)
  select ent, pc, hc, d, h, ent - (pc - d), pc - d, hc - h from t
$$;

revoke execute on function public.lv_base_code(text)          from public, anon;
revoke execute on function public.lv_sums(text[])             from public, anon;
revoke execute on function public.lv_quota_used(text[], text) from public, anon;
revoke execute on function public.lv_balance_at(text, date)   from public, anon;
grant  execute on function public.lv_base_code(text)          to authenticated, service_role;
grant  execute on function public.lv_sums(text[])             to authenticated, service_role;
grant  execute on function public.lv_quota_used(text[], text) to authenticated, service_role;
grant  execute on function public.lv_balance_at(text, date)   to authenticated, service_role;

-- ---------- RLS ----------
alter table public.lv_codes               enable row level security;
alter table public.lv_holidays            enable row level security;
alter table public.lv_shift_patterns      enable row level security;
alter table public.lv_plans               enable row level security;
alter table public.lv_plan_rows           enable row level security;
alter table public.lv_balances            enable row level security;
alter table public.lv_balance_adjustments enable row level security;
alter table public.lv_change_requests     enable row level security;
alter table public.lv_adhoc_logs          enable row level security;

-- Chỉ policy SELECT (lớp chặn thứ hai; app đọc qua server). KHÔNG có policy ghi.
drop policy if exists read_all on public.lv_codes;
create policy read_all on public.lv_codes for select to authenticated using (true);
drop policy if exists read_all on public.lv_holidays;
create policy read_all on public.lv_holidays for select to authenticated using (true);
drop policy if exists read_all on public.lv_shift_patterns;
create policy read_all on public.lv_shift_patterns for select to authenticated using (true);
drop policy if exists read_unit on public.lv_plans;
create policy read_unit on public.lv_plans for select to authenticated
  using (public.core_can_view_unit(public.core_me(), org_unit_id));
drop policy if exists read_unit on public.lv_plan_rows;
create policy read_unit on public.lv_plan_rows for select to authenticated
  using (exists (select 1 from public.lv_plans p where p.id = plan_id
                 and public.core_can_view_unit(public.core_me(), p.org_unit_id)));
drop policy if exists read_bal on public.lv_balances;
create policy read_bal on public.lv_balances for select to authenticated
  using (employee_id = public.core_me() or public.core_is_xuong_viewer(public.core_me())
         or public.core_has_role(public.core_me(),'unit_head', public.core_unit_of(employee_id)));
drop policy if exists read_bal on public.lv_balance_adjustments;
create policy read_bal on public.lv_balance_adjustments for select to authenticated
  using (employee_id = public.core_me() or public.core_is_xuong_viewer(public.core_me()));
drop policy if exists read_req on public.lv_change_requests;
create policy read_req on public.lv_change_requests for select to authenticated
  using (employee_id = public.core_me() or public.core_is_xuong_viewer(public.core_me())
         or public.core_has_role(public.core_me(),'unit_head', public.core_unit_of(employee_id)));
drop policy if exists read_adhoc on public.lv_adhoc_logs;
create policy read_adhoc on public.lv_adhoc_logs for select to authenticated
  using (public.core_has_role(public.core_me(),'manager') or public.core_has_role(public.core_me(),'deputy_manager')
         or public.core_has_role(public.core_me(),'unit_head', public.core_unit_of(employee_id)));

-- ---------- Quyền Data API: chỉ service_role ----------
do $$
declare r record;
begin
  for r in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'lv\_%' and c.relkind in ('r', 'S')
  loop
    if r.relkind = 'r' then
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
      execute format('revoke all on public.%I from anon', r.relname);
    else
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    end if;
  end loop;
end $$;
