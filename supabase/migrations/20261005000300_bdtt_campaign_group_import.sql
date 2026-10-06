begin;

-- Keep the dedicated Thao/Lap Sheet workflow isolated inside one BDTT campaign.
create or replace function public.bdtt_is_thao_lap_group(p_name text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(regexp_replace(trim(coalesce(p_name, '')), '[[:space:]_/-]+', '', 'g')) in (
    'tháolắptbđk',
    'tháolắptbhtđk',
    'tháolắptbđiềukhiển',
    'thaolaptbdk',
    'thaolaptbhtdk',
    'thaolaptbdieukhien'
  );
$$;

create or replace function public.get_bdtt_thao_lap_import_state(p_campaign_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with snapshot as (
    select jsonb_build_object(
      'trialActive', exists (
        select 1
        from public.bdtt_trial_runs
        where campaign_id = p_campaign_id and status = 'active'
      ),
      'profiles', coalesce((
        select jsonb_agg(to_jsonb(personnel) order by personnel.id)
        from (
          select
            p.id,
            p.username,
            m.resource_name,
            g.name as org_group,
            s.code as subgroup,
            m.role_code as org_role,
            (m.is_active and p.is_active) as is_active
          from public.bdtt_campaign_members m
          join public.profiles p on p.id = m.profile_id
          left join public.bdtt_campaign_groups g on g.id = m.group_id
          left join public.bdtt_campaign_subgroups s on s.id = m.subgroup_id
          where m.campaign_id = p_campaign_id
        ) personnel
      ), '[]'::jsonb),
      'tasks', coalesce((
        select jsonb_agg(to_jsonb(t) order by t.id)
        from public.tasks t
        where t.campaign_id = p_campaign_id
      ), '[]'::jsonb),
      'progress', coalesce((
        select jsonb_agg(to_jsonb(p) order by p.id)
        from public.progress p
        where p.campaign_id = p_campaign_id and p.trial_run_id is null
      ), '[]'::jsonb)
    ) as data
  )
  select data || jsonb_build_object(
    'version', md5(data::text),
    'identityVersion', 'campaign_tagname_wo_v2'
  )
  from snapshot;
$$;

create or replace function public.import_bdtt_thao_lap(
  p_campaign_id uuid,
  p_campaign_version integer,
  p_actor_id uuid,
  p_checksum text,
  p_expected_version text,
  p_sheet_name text,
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
  v_report jsonb;
  v_task public.tasks%rowtype;
  v_next public.tasks%rowtype;
  v_previous public.progress%rowtype;
  v_previous_reports jsonb;
  v_task_id uuid;
  v_run_id uuid;
  v_assigned_member_id uuid;
  v_reporter_member_id uuid;
  v_assigned_group text;
  v_reporter_group text;
  v_now timestamptz;
  v_added integer := 0;
  v_updated integer := 0;
  v_reports integer := 0;
  v_cancelled integer := 0;
  v_max_stt integer;
  v_percent integer;
  v_date date;
  v_note text;
  v_existing_count integer;
begin
  lock table public.bdtt_campaigns, public.bdtt_trial_runs, public.profiles,
    public.bdtt_campaign_members, public.tasks, public.progress in share row exclusive mode;

  if not exists (
    select 1 from public.profiles
    where id = p_actor_id
      and lower(username) = 'vinhlpp'
      and role = 'admin'
      and is_active
  ) then
    raise exception 'Chi DATA admin duoc import nhom.' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.bdtt_campaigns
  where id = p_campaign_id
  for update;
  if not found then
    raise exception 'Khong tim thay dot BDTT.' using errcode = 'P0002';
  end if;
  if v_campaign.version <> p_campaign_version then
    raise exception 'Du lieu dot BDTT da thay doi. Hay tai lai trang.' using errcode = '40001';
  end if;
  if v_campaign.status not in ('draft', 'active', 'correction') then
    raise exception 'Dot BDTT hien dang o che do chi xem.' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.bdtt_trial_runs
    where campaign_id = p_campaign_id and status = 'active'
  ) then
    raise exception 'Hay ket thuc Demo Mode truoc khi import nhom.' using errcode = '40001';
  end if;
  if p_expected_version is null
    or p_expected_version <> (public.get_bdtt_thao_lap_import_state(p_campaign_id)->>'version') then
    raise exception 'Du lieu web da thay doi. Hay xem truoc lai.' using errcode = '40001';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Danh sach import khong hop le.';
  end if;
  if jsonb_array_length(p_rows) > 10000
    or coalesce(p_checksum, '') !~ '^[0-9a-f]{64}$'
    or length(trim(coalesce(p_sheet_name, ''))) = 0 then
    raise exception 'Thong tin import khong hop le.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_rows) r
    group by upper(trim(r->>'tagname')), upper(trim(r->>'wo'))
    having count(*) > 1
  ) then
    raise exception 'Trung cap Tagname + WO trong dot import.';
  end if;
  if jsonb_array_length(p_rows) = 0 then
    return jsonb_build_object('added', 0, 'updated', 0, 'progress', 0, 'cancelled', 0);
  end if;

  select coalesce(max(stt), 0) into v_max_stt
  from public.tasks
  where campaign_id = p_campaign_id;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_task := null;
    v_next := jsonb_populate_record(null::public.tasks, v_row);
    if nullif(trim(v_next.tagname), '') is null
      or nullif(trim(v_next.wo), '') is null
      or nullif(trim(v_next.task_name), '') is null
      or nullif(trim(v_next.duration), '') is null
      or nullif(trim(v_next.nhom_truong), '') is null
      or v_next.start_date is null
      or v_next.finish_date is null
      or v_next.finish_date < v_next.start_date
      or v_next.priority is null
      or v_next.priority not in (1, 2, 3)
      or v_next.progress_mode is null
      or v_next.progress_mode not in ('continuous', 'binary')
      or v_next.is_cancelled is null then
      raise exception 'Dong import thieu du lieu hop le.';
    end if;

    select m.id, g.name into v_assigned_member_id, v_assigned_group
    from public.bdtt_campaign_members m
    left join public.bdtt_campaign_groups g on g.id = m.group_id
    join public.profiles p on p.id = m.profile_id and p.is_active
    where m.campaign_id = p_campaign_id
      and m.profile_id = v_next.assigned_to
      and m.is_active
    limit 1;
    select m.id, g.name into v_reporter_member_id, v_reporter_group
    from public.bdtt_campaign_members m
    left join public.bdtt_campaign_groups g on g.id = m.group_id
    join public.profiles p on p.id = m.profile_id and p.is_active
    where m.campaign_id = p_campaign_id
      and m.profile_id = v_next.reporter_id
      and m.is_active
      and m.can_report
    limit 1;
    if v_assigned_member_id is null
      or v_reporter_member_id is null
      or not public.bdtt_is_thao_lap_group(v_assigned_group)
      or not public.bdtt_is_thao_lap_group(v_reporter_group) then
      raise exception 'Nhan su import nam ngoai nhom Thao/Lap hoac reporter khong du dieu kien.' using errcode = '42501';
    end if;
    if v_next.is_cancelled and length(trim(coalesce(v_next.cancel_reason, ''))) < 3 then
      raise exception 'WO huy phai co ly do.';
    end if;

    select count(*) into v_existing_count
    from public.tasks
    where campaign_id = p_campaign_id
      and trial_run_id is null
      and upper(trim(tagname)) = upper(trim(v_next.tagname))
      and upper(trim(wo)) = upper(trim(v_next.wo));

    if v_next.id is null then
      if v_existing_count <> 0 then
        raise exception 'Cap Tagname + WO da ton tai. Hay xem truoc lai.' using errcode = '40001';
      end if;
      v_max_stt := v_max_stt + 1;
      insert into public.tasks (
        campaign_id, stt, wo, tagname, task_name, nhom, don_vi, section,
        duration, priority, start_date, finish_date, resource_name, nhom_truong,
        assigned_to, reporter_id, assigned_member_id, reporter_member_id,
        task_source, progress_mode, is_cancelled, cancel_reason, created_by, updated_by
      ) values (
        p_campaign_id, v_max_stt, v_next.wo, v_next.tagname, v_next.task_name,
        v_next.nhom, v_next.don_vi, v_next.section, v_next.duration, v_next.priority,
        v_next.start_date, v_next.finish_date, v_next.resource_name, v_next.nhom_truong,
        v_next.assigned_to, v_next.reporter_id, v_assigned_member_id, v_reporter_member_id,
        'ad_hoc', v_next.progress_mode, v_next.is_cancelled, v_next.cancel_reason,
        p_actor_id, p_actor_id
      ) returning id into v_task_id;
      v_added := v_added + 1;
    else
      select * into v_task
      from public.tasks
      where id = v_next.id and campaign_id = p_campaign_id;
      if not found
        or v_existing_count <> 1
        or upper(trim(v_task.tagname)) is distinct from upper(trim(v_next.tagname))
        or upper(trim(v_task.wo)) is distinct from upper(trim(v_next.wo))
        or not public.bdtt_is_thao_lap_group(v_assigned_group) then
        raise exception 'Cong viec khong thuoc campaign/nhom import hoac da thay doi.' using errcode = '42501';
      end if;
      if v_task.is_cancelled and not v_next.is_cancelled then
        raise exception 'Import khong tu mo lai WO da huy.';
      end if;
      if v_next.progress_mode = 'binary' and exists (
        select 1 from public.progress
        where campaign_id = p_campaign_id
          and task_id = v_task.id
          and percent not in (0, 100)
      ) then
        raise exception 'Khong the doi sang 0/100 khi da co tien do trung gian.';
      end if;
      v_task_id := v_task.id;
      update public.tasks
      set tagname = v_next.tagname,
          task_name = v_next.task_name,
          nhom = v_next.nhom,
          don_vi = v_next.don_vi,
          section = v_next.section,
          duration = v_next.duration,
          priority = v_next.priority,
          start_date = v_next.start_date,
          finish_date = v_next.finish_date,
          resource_name = v_next.resource_name,
          nhom_truong = v_next.nhom_truong,
          assigned_to = v_next.assigned_to,
          reporter_id = v_next.reporter_id,
          assigned_member_id = v_assigned_member_id,
          reporter_member_id = v_reporter_member_id,
          progress_mode = v_next.progress_mode,
          is_cancelled = v_next.is_cancelled,
          cancel_reason = v_next.cancel_reason,
          updated_by = p_actor_id,
          updated_at = clock_timestamp()
      where id = v_task_id and campaign_id = p_campaign_id;
      v_updated := v_updated + 1;
    end if;

    if v_next.is_cancelled and not coalesce(v_task.is_cancelled, false) then
      v_cancelled := v_cancelled + 1;
    end if;
    insert into public.bdtt_task_events (campaign_id, task_id, event_type, actor_id, details)
    values (
      p_campaign_id,
      v_task_id,
      'sheet_imported',
      p_actor_id,
      jsonb_build_object(
        'sheet', p_sheet_name,
        'checksum', p_checksum,
        'sheet_row', v_row->'sheetRow',
        'previous_task', to_jsonb(v_task),
        'imported_task', v_row - 'reports'
      )
    );

    if jsonb_typeof(v_row->'reports') is distinct from 'array' then
      raise exception 'Tien do import khong hop le.';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_row->'reports') r
      group by r->>'report_date' having count(*) > 1
    ) then
      raise exception 'Trung ngay bao cao trong mot cong viec.';
    end if;

    for v_report in select value from jsonb_array_elements(v_row->'reports')
    loop
      if coalesce(v_report->>'percent', '') !~ '^\d{1,3}$'
        or coalesce(v_report->>'report_date', '') !~ '^20\d{2}-\d{2}-\d{2}$' then
        raise exception 'Ngay hoac phan tram tien do khong hop le.';
      end if;
      v_percent := (v_report->>'percent')::integer;
      v_date := (v_report->>'report_date')::date;
      if v_percent not between 0 and 100
        or (v_next.progress_mode = 'binary' and v_percent not in (0, 100)) then
        raise exception 'Phan tram tien do khong hop le.';
      end if;

      v_previous := null;
      select * into v_previous
      from public.progress
      where campaign_id = p_campaign_id
        and task_id = v_task_id
        and user_id = v_next.reporter_id
        and report_date = v_date
        and trial_run_id is null
      order by submitted_at desc, id desc
      limit 1;
      v_note := coalesce(v_report->>'note', v_previous.note, '');
      if v_previous.id is not null
        and v_previous.percent = v_percent
        and coalesce(v_previous.note, '') = v_note then
        continue;
      end if;
      select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) into v_previous_reports
      from public.progress p
      where p.campaign_id = p_campaign_id
        and p.task_id = v_task_id
        and p.user_id = v_next.reporter_id
        and p.report_date = v_date
        and p.trial_run_id is null;
      v_now := clock_timestamp();
      if v_previous.id is not null then
        update public.progress
        set percent = v_percent,
            note = v_note,
            submitted_by = p_actor_id,
            submitted_at = v_now,
            updated_at = v_now
        where id = v_previous.id and campaign_id = p_campaign_id;
      else
        insert into public.progress (
          campaign_id, task_id, user_id, reporter_member_id, report_date,
          percent, note, submitted_by, submitted_at, updated_at
        ) values (
          p_campaign_id, v_task_id, v_next.reporter_id, v_reporter_member_id,
          v_date, v_percent, v_note, p_actor_id, v_now, v_now
        );
      end if;
      insert into public.bdtt_task_events (campaign_id, task_id, event_type, actor_id, details)
      values (
        p_campaign_id,
        v_task_id,
        'report_updated',
        p_actor_id,
        jsonb_build_object(
          'previous_reports', v_previous_reports,
          'reporter_id', coalesce(v_previous.user_id, v_next.reporter_id),
          'submitted_by', p_actor_id,
          'report_date', v_date,
          'percent', v_percent,
          'note', v_note,
          'photo_paths', coalesce(to_jsonb(v_previous.photo_paths), '[]'::jsonb),
          'source', p_sheet_name,
          'checksum', p_checksum
        )
      );
      v_reports := v_reports + 1;
    end loop;
  end loop;

  insert into public.google_sheet_sync_runs (
    campaign_id, run_type, status, checksum, actor_id, row_count, stats, completed_at
  ) values (
    p_campaign_id,
    'group_import',
    'success',
    p_checksum,
    p_actor_id,
    jsonb_array_length(p_rows),
    jsonb_build_object(
      'sheet', p_sheet_name,
      'group', 'Thao/Lap',
      'added', v_added,
      'updated', v_updated,
      'progress', v_reports,
      'cancelled', v_cancelled
    ),
    clock_timestamp()
  ) returning id into v_run_id;

  return jsonb_build_object(
    'runId', v_run_id,
    'added', v_added,
    'updated', v_updated,
    'progress', v_reports,
    'cancelled', v_cancelled
  );
end;
$$;

-- Compatibility for an older web process during the additive rollout. These
-- signatures are kept campaign-safe and always target the active campaign.
create or replace function public.get_bdtt_thao_lap_import_state()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.get_bdtt_thao_lap_import_state(public.bdtt_active_campaign_id());
$$;

create or replace function public.import_bdtt_thao_lap(
  p_actor_id uuid,
  p_checksum text,
  p_expected_version text,
  p_sheet_name text,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.bdtt_campaigns%rowtype;
begin
  select * into v_campaign
  from public.bdtt_campaigns
  where status = 'active'
  limit 1;
  if not found then
    raise exception 'Khong co dot BDTT dang hoat dong.' using errcode = 'P0002';
  end if;
  return public.import_bdtt_thao_lap(
    v_campaign.id,
    v_campaign.version,
    p_actor_id,
    p_checksum,
    p_expected_version,
    p_sheet_name,
    p_rows
  );
end;
$$;

revoke all on function public.get_bdtt_thao_lap_import_state(uuid) from public, anon, authenticated;
revoke all on function public.import_bdtt_thao_lap(uuid, integer, uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.get_bdtt_thao_lap_import_state() from public, anon, authenticated;
revoke all on function public.import_bdtt_thao_lap(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.get_bdtt_thao_lap_import_state(uuid) to service_role;
grant execute on function public.import_bdtt_thao_lap(uuid, integer, uuid, text, text, text, jsonb) to service_role;
grant execute on function public.get_bdtt_thao_lap_import_state() to service_role;
grant execute on function public.import_bdtt_thao_lap(uuid, text, text, text, jsonb) to service_role;

commit;
