begin;

-- Xem trước và chốt dùng cùng phép chọn. Server đưa mã NV từ phiên BDTT.
create function public.fi_allocate_month(
  p_actor text, p_unit text, p_year int, p_month int,
  p_selected text[] default null, p_preview_token text default null
) returns jsonb language plpgsql set search_path = public as $$
declare
  rating text;
  quota int;
  available int;
  selected text[];
  released text[];
  snapshot text;
  preview jsonb;
  previous fi_monthly_allocations;
  saved fi_monthly_allocations;
  sk fi_sk;
  assigned boolean;
  event jsonb;
begin
  if p_unit is null or p_unit not in ('tbch','tbdl','tbhtdk','tructa')
     or p_year is null or p_year not between 2020 and 2100
     or p_month is null or p_month not between 1 and 12 then
    raise exception 'FI_PERIOD' using errcode='22023';
  end if;
  if not exists (
    select 1 from app_modules a
    join app_module_memberships m on m.module_key=a.key
    join core_employees e on e.auth_user_id=m.profile_id
    where a.key='fi' and a.is_active and m.is_active and e.active and e.id=p_actor
      and (m.role='fi_admin' or (m.role='team_account' and core_unit_of(e.id)=p_unit))
    for share of a,m,e
  ) then raise exception 'FI_ACCESS' using errcode='42501'; end if;

  -- Mọi thao tác đổi dữ liệu FI cùng tổ đều lấy khóa này trước khi sửa dòng.
  perform pg_advisory_xact_lock(hashtextextended('fi-team:' || p_unit, 0));
  select assessment into rating from fi_team_month_assessments
    where org_unit_id=p_unit and year=p_year and month=p_month for share;
  if not found then raise exception 'FI_NO_ASSESSMENT' using errcode='P0001'; end if;
  quota := case rating when 'not_completed' then 0 when 'completed' then 1 else 3 end;

  with candidates as (
    select id, sk_code, revision, coalesce(approved_at,submitted_at,created_at) as approval_date,
      khmt_month=p_month and khmt_year=p_year and (consider_for_khmt or is_counted_for_okr) as in_period,
      status in ('approved','completed')
        and (
          (khmt_month=p_month and khmt_year=p_year and consider_for_khmt and is_counted_for_okr)
          or (khmt_month is null and khmt_year is null and not consider_for_khmt and not is_counted_for_okr)
        )
        and (coalesce(approved_at,submitted_at,created_at) at time zone 'Asia/Ho_Chi_Minh')
          < make_date(p_year,p_month,1) + interval '1 month' as eligible
    from fi_sk where org_unit_id=p_unit
  ), chosen as (
    select id, row_number() over (order by in_period desc nulls last, approval_date, sk_code collate "C", id collate "C") as rank
    from candidates where eligible
  )
  select (select count(*) from chosen),
    array(select id from chosen where rank <= quota order by rank),
    array(select c.id from candidates c where c.in_period
      and not exists (select 1 from chosen where chosen.id=c.id and rank<=quota) order by c.id collate "C"),
    md5(concat_ws('/',p_unit,p_year,p_month,rating,
      (select string_agg(format('%s:%s',id,revision),',' order by id collate "C")
       from candidates where in_period or eligible)))
  into available,selected,released,snapshot;

  preview := jsonb_build_object('org_unit_id',p_unit,'year',p_year,'month',p_month,
    'assessment',rating,'required_count',quota,'available_count',available,'selected_sk_ids',selected,
    'released_sk_ids',released,'can_finalize',available>=quota,'preview_token',snapshot);
  if p_selected is null then return preview; end if;
  perform fi_assert_open_period(p_unit,p_year,p_month);
  if available<quota then raise exception 'FI_SHORTAGE' using errcode='P0001'; end if;
  if p_selected is distinct from selected or p_preview_token is distinct from snapshot then
    raise exception 'FI_PREVIEW_STALE' using errcode='40001';
  end if;
  select * into previous from fi_monthly_allocations
    where org_unit_id=p_unit and year=p_year and month=p_month for update;

  for sk in select * from fi_sk where org_unit_id=p_unit and
    (id=any(released) or (id=any(selected) and khmt_month is null)) order by id for update
  loop
    assigned := sk.id=any(selected);
    event := jsonb_build_object('from_status',sk.status,'to_status',sk.status,
      'changed_by',p_actor,'changed_at',now(),
      'reason',case when assigned then 'khmt_auto_assignment' else 'khmt_auto_unassignment' end,
      'comments',jsonb_build_object('khmt_year',p_year,'khmt_month',p_month,
        'monthly_assessment',rating,'source','monthly_assessment_auto'));
    update fi_sk set khmt_year=case when assigned then p_year end, khmt_month=case when assigned then p_month end,
      consider_for_khmt=assigned,is_counted_for_okr=assigned,updated_by=p_actor,revision=revision+1,
      status_history=status_history || jsonb_build_array(event) where id=sk.id;
    insert into core_audit_log(entity,entity_id,action,created_by,old_value,new_value)
    values('fi_sk',sk.id,event->>'reason',p_actor,
      jsonb_build_object('khmt_month',sk.khmt_month,'khmt_year',sk.khmt_year,'consider_for_khmt',sk.consider_for_khmt),
      jsonb_build_object('khmt_month',case when assigned then p_month end,'khmt_year',case when assigned then p_year end,'consider_for_khmt',assigned));
  end loop;

  if previous.status='finalized' and previous.assessment=rating and previous.selected_sk_ids=to_jsonb(selected)
      and cardinality(released)=0 and not found then
    return preview;
  end if;
  insert into fi_monthly_allocations(org_unit_id,year,month,assessment,required_count,allocated_count,
    available_count,selected_sk_ids,released_sk_ids,finalized_by,finalized_at)
  values(p_unit,p_year,p_month,rating,quota,cardinality(selected),available,to_jsonb(selected),to_jsonb(released),p_actor,now())
  on conflict(org_unit_id,year,month) do update set
    assessment=excluded.assessment,required_count=excluded.required_count,allocated_count=excluded.allocated_count,
    available_count=excluded.available_count,selected_sk_ids=excluded.selected_sk_ids,released_sk_ids=excluded.released_sk_ids,
    status='finalized',finalized_by=p_actor,finalized_at=now(),updated_at=now()
  returning * into saved;
  insert into core_audit_log(entity,entity_id,action,created_by,old_value,new_value)
    values('fi_monthly_allocations',saved.id,'finalize',p_actor,
      case when previous.id is not null then to_jsonb(previous) end,to_jsonb(saved));
  return preview;
end $$;

revoke all on function public.fi_allocate_month(text,text,int,int,text[],text) from public,anon,authenticated;
grant execute on function public.fi_allocate_month(text,text,int,int,text[],text) to service_role;
commit;
