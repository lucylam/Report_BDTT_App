-- Read-only cutover verification. Save the output before and after applying
-- 20261005000100_bdtt_campaigns.sql and compare every count.
with campaign as (
  select id from public.bdtt_campaigns where code = 'BDTT-2026'
)
select 'tasks_total' as metric, count(*)::bigint as value from public.tasks
union all select 'tasks_plan', count(*) from public.tasks where task_source = 'plan'
union all select 'tasks_ad_hoc', count(*) from public.tasks where task_source = 'ad_hoc'
union all select 'tasks_cancelled', count(*) from public.tasks where is_cancelled
union all select 'progress', count(*) from public.progress
union all select 'progress_with_note', count(*) from public.progress where length(trim(coalesce(note, ''))) > 0
union all select 'progress_with_photo', count(*) from public.progress where photo_path is not null or cardinality(coalesce(photo_paths, '{}'::text[])) > 0
union all select 'data_issues', count(*) from public.data_issue_reports
union all select 'abnormalities', count(*) from public.bdtt_abnormalities
union all select 'task_events', count(*) from public.bdtt_task_events
union all select 'import_batches', count(*) from public.import_batches
union all select 'sheet_sync_runs', count(*) from public.google_sheet_sync_runs
union all select 'daily_snapshots', count(*) from public.daily_snapshots
union all select 'bdtt_notifications', count(*) from public.app_notifications where module = 'bdtt'
union all select 'am_tasks', count(*) from public.am_tasks
union all select 'am_task_assignees', count(*) from public.am_task_assignees
union all select 'am_task_photos', count(*) from public.am_task_photos
union all select 'am_task_events', count(*) from public.am_task_events;

select source, orphan_count
from (
  select 'tasks_without_campaign' as source, count(*)::bigint as orphan_count
  from public.tasks where campaign_id is null
  union all
  select 'progress_without_campaign', count(*) from public.progress where campaign_id is null
  union all
  select 'progress_wrong_campaign', count(*)
  from public.progress p join public.tasks t on t.id = p.task_id
  where p.campaign_id is distinct from t.campaign_id
  union all
  select 'task_assignee_wrong_campaign', count(*)
  from public.tasks t join public.bdtt_campaign_members m on m.id = t.assigned_member_id
  where t.campaign_id is distinct from m.campaign_id
  union all
  select 'task_reporter_wrong_campaign', count(*)
  from public.tasks t join public.bdtt_campaign_members m on m.id = t.reporter_member_id
  where t.campaign_id is distinct from m.campaign_id
  union all
  select 'bdtt_notifications_without_campaign', count(*)
  from public.app_notifications where module = 'bdtt' and campaign_id is null
  union all
  select 'am_notifications_with_campaign', count(*)
  from public.app_notifications where module = 'am' and campaign_id is not null
) checks
order by source;

select
  c.code,
  c.status,
  count(distinct t.id) as tasks,
  count(distinct p.id) as progress,
  count(distinct m.id) as members
from public.bdtt_campaigns c
left join public.tasks t on t.campaign_id = c.id
left join public.progress p on p.campaign_id = c.id
left join public.bdtt_campaign_members m on m.campaign_id = c.id
group by c.id, c.code, c.status
order by c.campaign_year, c.code;
