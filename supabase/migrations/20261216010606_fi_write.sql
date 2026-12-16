begin;

-- Chờ Storage API thu hồi ảnh đã gỡ hoặc upload dang dở. Object luôn có path riêng.
create table public.fi_image_cleanup (
  path text primary key,
  remove_after timestamptz not null default now()
);
alter table public.fi_image_cleanup enable row level security;
revoke all on public.fi_image_cleanup from public, anon, authenticated;
grant select, insert, update, delete on public.fi_image_cleanup to service_role;

create function public.fi_next_code(p_team text, p_month int, p_year int) returns text
language plpgsql set search_path = public as $$
declare
  base text := 'FI/' || lpad(p_month::text,2,'0') || '/' || p_year || '-';
  legacy text := base || p_team;
  canonical text := base || case when p_team = 'Workshop_Staff' then 'XQL' else p_team end;
  first_number int;
  allocated int;
begin
  select greatest(
    coalesce(max((substring(sk_code from '-([0-9]+)$'))::int),0) + 1,
    coalesce((select next_value from fi_sk_code_sequences where prefix = legacy),1)
  ) into first_number from fi_sk
  where left(sk_code,length(canonical)+1) = canonical || '-'
     or left(sk_code,length(legacy)+1) = legacy || '-';
  insert into fi_sk_code_sequences(prefix,next_value) values(canonical,first_number+1)
  on conflict (prefix) do update set next_value = greatest(fi_sk_code_sequences.next_value,first_number)+1
  returning next_value-1 into allocated;
  return canonical || '-' || case when allocated < 10 then '0' else '' end || allocated;
end $$;

-- Server kiểm trường và quyền chuyển trạng thái. Khóa theo tổ rồi theo dòng để ghi
-- sáng kiến, ảnh, lịch sử và thông báo trong cùng giao dịch.
create function public.fi_write_item(
  p_actor text, p_role text, p_unit text, p_action text, p_id text, p_revision int,
  p_changes jsonb, p_reason text, p_comments jsonb
) returns jsonb language plpgsql set search_path = public as $$
declare
  old_row fi_sk;
  row_data fi_sk;
  author_row core_employees;
  unit_id text;
  team text;
  img fi_sk_images;
  img_id uuid;
  img_paths text[] := '{}';
  event jsonb;
  m int;
  y int;
  registry_status text;
begin
  if not exists(select 1 from app_modules where key='fi' and is_active for share) then
    raise exception 'FI_DISABLED' using errcode='42501';
  end if;
  if p_actor is null then
    if p_action not in ('completion_auto_done','completion_auto_planned') then
      raise exception 'FI_ACCESS' using errcode='42501';
    end if;
  elsif p_role not in ('staff','team_account','fi_coordinator','fi_admin')
    or not exists(select 1 from core_employees e join app_module_memberships m on m.profile_id=e.auth_user_id
      where e.active and e.id=p_actor and m.module_key='fi' and m.is_active and m.role=p_role for share of e,m)
    or public.core_unit_of(p_actor) is distinct from p_unit then
      raise exception 'FI_ACCESS' using errcode='42501';
  end if;

  if p_action='create' then
    select e.* into author_row from core_employees e join app_module_memberships m on m.profile_id=e.auth_user_id
    where e.id=p_changes->>'author_employee_id' and e.active and m.module_key='fi' and m.is_active
      and m.role in ('staff','team_account','fi_coordinator','fi_admin');
    unit_id := public.core_unit_of(author_row.id);
    team := case unit_id when 'tbch' then 'TBCH' when 'tbdl' then 'TBĐL'
      when 'tbhtdk' then 'TBHTĐK' when 'tructa' then 'TCĐK' when 'nvx' then 'Workshop_Staff' end;
    if team is null then raise exception 'FI_AUTHOR' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('fi-create:' || p_id,0));
    select * into old_row from fi_sk where id=p_id;
    if found then
      if old_row.created_by = p_actor and old_row.status_history->0->'comments'->>'request_hash' = p_comments->>'request_hash' then
        return jsonb_build_object('id',p_id,'revision',old_row.revision);
      end if;
      raise exception 'FI_CONFLICT' using errcode='40001';
    end if;
  else
    select org_unit_id into unit_id from fi_sk where id=p_id;
    if not found then raise exception 'FI_MISSING' using errcode='P0002'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fi-team:' || unit_id,0));

  if p_action='create' then
    m := (p_comments->>'registration_month')::int;
    y := (p_comments->>'registration_year')::int;
    registry_status := p_changes->>'status';
    perform fi_assert_open_period(unit_id,y,m);
    insert into fi_sk(id,sk_code,title,author_name,author_employee_id,org_unit_id,legacy_team,
      content_description,completion_plan,status,created_by,updated_by,updated_at,submitted_at,completed_at)
    values(p_id,fi_next_code(team,m,y),p_changes->>'title',author_row.full_name,author_row.id,unit_id,team,
      p_changes->>'content_description',p_changes->>'completion_plan',registry_status,p_actor,p_actor,now(),
      case when registry_status='submitted' then now() end,(p_changes->>'completed_at')::timestamptz)
    returning * into row_data;
  else
    select * into old_row from fi_sk where id=p_id for update;
    if not found then raise exception 'FI_MISSING' using errcode='P0002'; end if;
    if old_row.revision is distinct from p_revision then raise exception 'FI_CONFLICT' using errcode='40001'; end if;
    perform fi_assert_open_period(unit_id,old_row.khmt_year,old_row.khmt_month);
    if p_action='assign_khmt' then
      perform fi_assert_open_period(unit_id,(p_changes->>'khmt_year')::int,(p_changes->>'khmt_month')::int);
    end if;
    if p_action='submit' and old_row.status='submitted' then
      return jsonb_build_object('id',p_id,'revision',old_row.revision);
    end if;
    row_data := jsonb_populate_record(old_row,p_changes);
  end if;
  event := jsonb_build_object('from_status',old_row.status,'to_status',row_data.status,
    'changed_by',coalesce(p_actor,'system'),'changed_at',now(),'reason',p_reason,'comments',p_comments);

  if p_action='image_add' then
    delete from fi_image_cleanup where path=p_comments->>'path' and remove_after > now();
    if not found then raise exception 'FI_UPLOAD_EXPIRED' using errcode='40001'; end if;
    insert into core_files(bucket,path,mime,size_bytes,entity,entity_id,created_by)
    values('fi-images',p_comments->>'path',p_comments->>'mime',(p_comments->>'size')::int,'fi_sk',p_id,p_actor)
    returning id into img_id;
    insert into fi_sk_images(id,sk_id,file_id,storage_path,file_name,file_size,content_type,stage,uploaded_by)
    values(p_comments->>'image_id',p_id,img_id,p_comments->>'path',p_comments->>'name',
      (p_comments->>'size')::int,p_comments->>'mime',p_comments->>'stage',p_actor);
  elsif p_action in ('image_delete','delete') then
    for img in select * from fi_sk_images where sk_id=p_id and (p_action='delete' or id=p_comments->>'image_id') loop
      insert into fi_image_cleanup(path) values(img.storage_path) on conflict (path) do update set remove_after=now();
      img_paths := array_append(img_paths,img.storage_path);
      delete from fi_sk_images where id=img.id;
      delete from core_files where id=img.file_id and bucket='fi-images' and path=img.storage_path;
    end loop;
    if p_action='image_delete' and cardinality(img_paths)=0 then raise exception 'FI_MISSING' using errcode='P0002'; end if;
  end if;
  if p_action='delete' then
    delete from fi_sk where id=p_id;
  else
    update fi_sk set title=row_data.title,content_description=row_data.content_description,
      completion_plan=row_data.completion_plan,status=row_data.status,is_public=row_data.status in ('approved','completed'),
      khmt_month=row_data.khmt_month,khmt_year=row_data.khmt_year,consider_for_khmt=row_data.consider_for_khmt,
      is_counted_for_okr=row_data.is_counted_for_okr,decision_note=row_data.decision_note,
      fi_coordinator_comments=row_data.fi_coordinator_comments,submitted_at=row_data.submitted_at,
      reviewed_at=row_data.reviewed_at,approved_at=row_data.approved_at,completed_at=row_data.completed_at,
      execution_status=row_data.execution_status,execution_note=row_data.execution_note,
      execution_updated_by=row_data.execution_updated_by,execution_updated_at=row_data.execution_updated_at,
      status_history=coalesce(old_row.status_history,'[]'::jsonb) || jsonb_build_array(event),
      updated_by=p_actor,revision=coalesce(old_row.revision,0)+1 where id=p_id returning * into row_data;
  end if;
  insert into core_audit_log(entity,entity_id,action,old_value,new_value,reason,created_by)
    values('fi_sk',p_id,p_action,to_jsonb(old_row)-'status_history',
      case when p_action <> 'delete' then jsonb_build_object('changes',to_jsonb(row_data)-'status_history','event',event) end,
      p_reason,p_actor);
  if p_action <> 'delete' and row_data.status <> 'draft' and p_actor is not null
     and (old_row.status is distinct from row_data.status or p_action in ('edit','execution')) then
    insert into app_notifications(recipient_id,module,event_type,title,message,href)
    select distinct mem.profile_id,'fi','fi_' || p_action,'Cập nhật sáng kiến ' || row_data.sk_code,row_data.title,
      '/xuong/fi?id=' || p_id
    from app_module_memberships mem join core_employees e on e.auth_user_id=mem.profile_id
    where mem.module_key='fi' and mem.is_active and e.active and e.id<>p_actor and (
      (mem.role in ('fi_admin','fi_coordinator') and (row_data.status in ('submitted','reviewed') or p_action='edit'))
      or (mem.role='workshop_leader' and row_data.status='approved' and old_row.status is distinct from row_data.status)
      or (e.id in (row_data.author_employee_id,row_data.created_by) and row_data.status <> 'submitted')
    );
  end if;
  return jsonb_build_object('id',p_id,'revision',row_data.revision,'removed_paths',img_paths);
end $$;

revoke all on function public.fi_next_code(text,int,int), public.fi_write_item(text,text,text,text,text,int,jsonb,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.fi_next_code(text,int,int), public.fi_write_item(text,text,text,text,text,int,jsonb,text,jsonb)
  to service_role;
commit;
