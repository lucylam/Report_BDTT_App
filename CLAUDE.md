# CLAUDE.md · WebApp_BDTT

Repo chạy thật: module **BDTT**, **AM** và **Cổng quản lý Xưởng Điều khiển** (đang xây).

## Nhập môn & Cập nhật tình trạng dự án (`project_status.md`)
- Trước khi bắt đầu bất kỳ công việc nào, đọc `project_status.md` ở thư mục gốc để nắm mục tiêu, công nghệ, cấu trúc mã nguồn, lược đồ dữ liệu và hiện trạng mới nhất.
- Trước khi làm việc cho Cổng Xưởng, đọc thêm `docs/cong-quan-ly-xuong/CLAUDE.md`, rồi `docs/cong-quan-ly-xuong/docs/12-khao-sat-webapp-bdtt.md`.
- Sau mỗi đợt thay đổi (tính năng mới, sửa lỗi lớn, migration, đổi cấu trúc/UI), **bắt buộc cập nhật `project_status.md`** trong cùng nhánh/PR trước khi push.

## Quy tắc chung của repo
| Chủ đề | Quy tắc |
|---|---|
| BDTT | Không đổi hành vi, route, bảng của BDTT. Không refactor code BDTT khi làm việc khác |
| Bí mật | Không commit, không in: `.env.local`, `bdtt-sheet-api-*.json`, service role key, token |
| Git | Nhánh `xuong/<giai-đoạn>-<việc>`, không đẩy thẳng `main`. Commit tiếng Việt |
| Dòng cuối file | File trên Windows là CRLF, repo lưu LF. Chỉ `git add` đúng file mình sửa |
| Production | Không chạy migration/seed lên production khi chưa có backup đã thử khôi phục và anh Vinh chưa đồng ý |
| Tài liệu sống | Luôn đọc trước và cập nhật `project_status.md` sau mỗi đợt làm việc trước khi tạo PR |

## Lệnh
| Việc | Lệnh |
|---|---|
| Chạy dev | `npm run dev` |
| Kiểm kiểu | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit test | `npm test` |
