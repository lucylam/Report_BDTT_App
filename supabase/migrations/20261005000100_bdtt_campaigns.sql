begin;

-- Annual BDTT campaigns. The AM module is intentionally excluded from this model.
create table if not exists public.bdtt_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(trim(code)) between 3 and 50),
  name text not null check (length(trim(name)) between 3 and 160),
  campaign_year integer not null check (campaign_year between 2020 and 2200),
  start_date date not null,
  finish_date date not null,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'closing', 'archived', 'correction')),
  version integer not null default 1 check (version > 0),
  closing_started_at timestamptz,
  created_by uuid references public.profiles(id),
  activated_by uuid references public.profiles(id),
  activated_at timestamptz,
  archived_by uuid references public.profiles(id),
  archived_at timestamptz,
  correction_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finish_date >= start_date)
);

create unique index if not exists bdtt_campaigns_single_active_idx
  on public.bdtt_campaigns ((true))
  where status = 'active';
create index if not exists bdtt_campaigns_year_status_idx
  on public.bdtt_campaigns (campaign_year desc, status, created_at desc);

create table if not exists public.bdtt_campaign_groups (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  code text not null check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (campaign_id, code)
);

create table if not exists public.bdtt_campaign_subgroups (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  group_id uuid not null references public.bdtt_campaign_groups(id) on delete cascade,
  code text not null check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (group_id, code)
);

create table if not exists public.bdtt_campaign_members (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  employee_code text not null default '',
  username text not null default '',
  email text not null default '',
  full_name text not null check (length(trim(full_name)) > 0),
  resource_name text not null default '',
  group_id uuid references public.bdtt_campaign_groups(id) on delete set null,
  subgroup_id uuid references public.bdtt_campaign_subgroups(id) on delete set null,
  role_code text not null default 'member'
    check (role_code in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'member', 'placeholder', 'supervisor')),
  title text not null default '',
  assignment text not null default '',
  can_report boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists bdtt_campaign_members_profile_idx
  on public.bdtt_campaign_members (campaign_id, profile_id)
  where profile_id is not null;
create unique index if not exists bdtt_campaign_members_employee_idx
  on public.bdtt_campaign_members (campaign_id, lower(employee_code))
  where length(trim(employee_code)) > 0;
create unique index if not exists bdtt_campaign_members_username_idx
  on public.bdtt_campaign_members (campaign_id, lower(username))
  where length(trim(username)) > 0;
create index if not exists bdtt_campaign_members_org_idx
  on public.bdtt_campaign_members (campaign_id, group_id, subgroup_id, role_code, is_active);

create table if not exists public.bdtt_campaign_member_scopes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  member_id uuid not null references public.bdtt_campaign_members(id) on delete cascade,
  group_id uuid not null references public.bdtt_campaign_groups(id) on delete cascade,
  subgroup_id uuid references public.bdtt_campaign_subgroups(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists bdtt_campaign_member_scopes_unique_idx
  on public.bdtt_campaign_member_scopes (
    campaign_id,
    member_id,
    group_id,
    coalesce(subgroup_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.bdtt_campaign_plan_points (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  plan_date date not null,
  planned_percent numeric(5,2) not null check (planned_percent between 0 and 100),
  created_at timestamptz not null default now(),
  unique (campaign_id, plan_date)
);

create table if not exists public.bdtt_campaign_schedule_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  event_code text not null,
  title text not null,
  phase text not null default '',
  area text not null default '',
  component text not null default '',
  note text not null default '',
  start_at timestamptz not null,
  finish_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (campaign_id, event_code),
  check (finish_at is null or finish_at >= start_at)
);

create table if not exists public.bdtt_campaign_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete cascade,
  event_type text not null,
  actor_id uuid references public.profiles(id),
  reason text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists bdtt_campaign_events_campaign_created_idx
  on public.bdtt_campaign_events (campaign_id, created_at desc);

create table if not exists public.bdtt_campaign_archive_revisions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bdtt_campaigns(id) on delete restrict,
  revision integer not null check (revision > 0),
  manifest_path text not null,
  snapshot_path text not null,
  workbook_path text not null,
  checksum text not null,
  record_counts jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (campaign_id, revision)
);

-- Scope all BDTT roots. Child photo/event rows inherit campaign through their parent.
alter table public.tasks add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.tasks add column if not exists assigned_member_id uuid references public.bdtt_campaign_members(id) on delete set null;
alter table public.tasks add column if not exists reporter_member_id uuid references public.bdtt_campaign_members(id) on delete set null;
alter table public.progress add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.progress add column if not exists reporter_member_id uuid references public.bdtt_campaign_members(id) on delete set null;
alter table public.import_batches add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.daily_snapshots add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.google_sheet_sync_runs add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.data_issue_reports add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.bdtt_task_events add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.bdtt_abnormalities add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.bdtt_trial_runs add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;
alter table public.app_notifications add column if not exists campaign_id uuid references public.bdtt_campaigns(id) on delete restrict;

-- Seed the current operational campaign without archiving it.
insert into public.bdtt_campaigns (
  code, name, campaign_year, start_date, finish_date, status
)
select
  'BDTT-2026',
  'Bảo dưỡng tổng thể 2026',
  2026,
  coalesce((select min(start_date) from public.tasks where trial_run_id is null), date '2026-09-20'),
  coalesce((select max(finish_date) from public.tasks where trial_run_id is null), date '2026-10-10'),
  'active'
where not exists (select 1 from public.bdtt_campaigns)
on conflict (code) do nothing;

do $$
declare
  v_campaign_id uuid;
begin
  select id into v_campaign_id
  from public.bdtt_campaigns
  where code = 'BDTT-2026';

  if v_campaign_id is null then
    select id into v_campaign_id
    from public.bdtt_campaigns
    where status = 'active'
    order by created_at
    limit 1;
  end if;

  if v_campaign_id is null then
    raise exception 'Cannot backfill BDTT data without an active campaign';
  end if;

  insert into public.bdtt_campaign_groups (campaign_id, code, name, sort_order)
  select distinct v_campaign_id, trim(p.org_group), trim(p.org_group), 0
  from public.profiles p
  where length(trim(coalesce(p.org_group, ''))) > 0
  on conflict (campaign_id, code) do nothing;

  insert into public.bdtt_campaign_subgroups (campaign_id, group_id, code, name, sort_order)
  select distinct
    v_campaign_id,
    g.id,
    trim(p.subgroup),
    trim(p.subgroup),
    0
  from public.profiles p
  join public.bdtt_campaign_groups g
    on g.campaign_id = v_campaign_id
   and g.code = trim(p.org_group)
  where length(trim(coalesce(p.subgroup, ''))) > 0
  on conflict (group_id, code) do nothing;

  insert into public.bdtt_campaign_members (
    campaign_id, profile_id, employee_code, username, email, full_name,
    resource_name, group_id, subgroup_id, role_code, title, assignment,
    can_report, is_active
  )
  select
    v_campaign_id,
    p.id,
    coalesce(p.employee_code, ''),
    coalesce(p.username, ''),
    coalesce(p.email, ''),
    coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.username), ''), p.id::text),
    coalesce(p.resource_name, ''),
    g.id,
    sg.id,
    case
      when p.org_role in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'member', 'placeholder', 'supervisor')
        then p.org_role
      when p.role = 'admin' then 'supervisor'
      else 'member'
    end,
    '',
    '',
    coalesce(p.is_active, true),
    coalesce(p.is_active, true)
  from public.profiles p
  left join public.bdtt_campaign_groups g
    on g.campaign_id = v_campaign_id
   and g.code = trim(coalesce(p.org_group, ''))
  left join public.bdtt_campaign_subgroups sg
    on sg.campaign_id = v_campaign_id
   and sg.group_id = g.id
   and sg.code = trim(coalesce(p.subgroup, ''))
  on conflict (campaign_id, profile_id) where profile_id is not null do nothing;

  insert into public.bdtt_campaign_member_scopes (
    campaign_id, member_id, group_id, subgroup_id
  )
  select
    v_campaign_id,
    m.id,
    m.group_id,
    case when m.role_code = 'pnt' then m.subgroup_id else null end
  from public.bdtt_campaign_members m
  where m.campaign_id = v_campaign_id
    and m.group_id is not null
    and m.role_code in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'supervisor')
  on conflict do nothing;

  update public.tasks set campaign_id = v_campaign_id where campaign_id is null;
  update public.progress set campaign_id = v_campaign_id where campaign_id is null;
  update public.import_batches set campaign_id = v_campaign_id where campaign_id is null;
  update public.daily_snapshots set campaign_id = v_campaign_id where campaign_id is null;
  update public.google_sheet_sync_runs set campaign_id = v_campaign_id where campaign_id is null;
  update public.data_issue_reports set campaign_id = v_campaign_id where campaign_id is null;
  update public.bdtt_task_events set campaign_id = v_campaign_id where campaign_id is null;
  update public.bdtt_abnormalities set campaign_id = v_campaign_id where campaign_id is null;
  update public.bdtt_trial_runs set campaign_id = v_campaign_id where campaign_id is null;
  update public.app_notifications
  set campaign_id = v_campaign_id
  where module = 'bdtt' and campaign_id is null;

  update public.tasks t
  set assigned_member_id = m.id
  from public.bdtt_campaign_members m
  where t.campaign_id = m.campaign_id
    and t.assigned_to = m.profile_id
    and t.assigned_member_id is null;

  update public.tasks t
  set reporter_member_id = m.id
  from public.bdtt_campaign_members m
  where t.campaign_id = m.campaign_id
    and coalesce(t.reporter_id, t.assigned_to) = m.profile_id
    and t.reporter_member_id is null;

  update public.progress p
  set reporter_member_id = m.id
  from public.bdtt_campaign_members m
  where p.campaign_id = m.campaign_id
    and p.user_id = m.profile_id
    and p.reporter_member_id is null;
end
$$;

-- Compatibility triggers keep old application versions campaign-safe during rollout.
create or replace function public.bdtt_active_campaign_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.bdtt_campaigns where status = 'active' limit 1;
$$;

create or replace function public.bdtt_fill_active_campaign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.campaign_id is null then
    new.campaign_id := public.bdtt_active_campaign_id();
  end if;
  if new.campaign_id is null then
    raise exception 'Không có đợt BDTT đang hoạt động' using errcode = '23502';
  end if;
  return new;
end
$$;

create or replace function public.bdtt_fill_task_campaign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.task_id is not null then
    if new.campaign_id is null then
      select campaign_id into new.campaign_id from public.tasks where id = new.task_id;
    elsif not exists (
      select 1 from public.tasks where id = new.task_id and campaign_id = new.campaign_id
    ) then
      raise exception 'Task và bản ghi BDTT không cùng campaign' using errcode = '23514';
    end if;
  end if;
  if new.campaign_id is null then
    new.campaign_id := public.bdtt_active_campaign_id();
  end if;
  if new.campaign_id is null then
    raise exception 'Không xác định được đợt BDTT' using errcode = '23502';
  end if;
  return new;
end
$$;

create or replace function public.bdtt_fill_progress_campaign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.task_id is not null then
    if new.campaign_id is null then
      select campaign_id into new.campaign_id from public.tasks where id = new.task_id;
    elsif not exists (
      select 1 from public.tasks where id = new.task_id and campaign_id = new.campaign_id
    ) then
      raise exception 'Task và tiến độ không cùng campaign' using errcode = '23514';
    end if;
  end if;
  if new.campaign_id is null then
    new.campaign_id := public.bdtt_active_campaign_id();
  end if;
  if new.campaign_id is null then
    raise exception 'Không xác định được đợt BDTT' using errcode = '23502';
  end if;
  if new.reporter_member_id is null and new.user_id is not null then
    select id into new.reporter_member_id
    from public.bdtt_campaign_members
    where campaign_id = new.campaign_id and profile_id = new.user_id
    limit 1;
  end if;
  return new;
end
$$;

create or replace function public.bdtt_fill_task_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.campaign_id is null then
    new.campaign_id := public.bdtt_active_campaign_id();
  end if;

  if new.assigned_member_id is null and new.assigned_to is not null then
    select id into new.assigned_member_id
    from public.bdtt_campaign_members
    where campaign_id = new.campaign_id and profile_id = new.assigned_to
    limit 1;
  end if;

  if new.reporter_member_id is null and coalesce(new.reporter_id, new.assigned_to) is not null then
    select id into new.reporter_member_id
    from public.bdtt_campaign_members
    where campaign_id = new.campaign_id
      and profile_id = coalesce(new.reporter_id, new.assigned_to)
    limit 1;
  end if;
  if new.assigned_member_id is not null and not exists (
    select 1 from public.bdtt_campaign_members
    where id = new.assigned_member_id and campaign_id = new.campaign_id
  ) then
    raise exception 'Assignee không thuộc campaign của WO' using errcode = '23514';
  end if;
  if new.reporter_member_id is not null and not exists (
    select 1 from public.bdtt_campaign_members
    where id = new.reporter_member_id and campaign_id = new.campaign_id
  ) then
    raise exception 'Reporter không thuộc campaign của WO' using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists tasks_fill_campaign_members on public.tasks;
create trigger tasks_fill_campaign_members
before insert or update of campaign_id, assigned_to, reporter_id, assigned_member_id, reporter_member_id
on public.tasks for each row execute function public.bdtt_fill_task_members();

drop trigger if exists progress_fill_campaign on public.progress;
create trigger progress_fill_campaign before insert or update of task_id, campaign_id, reporter_member_id
on public.progress for each row execute function public.bdtt_fill_progress_campaign();
drop trigger if exists data_issue_reports_fill_campaign on public.data_issue_reports;
create trigger data_issue_reports_fill_campaign before insert or update of task_id, campaign_id
on public.data_issue_reports for each row execute function public.bdtt_fill_task_campaign();
drop trigger if exists bdtt_task_events_fill_campaign on public.bdtt_task_events;
create trigger bdtt_task_events_fill_campaign before insert or update of task_id, campaign_id
on public.bdtt_task_events for each row execute function public.bdtt_fill_task_campaign();

drop trigger if exists import_batches_fill_campaign on public.import_batches;
create trigger import_batches_fill_campaign before insert or update of campaign_id
on public.import_batches for each row execute function public.bdtt_fill_active_campaign();
drop trigger if exists daily_snapshots_fill_campaign on public.daily_snapshots;
create trigger daily_snapshots_fill_campaign before insert or update of campaign_id
on public.daily_snapshots for each row execute function public.bdtt_fill_active_campaign();
drop trigger if exists google_sheet_sync_runs_fill_campaign on public.google_sheet_sync_runs;
create trigger google_sheet_sync_runs_fill_campaign before insert or update of campaign_id
on public.google_sheet_sync_runs for each row execute function public.bdtt_fill_active_campaign();
drop trigger if exists bdtt_abnormalities_fill_campaign on public.bdtt_abnormalities;
create trigger bdtt_abnormalities_fill_campaign before insert or update of campaign_id
on public.bdtt_abnormalities for each row execute function public.bdtt_fill_active_campaign();
drop trigger if exists bdtt_trial_runs_fill_campaign on public.bdtt_trial_runs;
create trigger bdtt_trial_runs_fill_campaign before insert or update of campaign_id
on public.bdtt_trial_runs for each row execute function public.bdtt_fill_active_campaign();

create or replace function public.bdtt_fill_notification_campaign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.module = 'bdtt' and new.campaign_id is null then
    new.campaign_id := public.bdtt_active_campaign_id();
  end if;
  if new.module = 'am' then
    new.campaign_id := null;
  end if;
  return new;
end
$$;

drop trigger if exists app_notifications_fill_campaign on public.app_notifications;
create trigger app_notifications_fill_campaign
before insert or update of module, campaign_id
on public.app_notifications for each row execute function public.bdtt_fill_notification_campaign();

-- Closing and archived campaigns are immutable, including writes from a stale app version.
create or replace function public.bdtt_guard_campaign_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign_id uuid;
  v_status text;
begin
  if tg_op = 'DELETE' then
    v_campaign_id := old.campaign_id;
  else
    v_campaign_id := new.campaign_id;
  end if;
  if v_campaign_id is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  select status into v_status from public.bdtt_campaigns where id = v_campaign_id;
  if v_status in ('closing', 'archived') then
    raise exception 'Campaign BDTT đang ở chế độ chỉ xem' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'tasks', 'progress', 'import_batches', 'daily_snapshots',
    'google_sheet_sync_runs', 'data_issue_reports', 'bdtt_task_events',
    'bdtt_abnormalities', 'bdtt_trial_runs'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', v_table || '_campaign_write_guard', v_table);
    execute format(
      'create trigger %I before insert or update or delete on public.%I for each row execute function public.bdtt_guard_campaign_write()',
      v_table || '_campaign_write_guard',
      v_table
    );
  end loop;
end
$$;

drop trigger if exists app_notifications_campaign_write_guard on public.app_notifications;
create trigger app_notifications_campaign_write_guard
before insert or update or delete on public.app_notifications
for each row execute function public.bdtt_guard_campaign_write();

-- Campaign-aware indexes replace the former cross-year live identity indexes.
drop index if exists public.tasks_live_tagname_wo_unique_idx;
drop index if exists public.tasks_trial_tagname_wo_unique_idx;
create unique index if not exists tasks_campaign_tagname_wo_unique_idx
  on public.tasks (campaign_id, upper(trim(coalesce(tagname, ''))), upper(trim(wo)))
  where trial_run_id is null;
create unique index if not exists tasks_campaign_trial_tagname_wo_unique_idx
  on public.tasks (campaign_id, trial_run_id, upper(trim(coalesce(tagname, ''))), upper(trim(wo)))
  where trial_run_id is not null;
create index if not exists tasks_campaign_stt_idx on public.tasks (campaign_id, stt, id);
create index if not exists progress_campaign_date_idx on public.progress (campaign_id, report_date desc, task_id);
create index if not exists import_batches_campaign_idx on public.import_batches (campaign_id, imported_at desc);
create index if not exists google_sheet_sync_runs_campaign_idx on public.google_sheet_sync_runs (campaign_id, created_at desc);
create index if not exists data_issue_reports_campaign_idx on public.data_issue_reports (campaign_id, created_at desc);
create index if not exists bdtt_task_events_campaign_idx on public.bdtt_task_events (campaign_id, created_at desc);
create index if not exists bdtt_abnormalities_campaign_idx on public.bdtt_abnormalities (campaign_id, created_at desc);
create index if not exists bdtt_trial_runs_campaign_idx on public.bdtt_trial_runs (campaign_id, started_at desc);
create index if not exists app_notifications_bdtt_campaign_idx
  on public.app_notifications (campaign_id, recipient_id, read_at, created_at desc)
  where module = 'bdtt';

alter table public.daily_snapshots drop constraint if exists daily_snapshots_snapshot_date_key;
create unique index if not exists daily_snapshots_campaign_date_idx
  on public.daily_snapshots (campaign_id, snapshot_date);

alter table public.progress drop constraint if exists progress_scope_unique;
alter table public.progress add constraint progress_scope_unique
  unique nulls not distinct (campaign_id, task_id, user_id, report_date, trial_run_id);

-- Replace a campaign's personnel snapshot from a validated NHAN_SU preview.
create or replace function public.import_bdtt_campaign_personnel(
  p_campaign_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_row jsonb;
  v_scope jsonb;
  v_group_id uuid;
  v_scope_group_id uuid;
  v_subgroup_id uuid;
  v_scope_subgroup_id uuid;
  v_member_id uuid;
  v_profile_id uuid;
  v_employee_code text;
  v_username text;
  v_group_code text;
  v_subgroup_code text;
  v_scope_code text;
  v_imported integer := 0;
  v_deactivated integer := 0;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id
      and lower(username) = 'vinhlpp'
      and role = 'admin'
      and is_active
  ) then
    raise exception 'Chỉ DATA admin được import nhân sự' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;
  if not found then
    raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002';
  end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  if v_campaign.status not in ('draft', 'correction') then
    raise exception 'Chỉ được import nhân sự vào draft hoặc correction' using errcode = '55000';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Danh sách nhân sự trống' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_rows) row_data
    group by lower(trim(row_data->>'employeeCode'))
    having count(*) > 1
  ) or exists (
    select 1
    from jsonb_array_elements(p_rows) row_data
    where length(trim(coalesce(row_data->>'username', ''))) > 0
    group by lower(trim(row_data->>'username'))
    having count(*) > 1
  ) then
    raise exception 'Danh sách có mã nhân viên hoặc username bị trùng' using errcode = '23505';
  end if;

  update public.bdtt_campaign_members
  set is_active = false, updated_at = now()
  where campaign_id = p_campaign_id and is_active;
  get diagnostics v_deactivated = row_count;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_employee_code := trim(coalesce(v_row->>'employeeCode', ''));
    v_username := lower(trim(coalesce(v_row->>'username', '')));
    v_group_code := upper(trim(coalesce(v_row->>'groupCode', '')));
    v_subgroup_code := upper(trim(coalesce(v_row->>'subgroupCode', '')));
    v_profile_id := nullif(v_row->>'profileId', '')::uuid;

    if length(v_employee_code) = 0 or length(trim(coalesce(v_row->>'fullName', ''))) = 0 then
      raise exception 'Mã nhân viên và họ tên là bắt buộc' using errcode = '23514';
    end if;
    if (v_row->>'roleCode') not in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'member', 'placeholder', 'supervisor') then
      raise exception 'Vai trò nhân sự không hợp lệ' using errcode = '23514';
    end if;
    if coalesce((v_row->>'canReport')::boolean, false) and v_profile_id is null then
      raise exception 'Người báo cáo phải được liên kết tài khoản' using errcode = '23514';
    end if;
    if v_profile_id is not null and not exists (
      select 1 from public.profiles p
      where p.id = v_profile_id
        and lower(trim(coalesce(p.username, ''))) = v_username
        and (
          length(trim(coalesce(p.employee_code, ''))) = 0
          or lower(trim(p.employee_code)) = lower(v_employee_code)
        )
    ) then
      raise exception 'Liên kết tài khoản không hợp lệ cho %', v_username using errcode = '23514';
    end if;

    insert into public.bdtt_campaign_groups (campaign_id, code, name)
    values (p_campaign_id, v_group_code, trim(v_row->>'groupName'))
    on conflict (campaign_id, code) do update set name = excluded.name
    returning id into v_group_id;

    v_subgroup_id := null;
    if length(v_subgroup_code) > 0 then
      insert into public.bdtt_campaign_subgroups (campaign_id, group_id, code, name)
      values (p_campaign_id, v_group_id, v_subgroup_code, trim(v_row->>'subgroupName'))
      on conflict (group_id, code) do update set name = excluded.name
      returning id into v_subgroup_id;
    end if;

    select id into v_member_id
    from public.bdtt_campaign_members
    where campaign_id = p_campaign_id and lower(employee_code) = lower(v_employee_code)
    for update;

    if v_member_id is null then
      insert into public.bdtt_campaign_members (
        campaign_id, profile_id, employee_code, username, full_name, resource_name,
        group_id, subgroup_id, role_code, can_report, is_active
      ) values (
        p_campaign_id, v_profile_id, v_employee_code, v_username,
        trim(v_row->>'fullName'), trim(coalesce(v_row->>'resourceName', '')),
        v_group_id, v_subgroup_id, v_row->>'roleCode',
        coalesce((v_row->>'canReport')::boolean, false),
        coalesce((v_row->>'isActive')::boolean, true)
      ) returning id into v_member_id;
    else
      update public.bdtt_campaign_members
      set profile_id = v_profile_id,
          username = v_username,
          full_name = trim(v_row->>'fullName'),
          resource_name = trim(coalesce(v_row->>'resourceName', '')),
          group_id = v_group_id,
          subgroup_id = v_subgroup_id,
          role_code = v_row->>'roleCode',
          can_report = coalesce((v_row->>'canReport')::boolean, false),
          is_active = coalesce((v_row->>'isActive')::boolean, true),
          updated_at = now()
      where id = v_member_id;
    end if;

    delete from public.bdtt_campaign_member_scopes where member_id = v_member_id;
    if jsonb_array_length(coalesce(v_row->'scopeCodes', '[]'::jsonb)) = 0
       and (v_row->>'roleCode') in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'supervisor') then
      insert into public.bdtt_campaign_member_scopes (campaign_id, member_id, group_id, subgroup_id)
      values (
        p_campaign_id,
        v_member_id,
        v_group_id,
        case when (v_row->>'roleCode') = 'pnt' then v_subgroup_id else null end
      ) on conflict do nothing;
    else
      for v_scope in select value from jsonb_array_elements(coalesce(v_row->'scopeCodes', '[]'::jsonb))
      loop
        v_scope_code := upper(trim(v_scope #>> '{}'));
        v_scope_group_id := null;
        v_scope_subgroup_id := null;
        if strpos(v_scope_code, '/') > 0 then
          select g.id, sg.id into v_scope_group_id, v_scope_subgroup_id
          from public.bdtt_campaign_groups g
          join public.bdtt_campaign_subgroups sg on sg.group_id = g.id
          where g.campaign_id = p_campaign_id
            and g.code = split_part(v_scope_code, '/', 1)
            and sg.code = split_part(v_scope_code, '/', 2);
        else
          select id into v_scope_group_id
          from public.bdtt_campaign_groups
          where campaign_id = p_campaign_id and code = v_scope_code;
        end if;
        if v_scope_group_id is null then
          raise exception 'Phạm vi quản lý không hợp lệ: %', v_scope_code using errcode = '23514';
        end if;
        insert into public.bdtt_campaign_member_scopes (campaign_id, member_id, group_id, subgroup_id)
        values (p_campaign_id, v_member_id, v_scope_group_id, v_scope_subgroup_id)
        on conflict do nothing;
      end loop;
    end if;
    v_imported := v_imported + 1;
  end loop;

  update public.bdtt_campaigns
  set version = version + 1, updated_at = now()
  where id = p_campaign_id;
  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, details)
  values (
    p_campaign_id,
    'personnel_import',
    p_actor_id,
    jsonb_build_object('rows', v_imported, 'previously_active', v_deactivated, 'version', p_expected_version + 1)
  );

  return jsonb_build_object('rows', v_imported, 'version', p_expected_version + 1);
end
$$;

revoke all on function public.import_bdtt_campaign_personnel(uuid, integer, uuid, jsonb) from public;
grant execute on function public.import_bdtt_campaign_personnel(uuid, integer, uuid, jsonb) to service_role;

create or replace function public.replace_bdtt_campaign_configuration(
  p_campaign_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_plan_points jsonb,
  p_schedule_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_row jsonb;
  v_plan_count integer;
  v_schedule_count integer;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id
      and lower(username) = 'vinhlpp'
      and role = 'admin'
      and is_active
  ) then
    raise exception 'Chỉ DATA admin được cấu hình campaign' using errcode = '42501';
  end if;
  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;
  if not found then
    raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002';
  end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  if v_campaign.status not in ('draft', 'correction') then
    raise exception 'Chỉ được cấu hình draft hoặc correction' using errcode = '55000';
  end if;
  if jsonb_typeof(p_plan_points) <> 'array' or jsonb_array_length(p_plan_points) < 2 then
    raise exception 'Đường kế hoạch phải có ít nhất hai mốc' using errcode = '23514';
  end if;
  if jsonb_typeof(p_schedule_events) <> 'array' or jsonb_array_length(p_schedule_events) = 0 then
    raise exception 'Lịch BDTT phải có ít nhất một mốc' using errcode = '23514';
  end if;

  delete from public.bdtt_campaign_plan_points where campaign_id = p_campaign_id;
  for v_row in select value from jsonb_array_elements(p_plan_points)
  loop
    insert into public.bdtt_campaign_plan_points (campaign_id, plan_date, planned_percent)
    values (p_campaign_id, (v_row->>'date')::date, (v_row->>'plannedPercent')::numeric);
  end loop;

  delete from public.bdtt_campaign_schedule_events where campaign_id = p_campaign_id;
  for v_row in select value from jsonb_array_elements(p_schedule_events)
  loop
    if (v_row->>'phase') not in ('dung', 'pssr', 'khoidong') then
      raise exception 'Giai đoạn lịch không hợp lệ: %', v_row->>'phase' using errcode = '23514';
    end if;
    insert into public.bdtt_campaign_schedule_events (
      campaign_id, event_code, title, phase, area, component, note,
      start_at, finish_at, sort_order
    ) values (
      p_campaign_id,
      trim(v_row->>'code'),
      trim(v_row->>'title'),
      trim(v_row->>'phase'),
      trim(v_row->>'area'),
      trim(coalesce(v_row->>'component', '')),
      trim(coalesce(v_row->>'note', '')),
      (v_row->>'startAt')::timestamptz,
      nullif(v_row->>'finishAt', '')::timestamptz,
      coalesce((v_row->>'sortOrder')::integer, 0)
    );
  end loop;

  select count(*) into v_plan_count from public.bdtt_campaign_plan_points where campaign_id = p_campaign_id;
  select count(*) into v_schedule_count from public.bdtt_campaign_schedule_events where campaign_id = p_campaign_id;
  update public.bdtt_campaigns set version = version + 1, updated_at = now() where id = p_campaign_id;
  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, details)
  values (
    p_campaign_id,
    'configuration_updated',
    p_actor_id,
    jsonb_build_object('plan_points', v_plan_count, 'schedule_events', v_schedule_count, 'version', p_expected_version + 1)
  );
  return jsonb_build_object('planPoints', v_plan_count, 'scheduleEvents', v_schedule_count, 'version', p_expected_version + 1);
end
$$;

revoke all on function public.replace_bdtt_campaign_configuration(uuid, integer, uuid, jsonb, jsonb) from public;
grant execute on function public.replace_bdtt_campaign_configuration(uuid, integer, uuid, jsonb, jsonb) to service_role;

create or replace function public.update_bdtt_campaign_member(
  p_campaign_id uuid,
  p_expected_version integer,
  p_member_id uuid,
  p_actor_id uuid,
  p_group_id uuid,
  p_subgroup_id uuid,
  p_role_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_actor_username text;
begin
  select lower(username) into v_actor_username
  from public.profiles
  where id = p_actor_id and role = 'admin' and is_active;
  if v_actor_username not in ('vinhlpp', 'kiaq') then
    raise exception 'Không có quyền quản lý nhân sự BDTT' using errcode = '42501';
  end if;
  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;
  if not found then raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002'; end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  if v_campaign.status not in ('active', 'draft', 'correction') then
    raise exception 'Campaign BDTT đang ở chế độ chỉ xem' using errcode = '55000';
  end if;
  if v_campaign.status in ('draft', 'correction') and v_actor_username <> 'vinhlpp' then
    raise exception 'Chỉ DATA admin được sửa draft hoặc correction' using errcode = '42501';
  end if;
  if p_role_code not in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'member', 'placeholder', 'supervisor') then
    raise exception 'Vai trò không hợp lệ' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.bdtt_campaign_groups where id = p_group_id and campaign_id = p_campaign_id
  ) then
    raise exception 'Nhóm không thuộc campaign' using errcode = '23514';
  end if;
  if p_subgroup_id is not null and not exists (
    select 1 from public.bdtt_campaign_subgroups
    where id = p_subgroup_id and campaign_id = p_campaign_id and group_id = p_group_id
  ) then
    raise exception 'Phân nhóm không thuộc nhóm đã chọn' using errcode = '23514';
  end if;
  if p_role_code = 'pnt' and p_subgroup_id is null then
    raise exception 'PNT phải thuộc một phân nhóm' using errcode = '23514';
  end if;

  update public.bdtt_campaign_members
  set group_id = p_group_id,
      subgroup_id = case when p_role_code in ('toTruong', 'nhomTruong', 'nhomPho', 'supervisor') then null else p_subgroup_id end,
      role_code = p_role_code,
      updated_at = now()
  where id = p_member_id and campaign_id = p_campaign_id;
  if not found then raise exception 'Không tìm thấy nhân sự trong campaign' using errcode = 'P0002'; end if;

  delete from public.bdtt_campaign_member_scopes where member_id = p_member_id;
  if p_role_code in ('toTruong', 'nhomTruong', 'nhomPho', 'pnt', 'supervisor') then
    insert into public.bdtt_campaign_member_scopes (campaign_id, member_id, group_id, subgroup_id)
    values (p_campaign_id, p_member_id, p_group_id, case when p_role_code = 'pnt' then p_subgroup_id else null end)
    on conflict do nothing;
  end if;
  update public.bdtt_campaigns set version = version + 1, updated_at = now() where id = p_campaign_id;
  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, details)
  values (
    p_campaign_id,
    'member_updated',
    p_actor_id,
    jsonb_build_object('member_id', p_member_id, 'group_id', p_group_id, 'subgroup_id', p_subgroup_id, 'role_code', p_role_code)
  );
  return jsonb_build_object('memberId', p_member_id, 'version', p_expected_version + 1);
end
$$;

revoke all on function public.update_bdtt_campaign_member(uuid, integer, uuid, uuid, uuid, uuid, text) from public;
grant execute on function public.update_bdtt_campaign_member(uuid, integer, uuid, uuid, uuid, uuid, text) to service_role;

create or replace function public.bootstrap_bdtt_campaign_plan(
  p_campaign_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_checksum text,
  p_rows jsonb
)
returns table (import_batch_id uuid, inserted_count integer, campaign_version integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_batch_id uuid;
  v_row_count integer;
  v_replaced_count integer;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id and lower(username) = 'vinhlpp' and role = 'admin' and is_active
  ) then
    raise exception 'Chỉ DATA admin được import WO' using errcode = '42501';
  end if;
  select * into v_campaign from public.bdtt_campaigns where id = p_campaign_id for update;
  if not found then raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002'; end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  if v_campaign.status not in ('draft', 'active', 'correction') then
    raise exception 'Campaign BDTT đang ở chế độ chỉ xem' using errcode = '55000';
  end if;
  if exists (select 1 from public.progress where campaign_id = p_campaign_id limit 1) then
    raise exception 'Không thể khởi tạo lại vì campaign đã có báo cáo tiến độ' using errcode = '55000';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Danh sách WO trống' using errcode = '23514';
  end if;

  select count(*) into v_replaced_count from public.tasks
  where campaign_id = p_campaign_id and task_source = 'plan';
  delete from public.tasks where campaign_id = p_campaign_id and task_source = 'plan';

  v_row_count := jsonb_array_length(p_rows);
  insert into public.import_batches (
    campaign_id, file_name, sheet_name, imported_by, row_count, status, notes
  ) values (
    p_campaign_id, 'Google Sheet DATA', 'DATA', p_actor_id, v_row_count, 'applied',
    'Khởi tạo hoặc thay thế kế hoạch theo campaign; checksum ' || p_checksum
  ) returning id into v_batch_id;

  insert into public.tasks (
    campaign_id, import_batch_id, stt, wo, tagname, task_name, nhom, don_vi, section,
    duration, priority, start_date, finish_date, resource_name, nhom_truong,
    assigned_to, reporter_id, assigned_member_id, reporter_member_id,
    task_source, progress_mode, is_cancelled, cancel_reason
  )
  select
    p_campaign_id, v_batch_id, row.stt, row.wo, row.tagname, row.task_name, row.nhom,
    row.don_vi, row.section, row.duration, row.priority, row.start_date,
    row.finish_date, row.resource_name, row.nhom_truong, row.assigned_to,
    row.reporter_id, row.assigned_member_id, row.reporter_member_id,
    'plan', row.progress_mode, false, ''
  from jsonb_to_recordset(p_rows) as row(
    stt integer, wo text, tagname text, task_name text, nhom text,
    don_vi text, section text, duration text, priority integer,
    start_date date, finish_date date, resource_name text, nhom_truong text,
    assigned_to uuid, reporter_id uuid, assigned_member_id uuid,
    reporter_member_id uuid, progress_mode text
  );

  insert into public.google_sheet_sync_runs (
    campaign_id, run_type, status, checksum, actor_id, row_count, stats, completed_at
  ) values (
    p_campaign_id, 'bootstrap', 'success', p_checksum, p_actor_id, v_row_count,
    jsonb_build_object('source', 'Google Sheet DATA', 'replacedTasks', v_replaced_count), now()
  );
  update public.bdtt_campaigns set version = version + 1, updated_at = now() where id = p_campaign_id;
  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, details)
  values (p_campaign_id, 'wo_import', p_actor_id, jsonb_build_object('rows', v_row_count, 'checksum', p_checksum));
  return query select v_batch_id, v_row_count, p_expected_version + 1;
end
$$;

revoke all on function public.bootstrap_bdtt_campaign_plan(uuid, integer, uuid, text, jsonb) from public;
grant execute on function public.bootstrap_bdtt_campaign_plan(uuid, integer, uuid, text, jsonb) to service_role;

-- DATA-admin-only lifecycle transition with optimistic locking.
create or replace function public.transition_bdtt_campaign(
  p_campaign_id uuid,
  p_expected_version integer,
  p_action text,
  p_actor_id uuid,
  p_reason text default ''
)
returns public.bdtt_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_next_status text;
  v_previous_status text;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id
      and lower(username) = 'vinhlpp'
      and role = 'admin'
      and is_active
  ) then
    raise exception 'Chỉ DATA admin được quản lý đợt BDTT' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002';
  end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  v_previous_status := v_campaign.status;

  v_next_status := case
    when p_action = 'activate' and v_campaign.status = 'draft' then 'active'
    when p_action = 'lock' and v_campaign.status = 'active' then 'closing'
    when p_action = 'unlock' and v_campaign.status = 'closing' then 'active'
    when p_action = 'archive' and v_campaign.status in ('closing', 'correction') then 'archived'
    when p_action = 'open_correction' and v_campaign.status = 'archived' then 'correction'
    else null
  end;

  if v_next_status is null then
    raise exception 'Chuyển trạng thái đợt BDTT không hợp lệ' using errcode = '22023';
  end if;
  if p_action in ('unlock', 'open_correction') and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Phải nhập lý do' using errcode = '22023';
  end if;
  if p_action = 'activate' and exists (
    select 1 from public.bdtt_campaigns
    where id <> p_campaign_id and status in ('active', 'closing')
  ) then
    raise exception 'Phải archive đợt đang hoạt động trước khi kích hoạt đợt mới' using errcode = '23505';
  end if;
  if p_action = 'activate' and not exists (
    select 1 from public.bdtt_campaign_groups where campaign_id = p_campaign_id
  ) then
    raise exception 'Đợt BDTT chưa có cơ cấu nhóm' using errcode = '23514';
  end if;
  if p_action = 'activate' and not exists (
    select 1 from public.bdtt_campaign_members where campaign_id = p_campaign_id and is_active
  ) then
    raise exception 'Đợt BDTT chưa có nhân sự' using errcode = '23514';
  end if;
  if p_action = 'activate' and not exists (
    select 1 from public.tasks where campaign_id = p_campaign_id and trial_run_id is null
  ) then
    raise exception 'Đợt BDTT chưa có WO' using errcode = '23514';
  end if;
  if p_action = 'activate' and exists (
    select 1
    from public.tasks t
    left join public.bdtt_campaign_members reporter on reporter.id = t.reporter_member_id
    where t.campaign_id = p_campaign_id
      and t.trial_run_id is null
      and (
        t.assigned_member_id is null
        or t.reporter_member_id is null
        or reporter.profile_id is null
        or not reporter.can_report
        or not reporter.is_active
      )
  ) then
    raise exception 'Có WO chưa liên kết assignee/reporter hợp lệ' using errcode = '23514';
  end if;
  if p_action = 'activate' and not exists (
    select 1 from public.bdtt_campaign_plan_points where campaign_id = p_campaign_id
  ) then
    raise exception 'Đợt BDTT chưa có đường kế hoạch' using errcode = '23514';
  end if;
  if p_action = 'activate' and not exists (
    select 1 from public.bdtt_campaign_schedule_events where campaign_id = p_campaign_id
  ) then
    raise exception 'Đợt BDTT chưa có lịch sự kiện' using errcode = '23514';
  end if;
  if p_action = 'lock' and exists (
    select 1 from public.bdtt_trial_runs
    where campaign_id = p_campaign_id and status = 'active'
  ) then
    raise exception 'Phải kết thúc Demo Mode trước khi archive' using errcode = '55000';
  end if;

  update public.bdtt_campaigns
  set status = v_next_status,
      version = version + 1,
      closing_started_at = case when v_next_status = 'closing' then now() else closing_started_at end,
      activated_by = case when p_action = 'activate' then p_actor_id else activated_by end,
      activated_at = case when p_action = 'activate' then now() else activated_at end,
      archived_by = case when p_action = 'archive' then p_actor_id else archived_by end,
      archived_at = case when p_action = 'archive' then now() else archived_at end,
      correction_reason = case when p_action = 'open_correction' then trim(p_reason) else correction_reason end,
      updated_at = now()
  where id = p_campaign_id
  returning * into v_campaign;

  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, reason, details)
  values (
    p_campaign_id,
    p_action,
    p_actor_id,
    trim(coalesce(p_reason, '')),
    jsonb_build_object('from', v_previous_status, 'to', v_next_status, 'version', v_campaign.version)
  );

  return v_campaign;
end
$$;

revoke all on function public.transition_bdtt_campaign(uuid, integer, text, uuid, text) from public;
grant execute on function public.transition_bdtt_campaign(uuid, integer, text, uuid, text) to service_role;

create or replace function public.finalize_bdtt_campaign_archive(
  p_campaign_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_manifest_path text,
  p_snapshot_path text,
  p_workbook_path text,
  p_checksum text,
  p_record_counts jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
  v_revision integer;
  v_revision_id uuid;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id
      and lower(username) = 'vinhlpp'
      and role = 'admin'
      and is_active
  ) then
    raise exception 'Chỉ DATA admin được archive đợt BDTT' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đợt BDTT' using errcode = 'P0002';
  end if;
  if v_campaign.version <> p_expected_version then
    raise exception 'Dữ liệu đợt BDTT đã thay đổi' using errcode = '40001';
  end if;
  if v_campaign.status not in ('closing', 'correction') then
    raise exception 'Đợt BDTT phải được khóa hoặc mở hiệu chỉnh trước khi archive' using errcode = '22023';
  end if;

  select coalesce(max(revision), 0) + 1 into v_revision
  from public.bdtt_campaign_archive_revisions
  where campaign_id = p_campaign_id;

  insert into public.bdtt_campaign_archive_revisions (
    campaign_id, revision, manifest_path, snapshot_path, workbook_path,
    checksum, record_counts, created_by
  ) values (
    p_campaign_id, v_revision, p_manifest_path, p_snapshot_path, p_workbook_path,
    p_checksum, coalesce(p_record_counts, '{}'::jsonb), p_actor_id
  ) returning id into v_revision_id;

  update public.bdtt_campaigns
  set status = 'archived',
      version = version + 1,
      archived_by = p_actor_id,
      archived_at = now(),
      updated_at = now()
  where id = p_campaign_id;

  insert into public.bdtt_campaign_events (campaign_id, event_type, actor_id, details)
  values (
    p_campaign_id,
    'archive',
    p_actor_id,
    jsonb_build_object(
      'from', v_campaign.status,
      'to', 'archived',
      'revision', v_revision,
      'checksum', p_checksum
    )
  );

  return jsonb_build_object('id', v_revision_id, 'revision', v_revision);
end
$$;

revoke all on function public.finalize_bdtt_campaign_archive(uuid, integer, uuid, text, text, text, text, jsonb) from public;
grant execute on function public.finalize_bdtt_campaign_archive(uuid, integer, uuid, text, text, text, text, jsonb) to service_role;

alter table public.bdtt_campaigns enable row level security;
alter table public.bdtt_campaign_groups enable row level security;
alter table public.bdtt_campaign_subgroups enable row level security;
alter table public.bdtt_campaign_members enable row level security;
alter table public.bdtt_campaign_member_scopes enable row level security;
alter table public.bdtt_campaign_plan_points enable row level security;
alter table public.bdtt_campaign_schedule_events enable row level security;
alter table public.bdtt_campaign_events enable row level security;
alter table public.bdtt_campaign_archive_revisions enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bdtt-archives',
  'bdtt-archives',
  false,
  52428800,
  array['application/json', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
