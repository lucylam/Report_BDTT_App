# Gemini · BDTT WebApp

- Làm một mình. Chỉ dùng nhiều agent khi người dùng yêu cầu hoặc đồng ý rõ ràng.
- Khi code, mặc định dùng Ponytail Full nếu có. Chọn skill Superpowers theo độ phức tạp. Việc nhỏ làm trực tiếp, không tự lập kế hoạch thành file hay tạo worktree.
- Chỉ đọc phần liên quan, tận dụng nội dung chưa đổi, lọc đầu ra lệnh. Chỉ khảo sát toàn repo khi cần hoặc được yêu cầu. Trả lời ngắn, nêu kiểm tra và giới hạn còn lại.
- Tự xử lý chi tiết thông thường. Hỏi trước khi thêm thư viện, thay đổi schema, dịch vụ trả phí hoặc cấu hình production, và khi chưa rõ quyết định ảnh hưởng nghiệp vụ, dữ liệu, quyền hay phạm vi.
- Giữ nguyên hành vi, route và bảng BDTT khi làm module khác. Kiểm tra đầu vào và quyền phía server. Không in hoặc commit bí mật, file env, bản sao lưu hay bdtt-sheet-api-*.json. Migration/seed production cần anh Vinh đồng ý và backup đã thử khôi phục.
- Chỉ tra mục cần thiết trong Rules.md và project_status.md. Với Cổng Xưởng, tra mục tương ứng trong docs/cong-quan-ly-xuong/CLAUDE.md. Cập nhật trạng thái trước khi push nếu thay đổi đáng kể tính năng, UI, kiến trúc, schema hoặc sửa lỗi lớn.
- Kiểm tra theo phạm vi. Tài liệu xem diff, UI kiểm tra màn hình bị ảnh hưởng, logic chạy typecheck và test liên quan, API kiểm tra cả quyền. Trước merge/release code chạy đủ kiểm tra hồi quy theo Rules.md.
- Không sửa, commit hay push trực tiếp trên main. Dùng nhánh phù hợp hiện có hoặc tách nhánh khi cần. Chỉ stage file liên quan, commit tiếng Việt, merge qua PR đã kiểm tra. Không tự push, tạo PR hay merge ngoài yêu cầu.

## Khi đã được phép dùng nhiều agent
Giao Antigravity nghiên cứu/UI, Claude kiến trúc/nghiệp vụ, Codex debug/test/migration tùy công cụ sẵn có. Chỉ dùng multi-agent-cli khi cần. Giao rõ phạm vi và tiêu chí, tránh sửa trùng file. Agent chính kiểm tra diff và kết quả, chỉ chạy lại phần cần xác minh.
