-- 0003 · Lõi Công việc (docs/05)

create table cv_tasks (
  id               uuid primary key default gen_random_uuid(),
  org_unit_id      text not null references core_org_units(id),
  kind             text not null check (kind in ('bddk_ton','scdx','phat_sinh','khac','khmt','du_an','chuyen_nganh','tuan_toi')),
  title            text not null,                 -- tự sinh từ detail để tìm kiếm / hiển thị
  detail           jsonb not null default '{}',   -- trường riêng theo kind (docs/05 mục 1)
  assignee_id      text references core_employees(id),
  created_by       text references core_employees(id),
  progress         smallint not null default 0 check (progress >= 0),   -- cho phép > 100 (KHMT)
  status_text      text not null default '',      -- tình hình hiện tại (nhiều dòng)
  state            text not null default 'mo' check (state in ('mo','xong','huy')),
  closed           boolean not null default false,-- bddk_ton: đã xử lý
  done_at          timestamptz,
  report_to_xuong  boolean not null default false,
  repeat_weekly    boolean not null default false,-- tuan_toi lặp lại
  khmt_item_id     uuid,                          -- giai đoạn 4: references kh_items
  source           text not null default 'web' check (source in ('web','gsheet','wo_import')),
  external_ref     text,                          -- số WO hoặc ID dòng Google Sheet
  image_file_ids   uuid[] not null default '{}',  -- core_files
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (org_unit_id, source, external_ref)
);
create index cv_tasks_unit_kind_idx on cv_tasks (org_unit_id, kind, state);
create index cv_tasks_assignee_idx on cv_tasks (assignee_id) where state = 'mo';

create table cv_task_updates (
  id           bigint generated always as identity primary key,
  task_id      uuid not null references cv_tasks(id) on delete cascade,
  at           timestamptz not null default now(),
  by_id        text references core_employees(id),
  progress     smallint,
  status_text  text,
  detail_diff  jsonb,                             -- vd {"ket_qua":"Đạt"}
  state        text,
  no_change    boolean not null default false     -- bấm "Không đổi"
);
create index cv_task_updates_task_idx on cv_task_updates (task_id, at desc);

-- Ghi lịch sử khi đổi tiến độ / tình hình / trạng thái / kết quả.
-- Người sửa lấy từ setting phiên app.actor (server đặt: select set_config('app.actor','000330',true)).
create or replace function cv_log_update() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.state = 'xong' and old.state <> 'xong' then new.done_at := now(); end if;
  if new.progress is distinct from old.progress or new.status_text is distinct from old.status_text
     or new.state is distinct from old.state or new.closed is distinct from old.closed
     or (new.detail->>'ket_qua') is distinct from (old.detail->>'ket_qua') then
    insert into cv_task_updates (task_id, by_id, progress, status_text, detail_diff, state)
    values (new.id, nullif(current_setting('app.actor', true),''), new.progress, new.status_text,
            case when (new.detail->>'ket_qua') is distinct from (old.detail->>'ket_qua')
                 then jsonb_build_object('ket_qua', new.detail->>'ket_qua') end,
            new.state);
  end if;
  return new;
end $$;
create trigger cv_tasks_log before update on cv_tasks for each row execute function cv_log_update();

alter table cv_tasks        enable row level security;
alter table cv_task_updates enable row level security;
create policy read_unit on cv_tasks for select to authenticated
  using (core_can_view_unit(core_me(), org_unit_id));
create policy read_unit on cv_task_updates for select to authenticated
  using (exists (select 1 from cv_tasks t where t.id = task_id and core_can_view_unit(core_me(), t.org_unit_id)));
