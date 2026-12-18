# BDTT WebApp · Quy tắc theo phạm vi công việc

## Cách làm
- Làm một mình trừ khi người dùng yêu cầu hoặc đồng ý dùng nhiều agent. Mặc định Ponytail Full khi code nếu có. Chọn skill Superpowers phù hợp, bỏ kế hoạch hình thức cho việc nhỏ.
- Chỉ đọc phần cần thiết, lọc đầu ra, dùng lại thông tin chưa đổi. Không quét repo, tạo worktree hoặc thêm tính năng ngoài nhu cầu. Báo kết quả và giới hạn ngắn gọn.
- Theo quy ước sẵn có cho chi tiết nhỏ. Hỏi khi chưa rõ nghiệp vụ, dữ liệu thật, quyền hoặc phạm vi quan trọng. Xin phép trước khi thêm thư viện, đổi schema, dịch vụ trả phí hoặc cấu hình production.
- Tra project_status.md theo chủ đề. Cập nhật mục bị ảnh hưởng trước khi push tính năng, sửa lỗi lớn, migration hoặc thay đổi đáng kể về UI, kiến trúc. Cổng Xưởng dùng các mục liên quan trong docs/cong-quan-ly-xuong/CLAUDE.md.

## Mã nguồn
- Giữ hành vi, route và bảng BDTT khi làm module khác. Sửa nguyên nhân gốc, tái hiện lỗi khi có thể. Ưu tiên thay đổi nhỏ, dễ bảo trì, dùng lại code hiện có.
- TypeScript strict, dùng unknown và thu hẹp kiểu thay cho any. Khai báo kiểu trả về và kiểu dữ liệu quan trọng. Theo cách đặt tên hiện có. Giải thích lý do của logic khó.
- Không nuốt lỗi. Kiểm tra data và error của Supabase, xử lý lỗi ở nơi có thể phản hồi an toàn. Hủy subscription khi unmount.
- Danh sách dài trên 50 mục cần phân trang, tránh tải cả bảng. Tổng hợp biểu đồ ở server, tối ưu render khi cần.

## Dữ liệu và bảo mật
- Xác thực đầu vào và kiểm quyền phía server. Bật RLS trên mọi bảng. Service role chỉ ở server. Dùng Supabase client hoặc truy vấn tham số hóa, không thực thi SQL tùy ý.
- Đọc quyền từ DB, cấu hình từ môi trường. Không hardcode URL, khóa hay email phân quyền. Không in hay commit .env*, bdtt-sheet-api-*.json, khóa, token, dữ liệu cá nhân hoặc dữ liệu vận hành nhạy cảm.
- Thay đổi schema có migration SQL mới trong supabase/migrations, không sửa tay trên dashboard. Migration/seed production cần anh Vinh đồng ý và backup đã thử khôi phục.

## Giao diện Worker và ảnh tiến độ
- Ưu tiên mobile 390–393 px, vùng chạm tối thiểu 44×44 px, chữ từ 12 px, không phụ thuộc hover. Camera dùng accept="image/*" capture="environment".
- Kiểm tra loại ảnh và giới hạn 5 MB ở client và Storage policy. Nén tối đa 1280 px và 1 MB trước khi upload.

## Xác minh theo thay đổi
- Tài liệu xem diff. UI kiểm tra trang và kích thước bị ảnh hưởng. Logic chạy npm run typecheck và test liên quan. API kiểm tra dữ liệu sai, hết phiên, quyền truy cập chéo và quyền admin.
- Chọn ca theo chức năng vừa sửa. Ví dụ dữ liệu trống, Excel sai mẫu, khóa lúc 12 giờ (11:59 và 12:01), mất mạng khi gửi, ảnh quá dung lượng.
- Trước merge hoặc release code chạy npm run typecheck, npm run lint, npm test, npm run build và kiểm tra hồi quy các luồng bị ảnh hưởng. Nêu rõ lỗi hoặc phần chưa kiểm tra.

## Git
- Không sửa, commit hoặc push trực tiếp trên main. Dùng nhánh công việc phù hợp hiện có. Khi cần nhánh mới, tạo từ origin/main đã cập nhật, dùng xuong/<giai-doan>-<viec> hoặc feature/<viec>.
- Giữ CRLF trên Windows và LF trong Git. Chỉ stage file liên quan, mỗi commit một việc, mô tả tiếng Việt theo dạng type(scope). Chỉ merge qua PR đã rà soát và đạt kiểm tra. Chỉ push, tạo PR hoặc merge khi được yêu cầu.
