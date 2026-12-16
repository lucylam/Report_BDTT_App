import { compressPhotoToDataUrl } from "@/lib/photo";
import { fiRequest } from "./model";

/** Ảnh FI lưu tối đa cạnh dài 1600 px, JPEG chất lượng 0,8 (thường 200–400 KB một ảnh). */
export const FI_IMAGE_MAX_SOURCE = 25 * 1024 * 1024;
const KEEP_ORIGINAL_BELOW = 2 * 1024 * 1024;
export const FI_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

export async function prepareFiImage(file: File): Promise<File> {
  if (file.size > FI_IMAGE_MAX_SOURCE) throw new Error(`Ảnh ${file.name} lớn hơn 25 MB.`);
  try {
    const dataUrl = await compressPhotoToDataUrl(file);
    const blob = await (await fetch(dataUrl)).blob();
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (error) {
    // Trình duyệt không đọc được ảnh: ảnh nhỏ thì gửi nguyên, server vẫn kiểm định dạng.
    if (file.size <= KEEP_ORIGINAL_BELOW) return file;
    throw error instanceof Error ? error : new Error("Chưa tối ưu được ảnh.");
  }
}

/** Tải lần lượt từng ảnh, mỗi lần dùng revision mới server trả về. */
export async function uploadFiImages(
  id: string,
  files: readonly File[],
  stage: "registration" | "completion",
  revision: number
): Promise<number> {
  let current = revision;
  for (const file of files) {
    const form = new FormData();
    form.set("file", await prepareFiImage(file));
    form.set("stage", stage);
    form.set("revision", String(current));
    const result = await fiRequest<{ revision: number }>(`/items/${encodeURIComponent(id)}/images`, {
      method: "POST",
      body: form
    });
    current = result.revision;
  }
  return current;
}
