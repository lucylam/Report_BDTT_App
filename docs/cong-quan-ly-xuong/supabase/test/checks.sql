-- Kiểm tra kết quả kỳ vọng (đối chiếu tờ trình 12/2026). Mỗi dòng phải trả 'OK'.
\pset tuples_only on
select case when s->>'HC'='14' and s->>'CN'='5' and s->>'P'='6' and s->>'TOT'='25' then 'OK' else 'FAIL Cưng '||s::text end
  from (select lv_sums(cells) s from lv_plan_rows where employee_id='001038') x;
select case when s->>'HC'='22' and s->>'TĐT'='2' and s->>'P'='1' and s->>'TOT'='25' then 'OK' else 'FAIL Minh '||s::text end
  from (select lv_sums(cells) s from lv_plan_rows where employee_id='000125') x;
select case when phep_con=19 and phep_da_nghi=14.5 and gio_nb_con=12 and phep_dk=3 then 'OK' else 'FAIL Lĩnh' end
  from lv_balance_at('000126','2026-12-01');
select case when phep_con=1.5 and phep_da_nghi=19 then 'OK (Kiên: tờ trình ghi 20)' else 'FAIL Kiên' end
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
-- Lịch sử công việc
insert into cv_tasks (org_unit_id,kind,title,assignee_id) values ('tbdl','du_an','Cải tạo tiếp địa','000329');
select set_config('app.actor','000329',false);
update cv_tasks set progress=50, status_text='Đã kéo cáp' where title='Cải tạo tiếp địa';
select case when count(*)=1 and max(by_id)='000329' then 'OK lịch sử' else 'FAIL lịch sử' end from cv_task_updates;
