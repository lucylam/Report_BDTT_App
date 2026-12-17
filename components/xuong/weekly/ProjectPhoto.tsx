"use client";

import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { MAX_SOURCE_PHOTO_BYTES } from "@/lib/photo";
import { isProjectJpeg, isProjectPhotoUrl, MAX_PROJECT_PHOTO_EDGE, MAX_PROJECT_PHOTO_LENGTH, PROJECT_JPEG_PREFIX } from "@/lib/xuong/weekly/photo";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const preparePhoto = async (file: File): Promise<string> => {
  if (!IMAGE_TYPES.includes(file.type) || !file.size) throw new Error("Chọn ảnh JPG, PNG hoặc WebP.");
  if (file.size > MAX_SOURCE_PHOTO_BYTES) throw new Error("Ảnh vượt quá 25 MB. Hãy chọn ảnh nhỏ hơn.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error("Không đọc được ảnh. Hãy chọn tệp khác."); });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    // Giữ chi tiết ảnh sơ đồ. Nếu ảnh quá lớn, giảm kích thước trước khi giảm chất lượng quá sâu.
    for (let edge = Math.min(MAX_PROJECT_PHOTO_EDGE, longest); edge > 0; edge = Math.floor(edge * 0.75)) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * edge / longest));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * edge / longest));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.9, 0.79, 0.7]) {
        const encoded = canvas.toDataURL("image/jpeg", quality);
        if (encoded.length <= MAX_PROJECT_PHOTO_LENGTH && isProjectJpeg(encoded)) return encoded;
      }
      if (edge <= 320) break;
    }
    throw new Error("Không thể thu nhỏ ảnh. Hãy chọn ảnh khác.");
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const ProjectPhoto = ({ src, title, className }: {
  readonly src: string;
  readonly title: string;
  readonly className?: string;
}): React.ReactElement => {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState("");
  if (failed === src || !(isProjectPhotoUrl(src) || isProjectJpeg(src))) {
    return <span className="text-xs text-[var(--text-muted)]">Không mở được ảnh. Kiểm tra đường dẫn hoặc chọn ảnh từ máy.</span>;
  }
  return (
    <>
      <button
        aria-label={`Phóng to ảnh: ${title}`}
        className={`focus-ring group relative block cursor-zoom-in overflow-hidden rounded-xl ${className ?? ""}`}
        onClick={() => setOpen(true)}
        type="button"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Ảnh cục bộ hoặc liên kết do người dùng nhập. */}
        <img alt={`Ảnh: ${title}`} className="h-full w-full object-contain!" loading="lazy" onError={() => setFailed(src)} referrerPolicy="no-referrer" src={src} />
        <span className="absolute right-1 bottom-1 rounded-md bg-black/65 px-2 py-1 text-xs text-white print:hidden">Phóng to</span>
      </button>
      {open ? (
        <Dialog className="sm:max-w-5xl!" onClose={() => setOpen(false)} title={title || "Ảnh dự án"}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Phóng to theo tỉ lệ gốc. */}
          <img alt={title} className="my-3 max-h-[76dvh] w-full object-contain" referrerPolicy="no-referrer" src={src} />
          <div className="flex justify-end"><Button onClick={() => setOpen(false)} variant="secondary">Đóng ảnh</Button></div>
        </Dialog>
      ) : null}
    </>
  );
};

export const ProjectPhotoField = ({ value, onChange, uploading, onUploading }: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly uploading: boolean;
  readonly onUploading: (value: boolean) => void;
}): React.ReactElement => {
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(value);
  const embedded = value.startsWith(PROJECT_JPEG_PREFIX);
  const setPhoto = (src: string): void => {
    onChange(src);
    setPreview(src);
    setError("");
  };
  const selectFile = async (file: File): Promise<void> => {
    onUploading(true);
    setError("");
    try {
      setPhoto(await preparePhoto(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa xử lý được ảnh.");
    } finally {
      onUploading(false);
    }
  };
  return (
    <fieldset className="min-w-0 space-y-2 rounded-xl border border-[var(--line)] p-3 text-xs" disabled={uploading}>
      <legend className="px-1 font-semibold">Ảnh minh họa dự án</legend>
      <label className="focus-within:ring-2 relative block cursor-pointer rounded-lg bg-[var(--v10-emerald-soft)] p-2.5 text-center font-semibold text-[var(--v10-emerald-strong)]">
        {uploading ? "Đang xử lý ảnh…" : value ? "Đổi ảnh từ thiết bị" : "Chọn ảnh từ thiết bị"}
        <input
          accept={IMAGE_TYPES.join(",")}
          aria-label="Chọn ảnh dự án"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void selectFile(file);
          }}
          type="file"
        />
      </label>
      <p className="text-[var(--text-muted)]">JPG, PNG hoặc WebP, tối đa 25 MB. Nên chọn ảnh từ thiết bị để xuất PNG kèm ảnh.</p>
      {!embedded ? (
        <label className="block font-medium">
          Link ảnh (https://...)
          <input
            className="v10-input mt-1 w-full px-3 py-2 text-sm"
            maxLength={2000}
            onBlur={() => setPreview(value)}
            onChange={(e) => {
              setPreview("");
              setError("");
              onChange(e.target.value.trim());
            }}
            placeholder="https://…"
            type="url"
            value={value}
          />
        </label>
      ) : null}
      {value && !embedded && !isProjectPhotoUrl(value) ? <p role="alert">Đường dẫn ảnh phải bắt đầu bằng https:// và không chứa mật khẩu.</p> : null}
      {preview && (embedded || isProjectPhotoUrl(preview)) ? (
        // eslint-disable-next-line @next/next/no-img-element -- Xem trước ảnh nguồn trước khi lưu.
        <img alt="Xem trước ảnh dự án" className="max-h-44 w-full rounded-lg object-contain" onError={() => setError("Không mở được ảnh. Kiểm tra liên kết hoặc chọn ảnh từ thiết bị.")} referrerPolicy="no-referrer" src={preview} />
      ) : null}
      {error ? <p className="text-[var(--danger)]" role="alert">{error}</p> : null}
      {value ? (
        <div className="flex items-center justify-between gap-2">
          <span role="status">{embedded && !uploading && !error ? "Ảnh đã sẵn sàng" : ""}</span>
          <Button onClick={() => setPhoto("")} size="sm" variant="secondary">Gỡ ảnh</Button>
        </div>
      ) : null}
    </fieldset>
  );
};
