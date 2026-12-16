begin;

create table public.fi_period_guards (
  org_unit_id text not null references public.core_org_units(id),
  year int not null check (year between 2000 and 2100),
  month int not null check (month between 1 and 12),
  is_locked boolean not null default false,
  revision int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by text references public.core_employees(id),
  primary key (org_unit_id,year,month)
);
alter table public.fi_period_guards enable row level security;
revoke all on public.fi_period_guards from public,anon,authenticated;
grant select,insert,update on public.fi_period_guards to service_role;

alter policy read_member on public.fi_sk using (
  public.fi_is_member() and (status <> 'draft' or author_employee_id=public.core_me() or created_by=public.core_me())
);

create function public.fi_assert_open_period(p_unit text,p_year int,p_month int)
returns void language plpgsql set search_path=public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('fi-team:' || p_unit,0));
  if exists(select from fi_period_guards where org_unit_id=p_unit and year=p_year and month=p_month and is_locked) then
    raise exception 'FI_LOCKED' using errcode='40001';
  end if;
end $$;

create function public.fi_update_period(p_actor text,p_unit text,p_year int,p_month int,p_revision int,p_action text,p_assessment text)
returns void language plpgsql set search_path=public as $$
declare
  current_guard fi_period_guards;
  old_rating text;
begin
  if p_action not in ('assessment','lock','unlock') or p_action is null or p_unit not in ('tbch','tbdl','tbhtdk','tructa') then
    raise exception 'FI_PERIOD' using errcode='22023';
  end if;
  if not exists(select from app_modules a join app_module_memberships m on m.module_key=a.key
    join core_employees e on e.auth_user_id=m.profile_id
    where a.key='fi' and a.is_active and m.is_active and e.active and e.id=p_actor
    and (m.role='fi_admin' or (m.role='fi_coordinator' and p_action='assessment')) for share of a,m,e) then
    raise exception 'FI_ACCESS' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fi-team:' || p_unit,0));
  insert into fi_period_guards(org_unit_id,year,month) values(p_unit,p_year,p_month) on conflict do nothing;
  select * into strict current_guard from fi_period_guards where org_unit_id=p_unit and year=p_year and month=p_month for update;
  if current_guard.revision is distinct from p_revision then raise exception 'FI_CONFLICT' using errcode='40001'; end if;
  if p_action='assessment' then
    perform fi_assert_open_period(p_unit,p_year,p_month);
    if make_date(p_year,p_month,1) < date '2026-07-01' or p_assessment is null or p_assessment not in ('not_completed','completed','good','excellent') then
      raise exception 'FI_ASSESSMENT' using errcode='22023';
    end if;
    select assessment into old_rating from fi_team_month_assessments where org_unit_id=p_unit and year=p_year and month=p_month;
    insert into fi_team_month_assessments(org_unit_id,year,month,assessment,source,updated_by)
      values(p_unit,p_year,p_month,p_assessment,'manual',p_actor)
      on conflict(org_unit_id,year,month) do update set assessment=excluded.assessment,source='manual',
        assessment_raw=null,updated_at=now(),updated_by=p_actor;
  end if;
  update fi_period_guards set revision=revision+1,updated_by=p_actor,updated_at=now(),
    is_locked=case p_action when 'lock' then true when 'unlock' then false else is_locked end
    where org_unit_id=p_unit and year=p_year and month=p_month;
  insert into core_audit_log(entity,entity_id,action,old_value,new_value,created_by)
    values('fi_period',concat_ws('/',p_unit,p_year,p_month),p_action,
      jsonb_build_object('is_locked',current_guard.is_locked,'assessment',old_rating),
      jsonb_build_object('action',p_action,'assessment',p_assessment),p_actor);
end $$;

revoke all on function public.fi_update_period(text,text,int,int,int,text,text),public.fi_assert_open_period(text,int,int) from public,anon,authenticated;
grant execute on function public.fi_update_period(text,text,int,int,int,text,text),public.fi_assert_open_period(text,int,int) to service_role;
commit;
