-- Cổng Xưởng · Giai đoạn 0 · Nối nhân sự Xưởng với tài khoản đăng nhập BDTT (docs/12 mục 3, bước 4).
-- Ghép core_employees.id với public.profiles.employee_code (bỏ ký tự không phải số, đệm đủ 6 số).
-- Chỉ nối khi: nhân sự chưa có tài khoản, đúng 1 tài khoản còn hoạt động khớp mã, tài khoản đó chưa nối người khác.
-- Không đổi bảng/cột BDTT (chỉ đọc public.profiles). Chạy lại được: lần 2 không đổi gì.
-- Mỗi lần nối ghi 1 dòng core_audit_log (created_by null = hệ thống).

with candidates as (
  select e.id as emp_id, p.id as profile_id
  from public.core_employees e
  join public.profiles p
    on lpad(regexp_replace(coalesce(p.employee_code, ''), '\D', '', 'g'), 6, '0') = e.id
  where e.auth_user_id is null
    and p.is_active
    and length(regexp_replace(coalesce(p.employee_code, ''), '\D', '', 'g')) between 1 and 6
),
unique_matches as (
  select emp_id, (array_agg(profile_id))[1] as profile_id
  from candidates
  group by emp_id
  having count(*) = 1
),
linked as (
  update public.core_employees e
     set auth_user_id = d.profile_id
    from unique_matches d
   where e.id = d.emp_id
     and e.auth_user_id is null
     and not exists (select 1 from public.core_employees x where x.auth_user_id = d.profile_id)
  returning e.id, e.auth_user_id
)
insert into public.core_audit_log (created_by, entity, entity_id, action, old_value, new_value, reason)
select null, 'core_employees', n.id, 'update',
       jsonb_build_object('auth_user_id', null),
       jsonb_build_object('auth_user_id', n.auth_user_id),
       'Nối tài khoản BDTT theo mã nhân viên (migration 20261209000300)'
from linked n;
