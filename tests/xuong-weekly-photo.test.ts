import { describe, expect, it } from "vitest";
import { isProjectJpeg, isProjectPhotoUrl, MAX_PROJECT_PHOTO_LENGTH, PROJECT_JPEG_PREFIX } from "@/lib/xuong/weekly/photo";

// Ảnh JPEG 1 × 1 từ canvas của Chrome.
const pixel = "/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCIgDU0/9k=";
const jpeg = PROJECT_JPEG_PREFIX + pixel;

describe("Ảnh minh họa báo cáo tuần", () => {
  it("giữ đường dẫn HTTPS hợp lệ và từ chối giao thức khác, mật khẩu, URL vượt giới hạn", () => {
    expect(isProjectPhotoUrl("https://example.org/ảnh.jpg?size=100")).toBe(true);
    for (const url of ["http://example.org", "https://", "https://a:b@example.org", jpeg, "https://example.org/" + "a".repeat(2000)]) {
      expect(isProjectPhotoUrl(url)).toBe(false);
    }
  });

  it("chấp nhận ảnh canvas và từ chối dữ liệu hỏng hoặc quá lớn", () => {
    expect(isProjectJpeg(jpeg)).toBe(true);
    for (const src of [
      "data:image/svg+xml;base64," + pixel,
      PROJECT_JPEG_PREFIX + "SGVsbG8=",
      PROJECT_JPEG_PREFIX + "!!!!",
      jpeg.slice(0, -4),
      jpeg + "a".repeat(MAX_PROJECT_PHOTO_LENGTH)
    ]) {
      expect(isProjectJpeg(src)).toBe(false);
    }
  });

  it("không nhận ảnh có kích thước khai báo ngoài giới hạn dù dung lượng nhỏ", () => {
    const bytes = Buffer.from(pixel, "base64");
    const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    expect(frame).toBeGreaterThan(0);
    bytes.writeUInt16BE(8000, frame + 5);
    expect(isProjectJpeg(PROJECT_JPEG_PREFIX + bytes.toString("base64"))).toBe(false);
  });
});
