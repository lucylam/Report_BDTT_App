-- XÓA PHẦN CỔNG XƯỞNG TRÊN DB THỬ (xuong-thu) để chạy lại 9 migration đã chuẩn hóa (docs/13 mục 5).
-- KHÔNG CHẠY TRÊN PRODUCTION. Không đụng bảng BDTT/AM (profiles, tasks, bdtt_*, am_*, app_*).
-- Giữ lại (migration chạy lại được, không tạo trùng): tài khoản baomt trong auth.users/profiles, dòng 'xuong' trong app_modules.
--
-- Cách chạy (SQL Editor của project xuong-thu):
--   1. Bỏ dấu "--" ở dòng set_config ngay dưới đây.
--   2. Chạy cả file (một giao dịch: lỗi ở đâu thì không xóa gì). Sau đó chạy lần lượt 9 file supabase/migrations/2026120900*_xuong_*.sql theo thứ tự tên.

begin;

-- select set_config('app.confirm_reset', 'xuong-thu', true);

do $$
begin
  if coalesce(current_setting('app.confirm_reset', true), '') <> 'xuong-thu' then
    raise exception 'Dừng: chưa xác nhận. Đây chỉ dành cho DB thử xuong-thu (xem đầu file).';
  end if;
end $$;

-- Bảng (cả tên cũ trước 09/12/2026). cascade: kéo theo khóa ngoại, policy, trigger, chỉ mục của chính các bảng này.
drop table if exists
  public.wr_reports, public.wr_pm_monthly, public.wr_month_numbers, public.wr_gsheet_sources,
  public.lv_adhoc_logs, public.lv_change_requests, public.lv_balance_adjustments, public.lv_balances,
  public.lv_plan_rows, public.lv_plans, public.lv_shift_patterns, public.lv_holidays, public.lv_codes,
  public.core_approvals, public.core_notifications, public.core_files, public.core_audit_log,
  public.core_settings, public.core_role_assignments, public.core_employee_assignments,
  public.core_employees, public.core_org_units
cascade;

-- Hàm của Cổng Xưởng (mọi chữ ký).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'core_can_view_unit', 'core_has_role', 'core_is_xuong_viewer', 'core_me', 'core_today', 'core_touch', 'core_unit_of',
        'lv_balance_at', 'lv_base_code', 'lv_quota_used', 'lv_rows_validate', 'lv_sums'
      )
  loop
    execute format('drop function if exists %s cascade', f.sig);
  end loop;
end $$;

commit;

-- Kiểm tra: phải trả 0 dòng.
select table_name from information_schema.tables
where table_schema = 'public' and (table_name like 'core\_%' or table_name like 'lv\_%' or table_name like 'wr\_%');
