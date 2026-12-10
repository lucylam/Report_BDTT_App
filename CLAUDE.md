# CLAUDE.md · WebApp_BDTT

Repo chạy thật: module **BDTT**, **AM** và **Cổng quản lý Xưởng Điều khiển** (đang xây).

## Cổng quản lý Xưởng
Trước khi làm bất cứ việc gì cho Cổng Xưởng, đọc `docs/cong-quan-ly-xuong/CLAUDE.md`, rồi `docs/cong-quan-ly-xuong/docs/12-khao-sat-webapp-bdtt.md` (hiện trạng repo, quyết định đã chốt).

## Quy tắc chung của repo
| Chủ đề | Quy tắc |
|---|---|
| BDTT | Không đổi hành vi, route, bảng của BDTT. Không refactor code BDTT khi làm việc khác |
| Bí mật | Không commit, không in: `.env.local`, `bdtt-sheet-api-*.json`, service role key, token |
| Git | Nhánh `xuong/<giai-đoạn>-<việc>`, không đẩy thẳng `main`. Commit tiếng Việt |
| Dòng cuối file | File trên Windows là CRLF, repo lưu LF. Chỉ `git add` đúng file mình sửa |
| Production | Không chạy migration/seed lên production khi chưa có backup đã thử khôi phục và anh Vinh chưa đồng ý |

## Lệnh
| Việc | Lệnh |
|---|---|
| Chạy dev | `npm run dev` |
| Kiểm kiểu | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit test | `npm test` |
