-- Tổ trưởng kíp trực ca + phân kíp thật của Tổ trực ca (anh Vinh chốt 17/12/2026, docs/02 mục 3, docs/11 #5).
-- Chỉ THÊM: vai trò 'crew_head', cột scope_crew. Không xóa/đổi tên bảng, cột có dữ liệu.
-- Chạy được nhiều lần (idempotent). Không chạy lên production khi chưa có backup đã thử khôi phục và anh Vinh chưa đồng ý.

-- 1. Cột kíp phụ trách
alter table public.core_role_assignments
  add column if not exists scope_crew smallint check (scope_crew between 1 and 4);

-- 2. Cho phép vai trò crew_head (gỡ ràng buộc role cũ theo nội dung, rồi tạo lại có tên)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.core_role_assignments'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%manager%deputy_manager%'
  loop
    execute format('alter table public.core_role_assignments drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.core_role_assignments
  add constraint core_role_assignments_role_check
  check (role in ('manager','deputy_manager','unit_head','coordinator','admin','crew_head'));

alter table public.core_role_assignments drop constraint if exists core_role_assignments_crew_head_scope_check;
alter table public.core_role_assignments
  add constraint core_role_assignments_crew_head_scope_check
  check (role <> 'crew_head' or (scope_unit_id is not null and scope_crew is not null));

-- 3. Phân kíp thật (danh sách anh Vinh gửi 17/12/2026, bảng 01/12/2026). Sửa dòng phân công đang hiệu lực.
with real_crew(employee_id, crew) as (
  values
    ('000099', 1), ('000467', 1), ('000327', 1), ('000935', 1),
    ('000100', 2), ('000328', 2), ('001083', 2),
    ('000097', 3), ('000472', 3), ('000952', 3),
    ('000103', 4), ('000471', 4), ('001303', 4), ('000473', 4)
),
changed as (
  update public.core_employee_assignments a
     set crew = r.crew::smallint
    from real_crew r
   where a.employee_id = r.employee_id
     and a.org_unit_id = 'tructa'
     and a.valid_to is null
     and a.crew is distinct from r.crew::smallint
  returning a.employee_id, a.crew
)
insert into public.core_audit_log (entity, entity_id, action, new_value, reason, created_by)
select 'core_employee_assignments', employee_id, 'update', jsonb_build_object('crew', crew),
       'Phân kíp thật Tổ trực ca (17/12/2026)', null
from changed;

-- 4. Gán 4 Tổ trưởng kíp (Lợi vẫn giữ unit_head tructa: sửa cả tổ, duyệt cấp 1)
insert into public.core_role_assignments (employee_id, role, scope_unit_id, scope_crew, valid_from, note)
select v.employee_id, 'crew_head', 'tructa', v.crew::smallint, date '2026-12-17', 'Tổ trưởng kíp (17/12/2026)'
from (values ('000099', 1), ('000100', 2), ('000097', 3), ('000103', 4)) as v(employee_id, crew)
where exists (select 1 from public.core_employees e where e.id = v.employee_id)
  and not exists (
    select 1 from public.core_role_assignments r
    where r.employee_id = v.employee_id and r.role = 'crew_head' and r.scope_unit_id = 'tructa'
      and r.scope_crew = v.crew::smallint and r.valid_to is null
  );
