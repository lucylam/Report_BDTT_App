begin;

do $$
declare
  v_campaign_id uuid;
begin
  select id into v_campaign_id from public.bdtt_campaigns where code = 'BDTT-2026';
  if v_campaign_id is null then
    raise exception 'BDTT-2026 must exist before applying its plan and schedule seed';
  end if;

  insert into public.bdtt_campaign_plan_points (campaign_id, plan_date, planned_percent)
  values
    (v_campaign_id, date '2026-09-20', 0),
    (v_campaign_id, date '2026-09-21', 5),
    (v_campaign_id, date '2026-09-22', 18.5),
    (v_campaign_id, date '2026-09-23', 32),
    (v_campaign_id, date '2026-09-24', 45.5),
    (v_campaign_id, date '2026-09-25', 59),
    (v_campaign_id, date '2026-09-26', 72.5),
    (v_campaign_id, date '2026-09-27', 86),
    (v_campaign_id, date '2026-09-28', 99.5),
    (v_campaign_id, date '2026-09-29', 100)
  on conflict (campaign_id, plan_date)
  do update set planned_percent = excluded.planned_percent;

  insert into public.bdtt_campaign_schedule_events (
    campaign_id, event_code, title, phase, area, component, note,
    start_at, finish_at, sort_order
  )
  select
    v_campaign_id,
    row_data.event_code,
    row_data.title,
    row_data.phase,
    row_data.area,
    row_data.component,
    row_data.note,
    row_data.start_at::timestamptz,
    row_data.finish_at::timestamptz,
    row_data.sort_order
  from jsonb_to_recordset($seed$
[
  {
    "event_code": "schedule-001",
    "title": "Bắt đầu dừng Nhà máy",
    "phase": "dung",
    "area": "Tổng thể",
    "component": "Nhà máy",
    "note": "Hoàn tất lúc 09:30 ngày 22/09, tổng thời gian 61,5 giờ.",
    "start_at": "2026-09-19T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 0
  },
  {
    "event_code": "schedule-002",
    "title": "Dừng MP Vent Gas, LCO₂, CO₂ Chiller và Air Chiller",
    "phase": "dung",
    "area": "Tổng thể",
    "component": "MP Vent Gas, LCO₂ và Chiller",
    "note": "Hoàn tất lúc 02:00 ngày 20/09.",
    "start_at": "2026-09-19T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 1
  },
  {
    "event_code": "schedule-003",
    "title": "Bắt đầu dừng Xưởng Urê",
    "phase": "dung",
    "area": "Urê",
    "component": "Xưởng Urê",
    "note": "Hoàn tất lúc 05:00 ngày 22/09, tổng thời gian 44 giờ.",
    "start_at": "2026-09-20T09:00:00+07:00",
    "finish_at": null,
    "sort_order": 2
  },
  {
    "event_code": "schedule-004",
    "title": "Giảm tải xuống 50%",
    "phase": "dung",
    "area": "Urê",
    "component": "Tải Nhà máy",
    "note": "",
    "start_at": "2026-09-20T09:00:00+07:00",
    "finish_at": null,
    "sort_order": 3
  },
  {
    "event_code": "schedule-005",
    "title": "Ngừng CO₂, NH₃; rửa và pha loãng vòng cao áp",
    "phase": "dung",
    "area": "Urê",
    "component": "Cụm cao áp",
    "note": "",
    "start_at": "2026-09-20T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 4
  },
  {
    "event_code": "schedule-006",
    "title": "Dừng máy nén CO₂ và làm nguội tua-bin",
    "phase": "dung",
    "area": "Urê",
    "component": "K06101",
    "note": "Hoàn tất lúc 08:00 ngày 21/09.",
    "start_at": "2026-09-20T12:00:00+07:00",
    "finish_at": null,
    "sort_order": 5
  },
  {
    "event_code": "schedule-007",
    "title": "Xả và vệ sinh cụm cao áp",
    "phase": "dung",
    "area": "Urê",
    "component": "Cụm cao áp",
    "note": "Hoàn tất lúc 05:00 ngày 22/09.",
    "start_at": "2026-09-20T12:00:00+07:00",
    "finish_at": null,
    "sort_order": 6
  },
  {
    "event_code": "schedule-008",
    "title": "Xả, rửa và thổi Nitơ",
    "phase": "dung",
    "area": "Urê",
    "component": "Cụm trung áp và thấp áp",
    "note": "Hoàn tất lúc 22:00 ngày 21/09.",
    "start_at": "2026-09-20T22:00:00+07:00",
    "finish_at": null,
    "sort_order": 7
  },
  {
    "event_code": "schedule-009",
    "title": "Dừng, xả và thổi rửa hệ thống PCT",
    "phase": "dung",
    "area": "Urê",
    "component": "PCT",
    "note": "Hoàn tất lúc 04:00 ngày 22/09.",
    "start_at": "2026-09-21T21:00:00+07:00",
    "finish_at": null,
    "sort_order": 8
  },
  {
    "event_code": "schedule-010",
    "title": "Dừng hệ thống hơi",
    "phase": "dung",
    "area": "Urê",
    "component": "Hệ thống hơi",
    "note": "Hoàn tất lúc 04:00.",
    "start_at": "2026-09-22T03:00:00+07:00",
    "finish_at": null,
    "sort_order": 9
  },
  {
    "event_code": "schedule-011",
    "title": "Bắt đầu dừng Xưởng Ammonia",
    "phase": "dung",
    "area": "Ammonia",
    "component": "Xưởng Ammonia",
    "note": "Hoàn tất lúc 09:30 ngày 22/09, tổng thời gian 48,5 giờ.",
    "start_at": "2026-09-20T09:00:00+07:00",
    "finish_at": null,
    "sort_order": 10
  },
  {
    "event_code": "schedule-012",
    "title": "Giảm tải từ 119% xuống 75%",
    "phase": "dung",
    "area": "Ammonia",
    "component": "Tải Nhà máy",
    "note": "",
    "start_at": "2026-09-20T09:00:00+07:00",
    "finish_at": null,
    "sort_order": 11
  },
  {
    "event_code": "schedule-013",
    "title": "Dừng HRU và ARU",
    "phase": "dung",
    "area": "Ammonia",
    "component": "HRU và ARU",
    "note": "",
    "start_at": "2026-09-20T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 12
  },
  {
    "event_code": "schedule-014",
    "title": "Kích hoạt 04IS-7",
    "phase": "dung",
    "area": "Ammonia",
    "component": "04IS-7",
    "note": "",
    "start_at": "2026-09-20T18:00:00+07:00",
    "finish_at": null,
    "sort_order": 13
  },
  {
    "event_code": "schedule-015",
    "title": "Dừng máy nén và bắt đầu làm nguội, thổi Nitơ",
    "phase": "dung",
    "area": "Ammonia",
    "component": "K04441 và K04431",
    "note": "",
    "start_at": "2026-09-20T18:30:00+07:00",
    "finish_at": null,
    "sort_order": 14
  },
  {
    "event_code": "schedule-016",
    "title": "Duy trì tuần hoàn MDEA, giảm áp và thổi Nitơ",
    "phase": "dung",
    "area": "Ammonia",
    "component": "Cụm 300",
    "note": "Hoàn tất lúc 22:30 ngày 21/09.",
    "start_at": "2026-09-20T20:30:00+07:00",
    "finish_at": null,
    "sort_order": 15
  },
  {
    "event_code": "schedule-017",
    "title": "Giảm tải và ngừng khí thiên nhiên vào Primary Reformer",
    "phase": "dung",
    "area": "Ammonia",
    "component": "F04201",
    "note": "",
    "start_at": "2026-09-21T02:30:00+07:00",
    "finish_at": null,
    "sort_order": 16
  },
  {
    "event_code": "schedule-018",
    "title": "Oxy hóa xúc tác R04203",
    "phase": "dung",
    "area": "Ammonia",
    "component": "R04203",
    "note": "Hoàn tất lúc 15:30.",
    "start_at": "2026-09-21T09:30:00+07:00",
    "finish_at": null,
    "sort_order": 17
  },
  {
    "event_code": "schedule-019",
    "title": "Dừng và làm nguội KT04421",
    "phase": "dung",
    "area": "Ammonia",
    "component": "KT04421",
    "note": "Hoàn tất lúc 09:30 ngày 22/09.",
    "start_at": "2026-09-21T15:30:00+07:00",
    "finish_at": null,
    "sort_order": 18
  },
  {
    "event_code": "schedule-020",
    "title": "Bắt đầu dừng Xưởng Phụ trợ",
    "phase": "dung",
    "area": "Phụ trợ",
    "component": "Xưởng Phụ trợ",
    "note": "Hoàn tất lúc 08:00 ngày 22/09, tổng thời gian 11 giờ.",
    "start_at": "2026-09-21T21:00:00+07:00",
    "finish_at": null,
    "sort_order": 19
  },
  {
    "event_code": "schedule-021",
    "title": "Dừng lò hơi phụ trợ",
    "phase": "dung",
    "area": "Phụ trợ",
    "component": "Lò hơi phụ trợ",
    "note": "",
    "start_at": "2026-09-21T21:00:00+07:00",
    "finish_at": null,
    "sort_order": 20
  },
  {
    "event_code": "schedule-022",
    "title": "Xả và thổi khí thiên nhiên",
    "phase": "dung",
    "area": "Phụ trợ",
    "component": "Cụm 29000",
    "note": "Hoàn tất lúc 03:00 ngày 22/09.",
    "start_at": "2026-09-21T23:00:00+07:00",
    "finish_at": null,
    "sort_order": 21
  },
  {
    "event_code": "schedule-023",
    "title": "Dừng hệ thống đuốc",
    "phase": "dung",
    "area": "Phụ trợ",
    "component": "Đuốc - cụm 51000",
    "note": "Hoàn tất lúc 06:00.",
    "start_at": "2026-09-22T03:00:00+07:00",
    "finish_at": null,
    "sort_order": 22
  },
  {
    "event_code": "schedule-024",
    "title": "Xả và thổi rửa cụm 41000",
    "phase": "dung",
    "area": "Phụ trợ",
    "component": "Cụm 41000",
    "note": "Hoàn tất lúc 08:00.",
    "start_at": "2026-09-22T04:00:00+07:00",
    "finish_at": null,
    "sort_order": 23
  },
  {
    "event_code": "schedule-025",
    "title": "Bắt đầu rà soát an toàn trước khởi động",
    "phase": "pssr",
    "area": "Tổng thể",
    "component": "PSSR",
    "note": "Hoàn tất lúc 19:00 ngày 30/09, tổng thời gian 100 giờ.",
    "start_at": "2026-09-26T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 24
  },
  {
    "event_code": "schedule-026",
    "title": "PSSR PA, IA, N₂; trừ các Tie-point MOC thực hiện riêng",
    "phase": "pssr",
    "area": "Phụ trợ",
    "component": "Cụm 31000",
    "note": "",
    "start_at": "2026-09-26T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 25
  },
  {
    "event_code": "schedule-027",
    "title": "PSSR hệ thống nước thô và demi",
    "phase": "pssr",
    "area": "Phụ trợ",
    "component": "Cụm 20000",
    "note": "",
    "start_at": "2026-09-27T10:00:00+07:00",
    "finish_at": null,
    "sort_order": 26
  },
  {
    "event_code": "schedule-028",
    "title": "PSSR tuyến BFW, hơi HS, hơi LS, Deaerator và Boiler F29101",
    "phase": "pssr",
    "area": "Phụ trợ",
    "component": "Cụm 29000",
    "note": "",
    "start_at": "2026-09-28T08:00:00+07:00",
    "finish_at": null,
    "sort_order": 27
  },
  {
    "event_code": "schedule-029",
    "title": "PSSR NG đầu nguồn và hệ thống Flare",
    "phase": "pssr",
    "area": "Phụ trợ",
    "component": "Cụm 41000 và 51000",
    "note": "",
    "start_at": "2026-09-28T10:00:00+07:00",
    "finish_at": null,
    "sort_order": 28
  },
  {
    "event_code": "schedule-030",
    "title": "PSSR Cooling Water và Fresh",
    "phase": "pssr",
    "area": "Phụ trợ",
    "component": "Cụm 21000 và 97000",
    "note": "",
    "start_at": "2026-09-28T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 29
  },
  {
    "event_code": "schedule-031",
    "title": "PSSR hệ thống nước BFW, mạng hơi EHS và HS",
    "phase": "pssr",
    "area": "Ammonia",
    "component": "Cụm 700",
    "note": "",
    "start_at": "2026-09-29T08:00:00+07:00",
    "finish_at": null,
    "sort_order": 30
  },
  {
    "event_code": "schedule-032",
    "title": "PSSR Reforming sơ cấp và thứ cấp",
    "phase": "pssr",
    "area": "Ammonia",
    "component": "Cụm 200",
    "note": "",
    "start_at": "2026-09-29T10:00:00+07:00",
    "finish_at": null,
    "sort_order": 31
  },
  {
    "event_code": "schedule-033",
    "title": "PSSR hệ thống CO₂ Removal",
    "phase": "pssr",
    "area": "Ammonia",
    "component": "Cụm 300",
    "note": "",
    "start_at": "2026-09-29T13:00:00+07:00",
    "finish_at": null,
    "sort_order": 32
  },
  {
    "event_code": "schedule-034",
    "title": "PSSR hệ thống tổng hợp Amoniac",
    "phase": "pssr",
    "area": "Ammonia",
    "component": "Cụm 500",
    "note": "",
    "start_at": "2026-09-29T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 33
  },
  {
    "event_code": "schedule-035",
    "title": "PSSR Nhà máy nén",
    "phase": "pssr",
    "area": "Ammonia",
    "component": "Cụm 400",
    "note": "",
    "start_at": "2026-09-30T08:00:00+07:00",
    "finish_at": null,
    "sort_order": 34
  },
  {
    "event_code": "schedule-036",
    "title": "PSSR cụm XLN, Đuốc và Nước rửa",
    "phase": "pssr",
    "area": "Urê",
    "component": "Cụm XLN - Đuốc - Nước rửa",
    "note": "",
    "start_at": "2026-09-28T08:00:00+07:00",
    "finish_at": null,
    "sort_order": 35
  },
  {
    "event_code": "schedule-037",
    "title": "PSSR các cụm công nghệ Urê",
    "phase": "pssr",
    "area": "Urê",
    "component": "Cao áp, trung áp, thấp áp và chân không",
    "note": "Hoàn tất lúc 15:00.",
    "start_at": "2026-09-29T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 36
  },
  {
    "event_code": "schedule-038",
    "title": "PSSR máy nén CO₂",
    "phase": "pssr",
    "area": "Urê",
    "component": "K06101",
    "note": "Hoàn tất lúc 14:00.",
    "start_at": "2026-09-30T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 37
  },
  {
    "event_code": "schedule-039",
    "title": "PSSR cụm tạo hạt",
    "phase": "pssr",
    "area": "Urê",
    "component": "Cụm tạo hạt",
    "note": "Hoàn tất lúc 19:00.",
    "start_at": "2026-09-30T14:00:00+07:00",
    "finish_at": null,
    "sort_order": 38
  },
  {
    "event_code": "schedule-040",
    "title": "Bắt đầu khởi động Nhà máy",
    "phase": "khoidong",
    "area": "Tổng thể",
    "component": "Nhà máy",
    "note": "Hoàn tất lúc 03:00 ngày 02/10, tổng thời gian 62 giờ.",
    "start_at": "2026-09-29T13:00:00+07:00",
    "finish_at": null,
    "sort_order": 39
  },
  {
    "event_code": "schedule-041",
    "title": "Bắt đầu khởi động Xưởng Phụ trợ",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Xưởng Phụ trợ",
    "note": "Hoàn tất lúc 12:00 ngày 01/10, tổng thời gian 47 giờ.",
    "start_at": "2026-09-29T13:00:00+07:00",
    "finish_at": null,
    "sort_order": 40
  },
  {
    "event_code": "schedule-042",
    "title": "Khởi động bơm nước đầu vào",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "P97001",
    "note": "",
    "start_at": "2026-09-29T13:00:00+07:00",
    "finish_at": null,
    "sort_order": 41
  },
  {
    "event_code": "schedule-043",
    "title": "Khởi động cụm Demi",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Cụm Demi",
    "note": "Phụ thuộc mức T20205; hoàn tất lúc 23:00.",
    "start_at": "2026-09-29T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 42
  },
  {
    "event_code": "schedule-044",
    "title": "Khởi động bơm Fresh thứ nhất",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Bơm nước làm mát Fresh",
    "note": "",
    "start_at": "2026-09-29T22:00:00+07:00",
    "finish_at": null,
    "sort_order": 43
  },
  {
    "event_code": "schedule-045",
    "title": "Cấp khí vào hệ thống",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Khí thiên nhiên",
    "note": "Phụ thuộc nguồn khí PVGas Cà Mau.",
    "start_at": "2026-09-30T00:00:00+07:00",
    "finish_at": null,
    "sort_order": 44
  },
  {
    "event_code": "schedule-046",
    "title": "Khởi động hệ thống đuốc",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Hệ thống đuốc",
    "note": "",
    "start_at": "2026-09-30T01:00:00+07:00",
    "finish_at": null,
    "sort_order": 45
  },
  {
    "event_code": "schedule-047",
    "title": "Khởi động lò hơi phụ trợ và gia nhiệt mạng HS",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Lò hơi phụ trợ",
    "note": "Hoàn tất lúc 12:00.",
    "start_at": "2026-09-30T02:00:00+07:00",
    "finish_at": null,
    "sort_order": 46
  },
  {
    "event_code": "schedule-048",
    "title": "Khởi động bơm River thứ nhất",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Bơm nước làm mát River",
    "note": "",
    "start_at": "2026-09-30T23:00:00+07:00",
    "finish_at": null,
    "sort_order": 47
  },
  {
    "event_code": "schedule-049",
    "title": "Khởi động bơm River và Fresh thứ hai",
    "phase": "khoidong",
    "area": "Phụ trợ",
    "component": "Bơm làm mát thứ hai",
    "note": "Hoàn tất lúc 12:00.",
    "start_at": "2026-10-01T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 48
  },
  {
    "event_code": "schedule-050",
    "title": "Bắt đầu khởi động Xưởng Ammonia",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Xưởng Ammonia",
    "note": "Hoàn tất lúc 03:00 ngày 02/10, tổng thời gian 49 giờ.",
    "start_at": "2026-09-30T02:00:00+07:00",
    "finish_at": null,
    "sort_order": 49
  },
  {
    "event_code": "schedule-051",
    "title": "Đánh lửa và gia nhiệt Primary Reformer",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Primary Reformer",
    "note": "Gia nhiệt đến 17:00.",
    "start_at": "2026-09-30T02:00:00+07:00",
    "finish_at": null,
    "sort_order": 50
  },
  {
    "event_code": "schedule-052",
    "title": "Gia nhiệt và đưa HTS mới vào vận hành",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "HTS mới",
    "note": "Hoàn tất lúc 20:00.",
    "start_at": "2026-09-30T16:00:00+07:00",
    "finish_at": null,
    "sort_order": 51
  },
  {
    "event_code": "schedule-053",
    "title": "Đưa hơi và khí thiên nhiên vào Primary Reformer",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Primary Reformer",
    "note": "",
    "start_at": "2026-09-30T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 52
  },
  {
    "event_code": "schedule-054",
    "title": "Khởi động K04421",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "K04421",
    "note": "Hoàn tất lúc 03:00.",
    "start_at": "2026-10-01T01:00:00+07:00",
    "finish_at": null,
    "sort_order": 53
  },
  {
    "event_code": "schedule-055",
    "title": "Đánh lửa Secondary Reformer và tăng tải lên 50%",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Secondary Reformer",
    "note": "Đạt khoảng 900°C lúc 10:00.",
    "start_at": "2026-10-01T03:00:00+07:00",
    "finish_at": null,
    "sort_order": 54
  },
  {
    "event_code": "schedule-056",
    "title": "Khởi động máy nén Ammonia K04441",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "K04441",
    "note": "Hoàn tất lúc 13:00.",
    "start_at": "2026-10-01T11:00:00+07:00",
    "finish_at": null,
    "sort_order": 55
  },
  {
    "event_code": "schedule-057",
    "title": "Khởi động máy nén khí tổng hợp K04431",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "K04431",
    "note": "Hoàn tất lúc 15:00.",
    "start_at": "2026-10-01T13:00:00+07:00",
    "finish_at": null,
    "sort_order": 56
  },
  {
    "event_code": "schedule-058",
    "title": "Gia nhiệt vòng tổng hợp và tạo sản phẩm NH₃",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Sản phẩm NH₃",
    "note": "Dự kiến có sản phẩm lúc 00:00 ngày 02/10.",
    "start_at": "2026-10-01T15:00:00+07:00",
    "finish_at": null,
    "sort_order": 57
  },
  {
    "event_code": "schedule-059",
    "title": "Khởi động ARU, sau đó khởi động HRU",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "ARU và HRU",
    "note": "Hoàn tất HRU lúc 03:00 ngày 02/10.",
    "start_at": "2026-10-01T19:00:00+07:00",
    "finish_at": null,
    "sort_order": 58
  },
  {
    "event_code": "schedule-060",
    "title": "Tăng tải lên 100%",
    "phase": "khoidong",
    "area": "Ammonia",
    "component": "Tải Nhà máy",
    "note": "Hoàn tất lúc 02:00.",
    "start_at": "2026-10-02T00:00:00+07:00",
    "finish_at": null,
    "sort_order": 59
  },
  {
    "event_code": "schedule-061",
    "title": "Bắt đầu khởi động Xưởng Urê",
    "phase": "khoidong",
    "area": "Urê",
    "component": "Xưởng Urê",
    "note": "Hoàn tất lúc 19:00 ngày 01/10, tổng thời gian 47 giờ.",
    "start_at": "2026-09-29T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 60
  },
  {
    "event_code": "schedule-062",
    "title": "Nạp nước Demi và thử kín vòng cao áp",
    "phase": "khoidong",
    "area": "Urê",
    "component": "Vòng cao áp",
    "note": "Hoàn tất lúc 00:00 ngày 01/10.",
    "start_at": "2026-09-29T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 61
  },
  {
    "event_code": "schedule-063",
    "title": "Thử kín, xả nước và thổi Nitơ",
    "phase": "khoidong",
    "area": "Urê",
    "component": "Cụm trung áp",
    "note": "Hoàn tất lúc 06:00 ngày 01/10.",
    "start_at": "2026-09-30T07:00:00+07:00",
    "finish_at": null,
    "sort_order": 62
  },
  {
    "event_code": "schedule-064",
    "title": "Thử kín, thổi Nitơ và chuẩn bị dung dịch Ammonia",
    "phase": "khoidong",
    "area": "Urê",
    "component": "Cụm thấp áp",
    "note": "Hoàn tất lúc 06:00 ngày 01/10.",
    "start_at": "2026-09-30T17:00:00+07:00",
    "finish_at": null,
    "sort_order": 63
  },
  {
    "event_code": "schedule-065",
    "title": "Khởi động hệ thống đuốc và PCT",
    "phase": "khoidong",
    "area": "Urê",
    "component": "PCT và đuốc",
    "note": "Hoàn tất lúc 08:00 ngày 01/10.",
    "start_at": "2026-09-30T20:00:00+07:00",
    "finish_at": null,
    "sort_order": 64
  },
  {
    "event_code": "schedule-066",
    "title": "Khởi động máy nén CO₂ K06101 và bơm P06102",
    "phase": "khoidong",
    "area": "Urê",
    "component": "K06101 và P06102",
    "note": "Hoàn tất lúc 14:00.",
    "start_at": "2026-10-01T12:00:00+07:00",
    "finish_at": null,
    "sort_order": 65
  },
  {
    "event_code": "schedule-067",
    "title": "Nạp NH₃, CO₂; tạo tràn và ổn định",
    "phase": "khoidong",
    "area": "Urê",
    "component": "R06101",
    "note": "Hoàn tất lúc 18:00.",
    "start_at": "2026-10-01T14:00:00+07:00",
    "finish_at": null,
    "sort_order": 66
  },
  {
    "event_code": "schedule-068",
    "title": "Khởi động cụm tạo hạt",
    "phase": "khoidong",
    "area": "Urê",
    "component": "Cụm tạo hạt",
    "note": "Hoàn tất lúc 19:00.",
    "start_at": "2026-10-01T18:00:00+07:00",
    "finish_at": null,
    "sort_order": 67
  }
]
$seed$::jsonb) as row_data(
    event_code text,
    title text,
    phase text,
    area text,
    component text,
    note text,
    start_at text,
    finish_at text,
    sort_order integer
  )
  on conflict (campaign_id, event_code)
  do update set
    title = excluded.title,
    phase = excluded.phase,
    area = excluded.area,
    component = excluded.component,
    note = excluded.note,
    start_at = excluded.start_at,
    finish_at = excluded.finish_at,
    sort_order = excluded.sort_order;
end
$$;

commit;
