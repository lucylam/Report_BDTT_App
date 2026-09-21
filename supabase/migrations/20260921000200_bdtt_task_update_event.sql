begin;

alter table public.bdtt_task_events
  drop constraint if exists bdtt_task_events_event_type_check;
alter table public.bdtt_task_events
  add constraint bdtt_task_events_event_type_check
  check (event_type in (
    'created_ad_hoc',
    'task_updated',
    'reassigned',
    'cancelled',
    'report_updated',
    'sheet_imported'
  ));

commit;
