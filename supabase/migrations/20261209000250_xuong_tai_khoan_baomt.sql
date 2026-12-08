-- Cổng Xưởng · Giai đoạn 0 · Tạo tài khoản đăng nhập cho người duy nhất trong 55 người chưa có tài khoản BDTT
-- (Mai Thái Bảo, mã 001506, tên đăng nhập baomt — anh Vinh chốt, docs/11 #4).
-- Dùng đúng cơ chế sẵn có của BDTT: profiles.password_hash = null → đăng nhập bằng mật khẩu khởi tạo mặc định
-- của BDTT và bắt đổi mật khẩu ngay lần đầu (app/api/auth/login). Không lưu mật khẩu trong file này.
-- resource_name, nhom để trống: không xuất hiện trong danh sách giao việc BDTT.
-- Chạy lại được: đã có tài khoản baomt hoặc đã có tài khoản mang mã 001506 thì bỏ qua.

do $$
declare
  v_id   uuid := gen_random_uuid();
  v_name text;
begin
  select full_name into v_name from public.core_employees where id = '001506';
  if v_name is null then
    raise notice 'Bỏ qua: chưa có nhân sự 001506 trong core_employees';
    return;
  end if;
  if exists (select 1 from public.profiles where lower(username) = 'baomt')
     or exists (select 1 from public.profiles
                where lpad(regexp_replace(coalesce(employee_code, ''), '\D', '', 'g'), 6, '0') = '001506') then
    raise notice 'Bỏ qua: đã có tài khoản baomt hoặc mã 001506';
    return;
  end if;

  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at,
                          raw_app_meta_data, raw_user_meta_data)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', 'baomt@bdtt.local',
          now(), now(), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
          jsonb_build_object('username', 'baomt', 'full_name', v_name, 'employee_code', '001506'));

  insert into public.profiles (id, email, username, employee_code, full_name, role, must_change_password, is_active)
  values (v_id, 'baomt@bdtt.local', 'baomt', '001506', v_name, 'worker', true, true);
end $$;
