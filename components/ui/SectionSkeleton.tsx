"use client";

import { useEffect } from "react";
import { beginLoadingBusy } from "@/lib/loadingProgress";

interface SectionSkeletonProps {
  /** Đọc cho trình đọc màn hình, không hiện ra. */
  readonly label: string;
  readonly variant?: "list" | "table" | "chips";
  readonly rows?: number;
  /** Giữ thanh tiến trình đầu trang chạy trong lúc chờ. Tắt khi trạng thái có thể kéo dài mãi. */
  readonly trackProgress?: boolean;
  readonly className?: string;
}

const WIDTHS = [78, 62, 86, 70, 56, 74, 66, 82] as const;

const Bone = ({ className, width }: { readonly className: string; readonly width?: number }): React.ReactElement => (
  <span className={`skeleton-bone block ${className}`} style={width ? { width: `${width}%` } : undefined} />
);

/** Khung xương cho một vùng trong trang (danh sách, bảng, nhóm thẻ) thay cho chữ "Đang tải…". */
export const SectionSkeleton = ({
  label,
  variant = "list",
  rows = 4,
  trackProgress = true,
  className = ""
}: SectionSkeletonProps): React.ReactElement => {
  useEffect(() => (trackProgress ? beginLoadingBusy() : undefined), [trackProgress]);
  const items = Array.from({ length: rows }, (_, index) => WIDTHS[index % WIDTHS.length]);

  return (
    <div aria-busy="true" aria-live="polite" className={`loading-skeleton ${className}`} role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {variant === "chips" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {items.map((width, index) => (
              <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--line)] p-3" key={index}>
                <Bone className="h-10 w-10 shrink-0 rounded-xl" />
                <Bone className="h-3.5 rounded-full" width={width * 0.6} />
              </div>
            ))}
          </div>
        ) : null}
        {variant === "list" ? (
          <div className="divide-y divide-[var(--line)] rounded-[var(--radius-card)] border border-[var(--line)]">
            {items.map((width, index) => (
              <div className="flex items-center gap-3 p-3.5" key={index}>
                <Bone className="h-9 w-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Bone className="h-3 rounded-full" width={width} />
                  <Bone className="h-2.5 rounded-full" width={width - 28} />
                </div>
                <Bone className="h-6 w-14 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        ) : null}
        {variant === "table" ? (
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)]">
            <div className="flex gap-3 border-b border-[var(--line)] bg-[var(--surface-muted)] p-3">
              <Bone className="h-3 w-32 rounded-full" />
              <Bone className="ml-auto h-3 w-1/2 rounded-full" />
            </div>
            {items.map((width, index) => (
              <div className="flex items-center gap-3 border-b border-[var(--line)] p-3 last:border-b-0" key={index}>
                <Bone className="h-3 w-32 shrink-0 rounded-full" />
                <div className="flex flex-1 gap-1.5">
                  {Array.from({ length: 12 }, (_, cell) => (
                    <Bone className="h-6 flex-1 rounded-md" key={cell} />
                  ))}
                </div>
                <Bone className="hidden h-3 shrink-0 rounded-full sm:block" width={width / 8} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};
