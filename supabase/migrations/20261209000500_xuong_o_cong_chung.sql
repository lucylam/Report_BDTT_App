-- Cổng Xưởng · Giai đoạn 0 · Thêm ô "Xưởng Điều khiển" trên trang chủ cổng chung (app_modules, docs/12 bước 7).
-- Chỉ thêm dữ liệu vào bảng sẵn có của cổng; không đổi bảng/cột BDTT, không đổi ô BDTT/AM.
-- default_access = false: chỉ 55 người Xưởng đã nối tài khoản thấy ô này (app_module_memberships).
-- Production: chỉ chạy khi đã deploy route /xuong (nếu không ô sẽ dẫn tới trang 404).
-- Chạy lại được.

insert into public.app_modules (
  key, label, short_label, description, icon, admin_href, worker_href, default_access, sort_order
) values (
  'xuong', 'Cổng quản lý Xưởng', 'Xưởng',
  'Kế hoạch nghỉ phép, báo cáo tuần, công việc và nhân sự Xưởng Điều khiển.',
  'dashboard', '/xuong', '/xuong', false, 30
)
on conflict (key) do nothing;

insert into public.app_module_memberships (module_key, profile_id, role, is_active)
select 'xuong', e.auth_user_id, 'member', true
from public.core_employees e
where e.auth_user_id is not null and e.active
on conflict (module_key, profile_id) do nothing;
