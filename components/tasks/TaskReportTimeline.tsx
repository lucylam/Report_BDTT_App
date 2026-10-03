"use client";

import { useEffect, useState } from "react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/PhotoLightbox";
import { Icon } from "@/components/ui";
import { resolvePhotoPreviewUrl } from "@/lib/photo";
import { cn } from "@/lib/ui";
import type { TaskReportHistoryItem } from "@/types/domain";

interface ReportHistoryResponse {
  readonly ok?: boolean;
  readonly history?: TaskReportHistoryItem[];
  readonly error?: string;
}

interface TaskReportTimelineProps {
  readonly taskId: string;
  readonly refreshKey?: string;
  readonly className?: string;
  readonly canDownloadPhotos?: boolean;
}

interface TimelineState {
  readonly requestKey: string;
  readonly history: TaskReportHistoryItem[];
  readonly error: string;
  readonly isLoading: boolean;
}

const reportDateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh"
});

const formatReportDateTime = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const dateParts = Object.fromEntries(
    reportDateTimeFormatter
      .formatToParts(date)
      .filter((part) =>
        part.type === "day" ||
        part.type === "month" ||
        part.type === "year" ||
        part.type === "hour" ||
        part.type === "minute"
      )
      .map((part) => [part.type, part.value])
  );
  return `${dateParts.day}.${dateParts.month}.${dateParts.year} ${dateParts.hour}:${dateParts.minute}`;
};

export const TaskReportTimeline = ({
  taskId,
  refreshKey,
  className,
  canDownloadPhotos = true
}: TaskReportTimelineProps): React.ReactElement => {
  const requestKey = `${taskId}:${refreshKey ?? ""}`;
  const [state, setState] = useState<TimelineState>({
    requestKey,
    history: [],
    error: "",
    isLoading: true
  });
  const [previewPhoto, setPreviewPhoto] = useState<LightboxPhoto | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const isCurrentRequest = state.requestKey === requestKey;
  const history = isCurrentRequest ? state.history : [];
  const error = isCurrentRequest ? state.error : "";
  const isLoading = !isCurrentRequest || state.isLoading;

  useEffect(() => {
    const controller = new AbortController();

    void fetch(`/api/tasks/${encodeURIComponent(taskId)}/report-history`, {
      cache: "no-store",
      signal: controller.signal
    })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | ReportHistoryResponse
          | null;
        if (!response.ok) {
          throw new Error(payload?.error || "Không tải được lịch sử báo cáo.");
        }
        setState({
          requestKey,
          history: payload?.history ?? [],
          error: "",
          isLoading: false
        });
      })
      .catch((nextError: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          requestKey,
          history: [],
          error:
            nextError instanceof Error
              ? nextError.message
              : "Không tải được lịch sử báo cáo.",
          isLoading: false
        });
      });

    return () => controller.abort();
  }, [requestKey, taskId]);

  useEffect(() => {
    if (!isCurrentRequest) return;
    const paths = state.history.flatMap((item) => item.photoPaths).filter(Boolean);
    const unresolvedPaths = paths.filter((path) => !photoUrls[path]);
    if (unresolvedPaths.length === 0) return;
    let cancelled = false;

    void Promise.all(
      unresolvedPaths.map(async (path) => {
        const src = await resolvePhotoPreviewUrl(path).catch(() => path);
        return [path, src] as const;
      })
    ).then((entries) => {
      if (!cancelled) {
        setPhotoUrls((current) => ({ ...current, ...Object.fromEntries(entries) }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isCurrentRequest, photoUrls, state.history]);

  return (
    <section
      aria-busy={isLoading}
      aria-label="Lịch sử báo cáo"
      className={cn(
        "rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface-muted)] p-3 sm:p-4",
        className
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
          <Icon className="h-4 w-4 text-[var(--primary-strong)]" name="history" />
          <span>Lịch sử báo cáo</span>
        </h3>
        {!isLoading && !error ? (
          <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {history.length} lần cập nhật
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">Đang tải...</p>
      ) : error ? (
        <p className="mt-3 break-words text-sm font-medium text-[var(--danger)]" role="status">
          {error}
        </p>
      ) : history.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">Chưa có lần cập nhật nào.</p>
      ) : (
        <ol className="mt-3 divide-y divide-[var(--line)] rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)]">
          {history.map((item) => {
            const note = item.note.trim();
            const actor = item.actorUsername?.trim() || item.actorName.trim();

            return (
              <li className="min-w-0 p-3" key={item.id}>
                <p className="break-words text-sm leading-6 text-[var(--foreground)] [overflow-wrap:anywhere]">
                  [
                  <time className="tabular-nums" dateTime={item.createdAt}>
                    {formatReportDateTime(item.createdAt)}
                  </time>
                  {`, ${actor}] : `}
                  <span className="font-semibold tabular-nums text-[var(--primary-strong)]">
                    {item.percent}%
                  </span>
                </p>
                {note ? (
                  <p className="mt-1 break-words text-sm leading-6 text-[var(--foreground)] [overflow-wrap:anywhere]">
                    {note}
                  </p>
                ) : null}
                {item.photoPaths.length > 0 ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {item.photoPaths.map((path, photoIndex) => {
                      const src = photoUrls[path];
                      if (!src) {
                        return (
                          <div
                            className="h-28 animate-pulse rounded-[var(--radius-field)] bg-[var(--line)]"
                            key={path}
                          />
                        );
                      }
                      const title = `Ảnh báo cáo ${photoIndex + 1} · ${formatReportDateTime(item.createdAt)}`;
                      return (
                        <button
                          aria-label={`Mở ảnh báo cáo ${photoIndex + 1}`}
                          className="focus-ring block rounded-[var(--radius-field)]"
                          key={path}
                          onClick={() => setPreviewPhoto({ src, title })}
                          type="button"
                        >
                          {/* Signed URLs are intentionally rendered without Next image optimization. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            alt={title}
                            className="h-28 w-full rounded-[var(--radius-field)] border border-[var(--border-strong)] object-cover"
                            src={src}
                          />
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      <PhotoLightbox
        allowDownload={canDownloadPhotos}
        key={previewPhoto?.src ?? "closed"}
        photo={previewPhoto}
        onClose={() => setPreviewPhoto(null)}
      />
    </section>
  );
};
