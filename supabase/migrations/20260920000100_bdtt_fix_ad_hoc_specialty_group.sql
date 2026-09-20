with specialty_counts as (
  select
    assigned_to,
    btrim(nhom) as specialty_group,
    count(*) as task_count
  from public.tasks
  where trial_run_id is null
    and task_source = 'plan'
    and assigned_to is not null
    and nullif(btrim(nhom), '') is not null
  group by assigned_to, btrim(nhom)
),
ranked_specialties as (
  select
    assigned_to,
    specialty_group,
    row_number() over (
      partition by assigned_to
      order by task_count desc, specialty_group asc
    ) as specialty_rank
  from specialty_counts
)
update public.tasks as task
set
  nhom = specialty.specialty_group,
  updated_at = now()
from ranked_specialties as specialty
where task.trial_run_id is null
  and task.task_source = 'ad_hoc'
  and task.assigned_to = specialty.assigned_to
  and specialty.specialty_rank = 1
  and lower(btrim(task.nhom)) in (
    lower('Tổ TBĐL&ĐK'),
    lower('TB Chấp hành'),
    lower('TB Đo lường'),
    lower('TB HT Điều khiển'),
    lower('Tháo/Lắp TB ĐK'),
    lower('Hậu cần & Tổng hợp')
  );
