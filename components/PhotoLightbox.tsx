"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";

export interface LightboxPhoto {
  readonly src: string;
  readonly title: string;
}

interface PhotoLightboxProps {
  readonly photo: LightboxPhoto | null;
  readonly onClose: () => void;
  readonly allowDownload?: boolean;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

const safeFileName = (title: string): string => {
  const normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${normalized || "anh-bao-cao"}.jpg`;
};

export const PhotoLightbox = ({
  photo,
  onClose,
  allowDownload = true
}: PhotoLightboxProps): React.ReactElement | null => {
  const [zoom, setZoom] = useState(MIN_ZOOM);

  useEffect(() => {
    if (!photo) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
      if (event.key === "+" || event.key === "=") {
        setZoom((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP));
      }
      if (event.key === "-") {
        setZoom((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP));
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, photo]);

  if (!photo) return null;

  const downloadPhoto = async (): Promise<void> => {
    const anchor = document.createElement("a");
    anchor.download = safeFileName(photo.title);
    try {
      const response = await fetch(photo.src);
      if (!response.ok) throw new Error("Không tải được ảnh.");
      const objectUrl = URL.createObjectURL(await response.blob());
      anchor.href = objectUrl;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch {
      anchor.href = photo.src;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.click();
    }
  };

  return (
    <div
      aria-label={`Xem ${photo.title}`}
      aria-modal="true"
      className="fixed inset-0 z-[1000] flex flex-col bg-[#06120c]/85 p-2 backdrop-blur-md sm:p-4"
      onClick={onClose}
      role="dialog"
    >
      <div
        className="v10-dialog mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="min-w-0 flex-1 break-words px-2 text-sm font-semibold text-[var(--foreground)] [overflow-wrap:anywhere]">
          {photo.title}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            aria-label="Thu nhỏ ảnh"
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] text-xl font-semibold disabled:opacity-40"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP))}
            type="button"
          >
            −
          </button>
          <button
            className="focus-ring min-h-10 min-w-16 rounded-full border border-[var(--border-strong)] px-3 text-sm font-semibold"
            onClick={() => setZoom(MIN_ZOOM)}
            type="button"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="Phóng to ảnh"
            className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] text-xl font-semibold disabled:opacity-40"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP))}
            type="button"
          >
            +
          </button>
          {allowDownload ? (
            <button
              className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--border-strong)] px-3 text-sm font-semibold"
              onClick={() => void downloadPhoto()}
              type="button"
            >
              <Icon className="h-4 w-4" name="download" />
              <span>Tải ảnh</span>
            </button>
          ) : null}
          <button
            aria-label="Đóng trình xem ảnh"
            className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#1b805c_0%,#14684a_100%)] text-white shadow-sm hover:brightness-105"
            onClick={onClose}
            type="button"
          >
            <Icon className="h-4 w-4" name="close" />
          </button>
        </div>
      </div>

      <div
        className="mx-auto mt-2 min-h-0 w-full max-w-6xl flex-1 overflow-auto rounded-[var(--radius-field)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="flex min-h-full min-w-full items-center justify-center transition-[width] duration-150"
          style={{ width: `${zoom * 100}%` }}
        >
          {/* Signed and local preview URLs are intentionally rendered without Next image optimization. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt={photo.title}
            className="block h-auto max-h-none w-full object-contain"
            src={photo.src}
          />
        </div>
      </div>
    </div>
  );
};
