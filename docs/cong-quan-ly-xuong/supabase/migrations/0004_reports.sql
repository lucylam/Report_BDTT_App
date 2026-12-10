-- 0004 · Báo cáo tuần Đội, Xưởng (docs/06, docs/07)

create table wr_reports (
  id                 uuid primary key default gen_random_uuid(),
  org_unit_id        text not null references core_org_units(id),
  iso_week           text not null check (iso_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  week_start         date not null,                 -- thứ Hai
  status             text not null default 'nhap' check (status in ('nhap','da_gui','da_nhan','tra_lai')),
  cutoff_date        date,                          -- ngày chốt số BDĐK
  bddk_kh            int check (bddk_kh >= 0),      -- kế hoạch tháng
  bddk_th            int check (bddk_th >= 0),      -- thực hiện lũy kế tháng đến ngày chốt
  scdx_total         int, scdx_dat int, scdx_chua_dat int, scdx_theo_doi int,
  comment            text not null default '',
  proposal           text not null default '',
  proposal_to_xuong  boolean not null default false,
  sent_at            timestamptz, sent_by text references core_employees(id),
  late_minutes       int,
  received_at        timestamptz, received_by text references core_employees(id),
  returned_at        timestamptz, returned_by text references core_employees(id), return_reason text,
  snapshot           jsonb,                         -- đóng băng khi gửi (docs/06 mục 5)
  source             text not null default 'web' check (source in ('web','gsheet')),
  unique (org_unit_id, iso_week),
  check (status <> 'tra_lai' or coalesce(return_reason,'') <> '')
);

-- KH/TH BDĐK theo tháng cho lũy kế năm (tháng đã chốt)
create table wr_month_numbers (
  org_unit_id  text not null references core_org_units(id),
  month        date not null check (extract(day from month) = 1),
  kh           int not null check (kh >= 0),
  th           int not null check (th >= 0),
  primary key (org_unit_id, month)
);

-- Giai đoạn chuyển tiếp: Google Sheet theo mẫu chung của từng đội
create table wr_gsheet_sources (
  org_unit_id   text primary key references core_org_units(id),
  sheet_id      text not null,
  last_sync_at  timestamptz,
  last_status   text check (last_status in ('ok','loi')),
  last_errors   jsonb                               -- [{tab, row, col, msg}]
);

create table pr_reports (
  iso_week      text primary key check (iso_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  status        text not null default 'nhap' check (status in ('nhap','cho_qd','da_gui')),
  texts         jsonb not null default '{}',        -- câu chữ người tổng hợp sửa (mục 3, 6, 7)
  qd_comment    text not null default '',
  compiled_by   text references core_employees(id), compiled_at timestamptz,
  approved_by   text references core_employees(id), approved_at timestamptz,
  sent_at       timestamptz,
  recipients    jsonb,                              -- {to:[...], cc:[...]}
  snapshot      jsonb,
  png_file_id   uuid references core_files(id)
);

alter table wr_reports        enable row level security;
alter table wr_month_numbers  enable row level security;
alter table wr_gsheet_sources enable row level security;
alter table pr_reports        enable row level security;
create policy read_unit on wr_reports       for select to authenticated using (core_can_view_unit(core_me(), org_unit_id));
create policy read_unit on wr_month_numbers for select to authenticated using (core_can_view_unit(core_me(), org_unit_id));
create policy read_lead on pr_reports       for select to authenticated
  using (core_is_xuong_viewer(core_me()) or core_has_role(core_me(),'truong_don_vi'));
-- wr_gsheet_sources: chỉ server.
