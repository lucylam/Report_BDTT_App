-- =====================================================================
-- 01_schema.sql — Tạo bảng module FI trong BDTT_WebApp (bản 2, 15/12/2026: chuẩn hoá theo docs/13)
-- Chạy MỘT lần, trong một transaction. Không sửa bảng có sẵn nào,
-- chỉ THÊM: 6 bảng fi_*, 3 hàm fi_*, policy RLS, bucket fi-images,
-- 1 dòng app_modules. Gỡ bằng 99_rollback.sql.
-- Quy ước theo các module xuong (wr_/cv_/lv_):
--   * người = core_employees.id (mã NV 6 số), đơn vị = core_org_units.id
--   * RLS chỉ cho ĐỌC; mọi thao tác ghi đi qua API server (service role)
-- =====================================================================
begin;

-- ---------- Phân quyền FI: dùng app_module_memberships (module_key='fi') ----------
-- role: staff | team_account | fi_coordinator | workshop_leader | fi_admin
--   fi_admin = điều phối FI, mọi thao tác nghiệp vụ FI (anh Vinh chốt 15/12/2026).
--   Admin kỹ thuật của trang (profiles.role / core admin) KHÔNG tự có quyền nghiệp vụ FI.
-- is_active = false: chưa hiện trên cổng tới khi có trang /xuong/fi (bật ở PR có trang xem).
insert into public.app_modules (key, label, short_label, description, icon, admin_href, worker_href, default_access, is_active, sort_order)
values ('fi', 'Sáng kiến FI', 'FI', 'Đăng ký, xét duyệt và theo dõi sáng kiến cải tiến (SK-CTKT), ma trận KHMT', 'lightbulb', '/xuong/fi', '/xuong/fi', false, false, 40)
on conflict (key) do nothing;

create or replace function public.fi_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.app_module_memberships m
  where m.module_key = 'fi' and m.profile_id = auth.uid() and m.is_active
$$;

create or replace function public.fi_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select public.fi_role() is not null
$$;

-- ---------- 1. Sáng kiến (từ sk_ctkt) ----------
create table public.fi_sk (
  id                          text primary key,            -- giữ nguyên id web cũ
  sk_code                     text not null unique,
  title                       text not null,
  author_name                 text not null,
  author_employee_id          text references public.core_employees(id),
  org_unit_id                 text not null references public.core_org_units(id),
  legacy_team                 text not null,               -- mã tổ cũ: TBCH/TBĐL/TBHTĐK/TCĐK/Workshop_Staff
  content_description         text not null,
  completion_plan             text not null,
  status                      text not null check (status in
                                ('draft','submitted','need_more_info','reviewed','approved','rejected','deferred','cancelled','completed')),
  status_history              jsonb not null default '[]'::jsonb,   -- lịch sử web cũ (chỉ đọc); thao tác mới ghi core_approvals + core_audit_log
  fi_coordinator_comments     text,
  workshop_leader_conclusion  text,
  decision_note               text,
  consider_for_khmt           boolean not null default false,
  khmt_month                  int check (khmt_month between 1 and 12),
  khmt_year                   int,
  is_public                   boolean not null default false,
  is_counted_for_okr          boolean not null default false,
  is_historical_import        boolean not null default false,
  bm01_source_file            text,
  bm01_source_sheet           text,
  bm01_source_row             int,
  bm01_raw_conclusion         text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz,
  submitted_at                timestamptz,
  reviewed_at                 timestamptz,
  approved_at                 timestamptz,
  completed_at                timestamptz,
  revision                    int not null default 1,
  execution_status            text check (execution_status in ('in_progress','completed','auto_completed','paused')),
  execution_note              text,
  execution_updated_at        timestamptz,
  execution_updated_by        text,                        -- mã NV, hoặc 'system'
  legacy_author_user_id       text,                        -- tên đăng nhập web cũ / 'historical-import'
  created_by                  text references public.core_employees(id),   -- người gửi (mã NV); null = hệ thống/nhập lịch sử
  updated_by                  text references public.core_employees(id)
);
create index fi_sk_unit_idx   on public.fi_sk (org_unit_id);
create index fi_sk_status_idx on public.fi_sk (status);
create index fi_sk_khmt_idx   on public.fi_sk (khmt_year, khmt_month);
create index fi_sk_author_idx on public.fi_sk (author_employee_id);
create trigger fi_sk_touch before update on public.fi_sk for each row execute function public.core_touch();

-- ---------- 2. Ảnh sáng kiến (từ sk_images) ----------
create table public.fi_sk_images (
  id            text primary key,
  sk_id         text not null references public.fi_sk(id) on delete cascade,
  file_id       uuid references public.core_files(id),
  storage_path  text not null,                             -- đường dẫn trong bucket fi-images
  file_name     text not null,
  file_size     int not null,
  content_type  text,
  stage         text not null default 'registration' check (stage in ('registration','completion')),
  uploaded_by   text not null,                             -- mã NV
  uploaded_at   timestamptz not null default now(),
  legacy_file_path text                                    -- /app/storage/uploads/images/...
);
create index fi_sk_images_sk_idx on public.fi_sk_images (sk_id);

-- ---------- 3. Bộ đếm cấp mã SK (từ sk_code_sequences) ----------
create table public.fi_sk_code_sequences (
  prefix      text primary key,                            -- vd FI/07/2026-TCĐK
  next_value  int not null
);

-- ---------- 4. Mức đánh giá tháng của tổ, dùng cho ma trận FI ----------
-- Web cũ lấy từ team_reports / historical_snapshots (module OKR, KHÔNG chuyển).
-- Ở đây chỉ giữ kết quả đã chốt; tháng mới do điều phối FI nhập tay.
create table public.fi_team_month_assessments (
  org_unit_id     text not null references public.core_org_units(id),
  year            int  not null,
  month           int  not null check (month between 1 and 12),
  assessment      text not null check (assessment in ('not_completed','completed','good','excellent')),
                                                           -- nhãn: Không hoàn thành / Hoàn thành / Hoàn thành tốt / Hoàn thành xuất sắc
  assessment_raw  text,                                    -- giá trị gốc (vd 'HT tốt')
  source          text not null check (source in ('team_report','historical_snapshot','manual')),
  updated_at      timestamptz not null default now(),
  updated_by      text,                                    -- mã NV; 'migration:<nguồn>' với dữ liệu chuyển
  primary key (org_unit_id, year, month)
);

-- ---------- 5. Phân bổ FI theo tháng (web cũ chưa có dòng nào) ----------
create table public.fi_monthly_allocations (
  id                   text primary key default gen_random_uuid()::text,
  org_unit_id          text not null references public.core_org_units(id),
  year                 int not null,
  month                int not null check (month between 1 and 12),
  assessment           text not null check (assessment in ('not_completed','completed','good','excellent')),
  required_count       int not null,
  allocated_count      int not null,
  available_count      int not null,
  selected_sk_ids      jsonb not null default '[]'::jsonb,
  released_sk_ids      jsonb not null default '[]'::jsonb,
  allocation_strategy  text not null default 'oldest_approved_first',
  status               text not null default 'finalized',
  finalized_by         text not null,
  finalized_at         timestamptz not null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz,
  unique (org_unit_id, year, month)
);

-- ---------- 6. Nhật ký FI của web cũ (chỉ để tra cứu) ----------
create table public.fi_legacy_audit (
  id           text primary key,
  actor        text not null,                              -- mã NV, hoặc system/anonymous/tên cũ
  entity_type  text not null,
  entity_id    text not null,
  action       text not null,
  changes      jsonb,
  created_at   timestamptz not null
);
create index fi_legacy_audit_entity_idx on public.fi_legacy_audit (entity_id);

-- ---------- RLS: chỉ ĐỌC, ghi qua server ----------
alter table public.fi_sk                     enable row level security;
alter table public.fi_sk_images              enable row level security;
alter table public.fi_sk_code_sequences      enable row level security;
alter table public.fi_team_month_assessments enable row level security;
alter table public.fi_monthly_allocations    enable row level security;
alter table public.fi_legacy_audit           enable row level security;

-- Thành viên FI xem mọi SK đã gửi; bản nháp chỉ tác giả (và admin) xem — giống can_view_sk() web cũ
create policy read_member on public.fi_sk for select to authenticated
  using (public.fi_is_member() and (status <> 'draft' or author_employee_id = public.core_me() or created_by = public.core_me() or public.fi_role() = 'fi_admin'));

create policy read_member on public.fi_sk_images for select to authenticated
  using (exists (select 1 from public.fi_sk s where s.id = fi_sk_images.sk_id));   -- RLS của fi_sk áp dụng tiếp

create policy read_member on public.fi_team_month_assessments for select to authenticated
  using (public.fi_is_member());

create policy read_member on public.fi_monthly_allocations for select to authenticated
  using (public.fi_is_member());

create policy read_admin on public.fi_legacy_audit for select to authenticated
  using (public.fi_role() in ('fi_admin','fi_coordinator'));
-- fi_sk_code_sequences: không policy => chỉ server đọc/ghi.

-- ---------- Storage: bucket riêng, private ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fi-images', 'fi-images', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Đường dẫn: sk/<sk_id>/<image_id>.<ext>; xem được khi xem được SK đó
create policy fi_images_read on storage.objects for select to authenticated
  using (bucket_id = 'fi-images'
         and exists (select 1 from public.fi_sk s where s.id = (storage.foldername(name))[2]));

revoke execute on function public.fi_role(), public.fi_is_member() from anon, public;
grant  execute on function public.fi_role(), public.fi_is_member() to authenticated;

-- ---------- Quyền Data API (như 20261209000400): chỉ service_role, không cấp anon ----------
-- Supabase không tự cấp quyền cho bảng mới trong public; app đọc/ghi qua server bằng service_role.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relname like 'fi\_%' and c.relkind = 'r'
  loop
    execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
    execute format('revoke all on public.%I from anon', r.relname);
  end loop;
end $$;
grant execute on function public.fi_role(), public.fi_is_member() to service_role;

commit;
