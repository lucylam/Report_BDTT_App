-- FI: cho đính kèm tài liệu (PDF, Word, Excel, PowerPoint) cùng chỗ với ảnh.
-- Chỉ mở rộng: thêm giai đoạn 'document' cho fi_sk_images và thêm định dạng cho bucket fi-images.
-- Không đổi tên, không xoá dữ liệu. Giới hạn 10 MB/tệp giữ nguyên (file_size_limit).
begin;

alter table public.fi_sk_images drop constraint if exists fi_sk_images_stage_check;
alter table public.fi_sk_images add constraint fi_sk_images_stage_check
  check (stage in ('registration','completion','document'));

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg','image/png','image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
]
where id = 'fi-images';

commit;
