-- Tăng tốc kiểm tra "người này đã báo cáo trong ngày chưa" khi tạo nhắc việc BDTT
-- (lib/api/bdttReminderNotifications.ts: lọc progress theo campaign_id, user_id, khoảng submitted_at).
-- Chỉ thêm index, không đổi bảng/cột/dữ liệu. Chạy lại nhiều lần vẫn an toàn.
-- CHƯA CHẠY trên production: chạy theo quy trình backup + chạy thử trên project thử trước.
create index if not exists progress_campaign_user_submitted_idx
  on public.progress (campaign_id, user_id, submitted_at);
