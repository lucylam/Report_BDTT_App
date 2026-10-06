-- Run manually only after the 2026 backfill and the campaign-aware application
-- have been verified in production. This file is intentionally outside the
-- automatic migrations directory so the additive rollout remains reversible.
begin;

do $$
declare
  v_table text;
  v_null_count bigint;
begin
  foreach v_table in array array[
    'tasks',
    'progress',
    'import_batches',
    'daily_snapshots',
    'google_sheet_sync_runs',
    'data_issue_reports',
    'bdtt_task_events',
    'bdtt_abnormalities',
    'bdtt_trial_runs'
  ]
  loop
    execute format('select count(*) from public.%I where campaign_id is null', v_table)
      into v_null_count;
    if v_null_count > 0 then
      raise exception 'Cannot finalize campaign constraints: %.campaign_id has % null rows',
        v_table,
        v_null_count;
    end if;
  end loop;

  if exists (
    select 1
    from public.tasks t
    left join public.bdtt_campaign_members assigned_member
      on assigned_member.id = t.assigned_member_id
     and assigned_member.campaign_id = t.campaign_id
    left join public.bdtt_campaign_members reporter_member
      on reporter_member.id = t.reporter_member_id
     and reporter_member.campaign_id = t.campaign_id
    where (t.assigned_member_id is not null and assigned_member.id is null)
       or (t.reporter_member_id is not null and reporter_member.id is null)
  ) then
    raise exception 'Cannot finalize campaign constraints: tasks contain cross-campaign members';
  end if;

  if exists (
    select 1
    from public.progress p
    join public.tasks t on t.id = p.task_id
    where p.campaign_id <> t.campaign_id
  ) then
    raise exception 'Cannot finalize campaign constraints: progress contains cross-campaign tasks';
  end if;

  if exists (
    select 1 from public.app_notifications
    where module = 'bdtt' and campaign_id is null
  ) then
    raise exception 'Cannot finalize campaign constraints: BDTT notifications are missing campaign_id';
  end if;
end
$$;

alter table public.tasks alter column campaign_id set not null;
alter table public.progress alter column campaign_id set not null;
alter table public.import_batches alter column campaign_id set not null;
alter table public.daily_snapshots alter column campaign_id set not null;
alter table public.google_sheet_sync_runs alter column campaign_id set not null;
alter table public.data_issue_reports alter column campaign_id set not null;
alter table public.bdtt_task_events alter column campaign_id set not null;
alter table public.bdtt_abnormalities alter column campaign_id set not null;
alter table public.bdtt_trial_runs alter column campaign_id set not null;

alter table public.app_notifications
  drop constraint if exists app_notifications_bdtt_campaign_required;
alter table public.app_notifications
  add constraint app_notifications_bdtt_campaign_required
  check (module <> 'bdtt' or campaign_id is not null) not valid;
alter table public.app_notifications
  validate constraint app_notifications_bdtt_campaign_required;

commit;
