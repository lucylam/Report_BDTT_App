"use client";

import { useEffect } from "react";
import type { IconName } from "@/components/ui/Icon";
import { beginLoadingBusy } from "@/lib/loadingProgress";

interface AppLoadingStateProps {
  readonly title?: string;
  readonly description?: string;
  /** Giữ để tương thích các trang cũ; khung xương không còn hiện icon. */
  readonly icon?: IconName;
}

interface BoneProps {
  readonly className?: string;
  readonly style?: React.CSSProperties;
}

const Bone = ({ className = "", style }: BoneProps): React.ReactElement => (
  <span className={`skeleton-bone block ${className}`} style={style} />
);

const NAV_ROWS = [68, 52, 76, 60, 44] as const;
const LIST_ROWS = [72, 58, 80, 64, 50] as const;

/**
 * Khung chờ tải: khung xương theo bố cục trang thật (menu trái, đầu trang, ô số liệu, danh sách),
 * ánh sáng lướt đồng bộ, hiện sau ~150 ms để tải nhanh thì không nháy.
 * Đồng thời giữ thanh tiến trình đầu trang chạy tới khi dữ liệu sẵn sàng.
 */
export const AppLoadingState = ({
  title = "Đang chuẩn bị dữ liệu",
  description = "Hệ thống đang tổng hợp thông tin mới nhất. Vui lòng chờ trong giây lát."
}: AppLoadingStateProps): React.ReactElement => {
  useEffect(() => beginLoadingBusy(), []);

  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="min-h-dvh w-full max-w-[100vw] overflow-hidden bg-[var(--background)] px-2 pb-6 pt-2 sm:px-3"
      role="status"
    >
      <span className="sr-only">{`${title}. ${description}`}</span>

      <div
        aria-hidden="true"
        className="loading-skeleton app-shell desktop-shell-grid mx-auto min-h-[calc(100dvh-1rem)] w-full overflow-hidden rounded-[var(--radius-panel)] lg:grid"
        data-testid="app-loading-skeleton"
      >
        <aside className="hidden flex-col gap-5 border-r border-[var(--line)] p-4 lg:flex">
          <div className="flex items-center gap-3 p-1">
            <Bone className="h-14 w-14 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Bone className="h-2.5 w-4/5 rounded-full" />
              <Bone className="h-3 w-full rounded-full" />
              <Bone className="h-3 w-2/3 rounded-full" />
              <Bone className="h-2.5 w-1/2 rounded-full" />
            </div>
          </div>
          <div className="space-y-2.5 rounded-[var(--radius-card)] border border-[var(--line)] p-3">
            <Bone className="h-3.5 w-2/3 rounded-full" />
            <Bone className="h-2.5 w-1/2 rounded-full" />
            <div className="flex gap-1.5 pt-1">
              <Bone className="h-5 w-16 rounded-full" />
              <Bone className="h-5 w-12 rounded-full" />
            </div>
          </div>
          <div className="space-y-1">
            <Bone className="mx-3 mb-3 h-2.5 w-16 rounded-full" />
            {NAV_ROWS.map((width) => (
              <div className="flex h-10 items-center gap-3 px-3" key={width}>
                <Bone className="h-5 w-5 shrink-0 rounded-md" />
                <Bone className="h-3 rounded-full" style={{ width: `${width}%` }} />
              </div>
            ))}
          </div>
        </aside>

        <section className="min-w-0">
          {/* Đầu trang trên điện thoại */}
          <div className="space-y-3 border-b border-[var(--line)] px-4 py-3 lg:hidden">
            <div className="flex items-center gap-3">
              <Bone className="h-9 w-9 rounded-xl" />
              <Bone className="h-3 w-28 rounded-full" />
              <div className="ml-auto flex gap-2">
                <Bone className="h-9 w-9 rounded-xl" />
                <Bone className="h-9 w-9 rounded-xl" />
              </div>
            </div>
            <div className="flex gap-2">
              <Bone className="h-10 w-24 rounded-xl" />
              <Bone className="h-10 w-20 rounded-xl" />
              <Bone className="h-10 w-24 rounded-xl" />
            </div>
          </div>
          <div className="space-y-5 p-4 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 space-y-2.5">
                <Bone className="h-2.5 w-40 max-w-full rounded-full" />
                <Bone className="h-7 w-56 max-w-full rounded-lg" />
                <Bone className="h-3 w-[28rem] max-w-full rounded-full" />
              </div>
              <div className="hidden gap-2 lg:flex">
                <Bone className="h-9 w-32 rounded-full" />
                <Bone className="h-11 w-11 rounded-xl" />
                <Bone className="h-11 w-28 rounded-xl" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <div className="space-y-3 rounded-[var(--radius-card)] border border-[var(--line)] p-4" key={index}>
                  <Bone className="h-2.5 w-20 max-w-full rounded-full" />
                  <Bone className="h-7 rounded-lg" style={{ width: `${44 + index * 9}%` }} />
                </div>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
              <div className="rounded-[var(--radius-card)] border border-[var(--line)]">
                <div className="flex items-center gap-3 border-b border-[var(--line)] p-4">
                  <Bone className="h-3.5 w-36 rounded-full" />
                  <Bone className="ml-auto h-8 w-20 rounded-lg" />
                </div>
                {LIST_ROWS.map((width) => (
                  <div className="flex items-center gap-3 border-b border-[var(--line)] p-4 last:border-b-0" key={width}>
                    <Bone className="h-9 w-9 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Bone className="h-3 rounded-full" style={{ width: `${width}%` }} />
                      <Bone className="h-2.5 rounded-full" style={{ width: `${width - 24}%` }} />
                    </div>
                    <Bone className="h-6 w-14 shrink-0 rounded-full" />
                  </div>
                ))}
              </div>
              <div className="hidden space-y-4 rounded-[var(--radius-card)] border border-[var(--line)] p-4 sm:block">
                <Bone className="h-3.5 w-28 rounded-full" />
                <Bone className="h-40 w-full rounded-xl" />
                <Bone className="h-3 w-3/4 rounded-full" />
                <Bone className="h-3 w-1/2 rounded-full" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
