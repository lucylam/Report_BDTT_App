-- CHỈ ĐỂ CHẠY THỬ migration trên Postgres thường (không phải Supabase).
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
