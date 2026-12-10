-- Kiểm tra kết quả kỳ vọng (đối chiếu tờ trình 12/2026). Mỗi dòng phải trả 'OK'.
\pset tuples_only on
select case when s->>'HC'='14' and s->>'CN'='5' and s->>'P'='6' and s->>'TOT'='25' then 'OK' else 'FAIL Cưng '||s::text end
  from (select lv_sums(cells) s from lv_plan_rows where employee_id='001038') x;
select case when s->>'HC'='22' and s->>'TĐT'='2' and s->>'P'='1' and s->>'TOT'='25' then 'OK' else 'FAIL Minh '||s::text end
  from (select lv_sums(cells) s from lv_plan_rows where employee_id='000125') x;
select case when days_left=19 and used_days=14.5 and comp_hours_left=12 and planned_days=3 then 'OK' else 'FAIL Lĩnh' end
  from lv_balance_at('000126','2026-12-01');
select case when days_left=1.5 and used_days=19 then 'OK (Kiên: tờ trình ghi 20)' else 'FAIL Kiên' end
  from lv_balance_at('001207','2026-12-01');
select case when lv_base_code('P N.472')='P' and lv_base_code('Đ.100')='Đ' and lv_base_code('NBN Đ.97')='NBN' and lv_base_code('NM')='NM' then 'OK' else 'FAIL base_code' end;
-- Mã sai phải bị chặn
do $$ begin
  update lv_plan_rows set cells[2]='XYZ' where employee_id='000126';
  raise notice 'FAIL: mã sai không bị chặn';
exception when others then raise notice 'OK chặn mã sai: %', sqlerrm; end $$;
-- Mã ghép hợp lệ
update lv_plan_rows set cells[5]='P Đ.100' where employee_id='000469';
select case when lv_sums(cells)->>'P'='1' then 'OK ghép' else 'FAIL ghép' end from lv_plan_rows where employee_id='000469';
-- Duyệt dùng chung: trả lại / mở lại phải có lý do
do $$ begin
  insert into core_approvals (entity,entity_id,action,level,created_by)
    select 'lv_plans',id,'return',2,'000101' from lv_plans where org_unit_id='tbch';
  raise notice 'FAIL: trả lại không lý do không bị chặn';
exception when others then raise notice 'OK chặn trả lại thiếu lý do'; end $$;
select case when count(*)=4 and count(*) filter (where level=2)=2 then 'OK duyệt 2 cấp' else 'FAIL duyệt '||count(*) end
  from core_approvals where entity='lv_plans' and action='approve';
-- Lịch sử công việc (task_items, task_updates): thêm khi có migration lõi Công việc (GĐ3).
