import { Button, Icon } from "@/components/ui";
import type { QueueSyncState } from "@/components/worker/types";
import { cn } from "@/lib/ui";

interface WorkerPendingUpdateBarProps {
  readonly pendingCount: number;
  readonly isOnline: boolean;
  readonly isReviewing: boolean;
  readonly isSubmitting: boolean;
  readonly lastSyncedAt: string | null;
  readonly queuedCount: number;
  readonly syncState: QueueSyncState;
  readonly onDiscard: () => void;
  readonly onExitReview: () => void;
  readonly onReview: () => void;
  readonly onSubmit: () => void;
  readonly className?: string;
  readonly compact?: boolean;
}

export const WorkerPendingUpdateBar = ({
  pendingCount,
  isOnline,
  isReviewing,
  isSubmitting,
  lastSyncedAt,
  queuedCount,
  syncState,
  onDiscard,
  onExitReview,
  onReview,
  onSubmit,
  className,
  compact = false
}: WorkerPendingUpdateBarProps): React.ReactElement | null => {
  if (pendingCount === 0 && queuedCount === 0 && (compact || !lastSyncedAt)) return null;

  const syncedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit"
      })
    : null;

  const statusText =
    pendingCount > 0
      ? isReviewing
        ? `Đang xem ${pendingCount} thay đổi chưa gửi`
        : `${pendingCount} thay đổi chưa gửi`
      : syncState === "syncing"
        ? `Đang đồng bộ ${queuedCount} cập nhật`
        : `${queuedCount} cập nhật đang chờ đồng bộ`;

  if (!compact) {
    return (
      <div
        aria-live="polite"
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border bg-[var(--surface)] p-3",
          syncState === "failed" ? "border-[var(--danger)]" : "border-[var(--primary)]",
          className
        )}
      >
        <p className="text-sm font-semibold text-[var(--foreground)]">
          {pendingCount > 0
            ? statusText
            : queuedCount > 0
              ? statusText
              : `Đã đồng bộ${syncedTime ? ` lúc ${syncedTime}` : ""}`}
        </p>
        {pendingCount > 0 ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              disabled={isSubmitting}
              onClick={isReviewing ? onExitReview : onDiscard}
              size="sm"
              variant="secondary"
            >
              {isReviewing ? "Quay lại" : "Hủy thay đổi"}
            </Button>
            {!isReviewing ? (
              <Button disabled={isSubmitting} onClick={onReview} size="sm" variant="secondary">
                <Icon name="search" />
                Xem lại
              </Button>
            ) : null}
            <Button disabled={isSubmitting} onClick={onSubmit} size="sm">
              <Icon className={isSubmitting ? "animate-spin" : undefined} name={isSubmitting ? "loading" : "check"} />
              Cập nhật {pendingCount}
            </Button>
          </div>
        ) : syncState === "syncing" ? (
          <Icon className="animate-spin text-[var(--primary-strong)]" name="loading" />
        ) : null}
      </div>
    );
  }

  return (
    <div
      aria-live="polite"
      className={cn(
        "flex w-fit items-center gap-2 rounded-full border bg-[var(--surface)] p-1.5 shadow-[var(--shadow-floating)]",
        syncState === "failed" ? "border-[var(--danger)]" : "border-[var(--primary)]",
        className
      )}
    >
      <span className="sr-only">{statusText}</span>
      {pendingCount > 0 ? (
        <>
          <button
            aria-label={isReviewing ? "Thoát chế độ xem lại" : `Hủy ${pendingCount} thay đổi`}
            className={`focus-ring pressable inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-50 ${
              isReviewing
                ? "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                : "text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            }`}
            disabled={isSubmitting}
            onClick={isReviewing ? onExitReview : onDiscard}
            title={isReviewing ? "Quay lại danh sách" : "Hủy thay đổi"}
            type="button"
          >
            <Icon name={isReviewing ? "filter" : "close"} />
          </button>
          {!isReviewing ? (
            <button
              aria-label={`Xem lại ${pendingCount} thay đổi`}
              className="focus-ring pressable inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--primary)] bg-[var(--surface)] text-[var(--primary-strong)] hover:bg-[var(--primary-soft)] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isSubmitting}
              onClick={onReview}
              title="Xem lại thay đổi"
              type="button"
            >
              <Icon name="search" />
            </button>
          ) : null}
          <button
            aria-label={`Cập nhật ${pendingCount} hạng mục`}
            className="focus-ring pressable inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--primary-strong)] text-[var(--primary-contrast)] shadow-sm hover:bg-[var(--success-strong)] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isSubmitting}
            onClick={onSubmit}
            title="Cập nhật"
            type="button"
          >
            <Icon className={isSubmitting ? "animate-spin" : undefined} name={isSubmitting ? "loading" : "check"} />
          </button>
        </>
      ) : (
        <span
          aria-label={statusText}
          className={cn(
            "inline-flex h-12 w-12 items-center justify-center rounded-full",
            syncState === "failed"
              ? "bg-[var(--danger-soft)] text-[var(--danger)]"
              : "bg-[var(--primary-soft)] text-[var(--primary-strong)]"
          )}
          role="status"
          title={statusText}
        >
          <Icon
            className={syncState === "syncing" ? "animate-spin" : undefined}
            name={syncState === "syncing" ? "loading" : isOnline ? "wifi" : "wifiOff"}
          />
        </span>
      )}
    </div>
  );
};
