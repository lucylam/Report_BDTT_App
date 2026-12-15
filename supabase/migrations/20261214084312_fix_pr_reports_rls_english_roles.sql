-- Bản đã chạy trên production BDTT_WebApp ngày 14/12/2026 (version 20261214084312),
-- trước đây không có file trong repo. Đưa vào repo để repo khớp production; giữ nguyên SQL.
-- Policy đọc pr_reports theo mã vai trò tiếng Anh (core_role_assignments).
-- File 20261214000200 trong repo đã có policy này; chạy lại không đổi gì.
drop policy if exists read_xuong on public.pr_reports;
create policy read_xuong on public.pr_reports for select to authenticated
  using (
    public.core_has_role(public.core_me(), 'manager', null)
    or public.core_has_role(public.core_me(), 'deputy_manager', null)
    or public.core_has_role(public.core_me(), 'coordinator', null)
    or public.core_has_role(public.core_me(), 'unit_head', null)
  );
