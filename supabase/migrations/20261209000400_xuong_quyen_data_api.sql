-- Cổng Xưởng · Giai đoạn 0 · Cấp quyền cho service_role đọc/ghi bảng core_* qua Data API.
-- Từ 30/05/2026 (project mới) và 30/10/2026 (mọi project), Supabase không tự cấp quyền cho bảng mới
-- trong schema public (changelog 45329). App đọc/ghi qua server bằng service_role nên chỉ cấp cho service_role;
-- anon/authenticated KHÔNG được cấp (client không đọc/ghi thẳng DB). RLS vẫn bật trên mọi bảng.
-- Chạy lại được.

do $$
declare r record;
begin
  for r in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'core\_%' and c.relkind in ('r', 'S')
  loop
    if r.relkind = 'r' then
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
      execute format('revoke all on public.%I from anon', r.relname);
    else
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    end if;
  end loop;
end $$;
