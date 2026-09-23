"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button, Dialog, Icon } from "@/components/ui";
import type { WorkerProgressReviewItem } from "@/components/worker/progressDrafts";
import { formatViDate } from "@/lib/date";
import { getProgressPhotoPaths, resolvePhotoPreviewUrl } from "@/lib/photo";

interface WorkerUpdateReviewDialogProps {
  readonly items: readonly WorkerProgressReviewItem[];
  readonly reportDate: string;
  readonly isOnline: boolean;
  readonly isSubmitting: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

const emptyNoteLabel = "Không có ghi chú";

const ReviewPhotoGrid = ({
  paths,
  taskLabel
}: {
  readonly paths: readonly string[];
  readonly taskLabel: string;
}): React.ReactElement | null => {
  const [urls, setUrls] = useState<readonly string[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (paths.length === 0) return;
    void Promise.all(paths.map((path) => resolvePhotoPreviewUrl(path)))
      .then((resolvedUrls) => {
        if (!cancelled) setUrls(resolvedUrls);
      })
      .catch(() => {
        if (!cancelled) setUrls([]);
      });
    return () => {
      cancelled = true;
    };
  }, [paths]);

  if (paths.length === 0) return null;

  return (
    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
      {urls.length > 0
        ? urls.map((url, index) => (
            <Image
              alt={`Ảnh sau cập nhật ${index + 1} của ${taskLabel}`}
              className="aspect-square h-auto w-full rounded-lg border border-[var(--line)] object-cover"
              height={120}
              key={`${url}-${index}`}
              src={url}
              unoptimized
              width={120}
            />
          ))
        : paths.map((path, index) => (
            <div
              aria-label={`Đang tải ảnh ${index + 1} của ${taskLabel}`}
              className="flex aspect-square items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-muted)]"
              key={`${path}-${index}`}
            >
              <Icon className="animate-pulse text-[var(--text-soft)]" name="camera" />
            </div>
          ))}
    </div>
  );
};

const ValueChange = ({
  label,
  previous,
  next
}: {
  readonly label: string;
  readonly previous: string;
  readonly next: string;
}): React.ReactElement => (
  <div className="rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] p-3">
    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-soft)]">
      {label}
    </p>
    <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
      <p className="min-w-0 whitespace-pre-wrap break-words rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
        {previous}
      </p>
      <span
        aria-hidden="true"
        className="mx-auto hidden text-lg font-semibold text-[var(--text-soft)] sm:block"
      >
        →
      </span>
      <p className="min-w-0 whitespace-pre-wrap break-words rounded-lg bg-[var(--primary-soft)] px-3 py-2 text-sm font-semibold leading-5 text-[var(--primary-strong)] [overflow-wrap:anywhere]">
        {next}
      </p>
    </div>
  </div>
);

export const WorkerUpdateReviewDialog = ({
  items,
  reportDate,
  isOnline,
  isSubmitting,
  onClose,
  onConfirm
}: WorkerUpdateReviewDialogProps): React.ReactElement => (
  <Dialog
    className="sm:max-w-3xl"
    description={`Kiểm tra ${items.length} hạng mục sẽ ghi nhận cho ngày ${formatViDate(reportDate)}. Chỉ các trường liệt kê bên dưới mới được cập nhật.`}
    eyebrow="Kiểm tra trước khi cập nhật"
    onClose={isSubmitting ? () => undefined : onClose}
    title="Các thay đổi chưa gửi"
  >
    <div className="mt-5 grid max-h-[min(58dvh,40rem)] gap-3 overflow-y-auto overscroll-contain pr-1">
      {items.map((item, index) => {
        const previousPhotoCount = getProgressPhotoPaths(item.previous).length;
        const nextPhotoPaths = getProgressPhotoPaths(item.update);
        const nextPhotoCount = nextPhotoPaths.length;
        return (
          <article
            className="min-w-0 rounded-[var(--radius-card)] border border-[var(--border-strong)] bg-[var(--surface-muted)] p-3 sm:p-4"
            key={item.task.id}
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary-strong)] text-xs font-bold text-[var(--primary-contrast)]">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="break-words font-semibold text-[var(--foreground)] [overflow-wrap:anywhere]">
                  {item.task.tagname || item.task.wo || item.task.taskName}
                </p>
                <p className="mt-0.5 break-words text-xs leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
                  WO {item.task.wo || "N/A"} · {item.task.taskName}
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-2">
              {item.modifiedFields.includes("percent") ? (
                <ValueChange
                  label="Tiến độ"
                  next={`${item.update.percent}%`}
                  previous={`${item.previous?.percent ?? 0}%`}
                />
              ) : null}
              {item.modifiedFields.includes("note") ? (
                <ValueChange
                  label="Ghi chú"
                  next={item.update.note || emptyNoteLabel}
                  previous={item.previous?.note || emptyNoteLabel}
                />
              ) : null}
              {item.modifiedFields.includes("photos") ? (
                <div>
                  <ValueChange
                    label="Ảnh báo cáo"
                    next={`${nextPhotoCount} ảnh`}
                    previous={`${previousPhotoCount} ảnh`}
                  />
                  <ReviewPhotoGrid
                    paths={nextPhotoPaths}
                    taskLabel={item.task.tagname || item.task.wo || item.task.taskName}
                  />
                </div>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>

    <div className="mt-5 rounded-[var(--radius-field)] bg-[var(--surface-muted)] px-3 py-2 text-sm font-semibold text-[var(--text-muted)]">
      {isOnline
        ? "Dữ liệu sẽ được gửi ngay sau khi xác nhận."
        : "Thiết bị đang ngoại tuyến. Dữ liệu sẽ được lưu tạm và tự đồng bộ khi có mạng."}
    </div>
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      <Button disabled={isSubmitting} onClick={onClose} variant="secondary">
        Quay lại chỉnh sửa
      </Button>
      <Button disabled={isSubmitting || items.length === 0} onClick={onConfirm}>
        <Icon className={isSubmitting ? "animate-spin" : undefined} name={isSubmitting ? "loading" : "check"} />
        {isSubmitting ? "Đang cập nhật" : `Cập nhật ${items.length} hạng mục`}
      </Button>
    </div>
  </Dialog>
);
