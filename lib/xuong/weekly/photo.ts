/** Ảnh nằm trong JSON của công việc và bản chốt. Giới hạn cả phần base64. */
export const MAX_PROJECT_PHOTO_LENGTH = 130_000;
export const MAX_PROJECT_PHOTO_EDGE = 1440;
export const PROJECT_JPEG_PREFIX = "data:image/jpeg;base64,";

export const isProjectPhotoUrl = (value: string): boolean => {
  if (value.length > 2000 || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};

/** Chỉ nhận dạng JPEG do canvas tạo. Kiểm tra khung ảnh trước khi ghi vào sổ. */
export const isProjectJpeg = (value: string): boolean => {
  if (value.length > MAX_PROJECT_PHOTO_LENGTH || !value.startsWith(PROJECT_JPEG_PREFIX)) return false;
  const encoded = value.slice(PROJECT_JPEG_PREFIX.length);
  if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const image = atob(encoded);
  const word = (at: number): number => (image.charCodeAt(at) << 8) | image.charCodeAt(at + 1);
  if (word(0) !== 0xffd8 || word(image.length - 2) !== 0xffd9) return false;
  let hasFrame = false;
  for (let i = 2; i + 4 < image.length; ) {
    const marker = word(i);
    const size = word(i + 2);
    if (marker < 0xff00 || size < 2 || i + size + 2 > image.length - 2) return false;
    if (marker === 0xffc0 || marker === 0xffc2) {
      const height = word(i + 5);
      const width = word(i + 7);
      if (size < 11 || width < 1 || height < 1 || Math.max(width, height) > MAX_PROJECT_PHOTO_EDGE) return false;
      hasFrame = true;
    }
    if (marker === 0xffda) return hasFrame && i + size + 2 < image.length - 2;
    i += size + 2;
  }
  return false;
};
