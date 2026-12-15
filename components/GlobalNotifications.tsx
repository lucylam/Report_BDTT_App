"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Icon } from "@/components/ui";
import type { AppNotification } from "@/lib/notifications";
import {
  getNotificationHref,
  getPortalModule
} from "@/lib/portalModules";
import { cn } from "@/lib/ui";

interface NotificationsResponse {
  readonly ok?: boolean;
  readonly notifications?: AppNotification[];
  readonly error?: string;
}

const BDTT_MISSING_REPORT_SUMMARY_TYPES = new Set([
  "bdtt_admin_missing_report_summary",
  "bdtt_group_missing_report_summary"
]);

const getNotificationDisplayMessage = (notification: AppNotification): string => {
  if (
    !BDTT_MISSING_REPORT_SUMMARY_TYPES.has(notification.eventType) ||
    notification.message.includes("\n") ||
    notification.message.includes("Tất cả người có vai trò báo cáo")
  ) {
    return notification.message;
  }

  const reportDate = notification.message.match(/^\d{2}\/\d{2}\/\d{4}/)?.[0];
  return [
    reportDate,
    "Mở danh sách Nhân sự để kiểm tra từng người."
  ].filter(Boolean).join("\n");
};

/**
 * Một trang có thể gắn nhiều chuông (đầu trang desktop, thanh mobile, khung admin).
 * Gộp các lần gọi trong 5 giây thành một request để không gọi API (và tạo nhắc việc)
 * nhiều lần cùng lúc.
 */
const SHARED_FETCH_TTL_MS = 5_000;
let sharedRequest: Promise<{
  readonly ok: boolean;
  readonly payload: NotificationsResponse | null;
}> | null = null;
let sharedRequestAt = 0;

const fetchNotificationsShared = (): NonNullable<typeof sharedRequest> => {
  if (sharedRequest && Date.now() - sharedRequestAt < SHARED_FETCH_TTL_MS) {
    return sharedRequest;
  }
  sharedRequestAt = Date.now();
  const request = fetch("/api/notifications", { cache: "no-store", priority: "low" }).then(async (response) => ({
    ok: response.ok,
    payload: (await response.json().catch(() => null)) as NotificationsResponse | null
  }));
  request.catch(() => {
    if (sharedRequest === request) sharedRequestAt = 0;
  });
  sharedRequest = request;
  return request;
};

const invalidateSharedNotifications = (): void => {
  sharedRequestAt = 0;
};

export const GlobalNotifications = ({
  className,
  darkSurface = false
}: {
  readonly className?: string;
  readonly darkSurface?: boolean;
}): React.ReactElement => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPosition, setPanelPosition] = useState({
    top: 72,
    left: 8,
    width: 384,
    maxHeight: 480
  });

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const { ok, payload } = await fetchNotificationsShared();
      if (!ok) {
        throw new Error(payload?.error || "Không tải được thông báo.");
      }
      setNotifications(payload?.notifications ?? []);
      setError("");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Không tải được thông báo.");
    }
  }, []);

  useEffect(() => {
    const timerId = window.setTimeout(() => void refresh(), 0);
    const intervalId = window.setInterval(() => void refresh(), 45_000);
    const handleFocus = (): void => void refresh();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearTimeout(timerId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refresh]);

  const updatePanelPosition = useCallback((): void => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const gutter = 8;
    const triggerRect = trigger.getBoundingClientRect();
    const panelWidth = Math.min(384, window.innerWidth - gutter * 2);
    const preferredTop = triggerRect.bottom + gutter;
    const availableBelow = window.innerHeight - preferredTop - gutter;
    const top = availableBelow >= 180 ? preferredTop : gutter;
    const preferredLeft = triggerRect.right - panelWidth;
    const left = Math.min(
      Math.max(gutter, preferredLeft),
      window.innerWidth - panelWidth - gutter
    );

    setPanelPosition({
      top,
      left,
      width: panelWidth,
      maxHeight: Math.max(120, window.innerHeight - top - gutter)
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const animationFrameId = window.requestAnimationFrame(updatePanelPosition);
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        !panelRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      triggerRef.current?.focus();
    };

    window.addEventListener("resize", updatePanelPosition);
    window.addEventListener("scroll", updatePanelPosition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", updatePanelPosition);
      window.removeEventListener("scroll", updatePanelPosition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, updatePanelPosition]);

  const unread = notifications.filter((notification) => !notification.readAt);

  const markAsRead = async (ids: readonly string[], markAll = false): Promise<void> => {
    if (ids.length === 0) return;
    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((notification) =>
        ids.includes(notification.id) ? { ...notification, readAt } : notification
      )
    );
    invalidateSharedNotifications();
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify(markAll ? { markAll: true } : { notificationIds: ids })
    }).catch(() => undefined);
    invalidateSharedNotifications();
  };

  const toggle = (): void => {
    setIsOpen((current) => !current);
  };

  return (
    <div className={cn("relative shrink-0", className)}>
      <button
        ref={triggerRef}
        aria-expanded={isOpen}
        aria-label="Thông báo"
        className={cn(
          "focus-ring pressable icon-button relative",
          darkSurface &&
            "!h-9 !w-9 !min-h-9 !min-w-9 !rounded-full !border-white/20 !bg-white/10 !text-white hover:!bg-white/20"
        )}
        onClick={toggle}
        type="button"
      >
        <Icon name="bell" />
        {unread.length > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10.5px] font-bold leading-none text-[var(--on-danger)]">
            {Math.min(unread.length, 99)}
          </span>
        ) : null}
      </button>

      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-label="Thông báo"
              className="v10-dialog fixed z-[1000] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-2xl p-3.5"
              ref={panelRef}
              role="dialog"
              style={panelPosition}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--foreground)]">Thông báo</p>
                  <p className="mt-0.5 text-xs font-normal text-[var(--text-muted)]">
                    Tất cả công tác
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unread.length > 0 ? (
                    <button
                      className="focus-ring min-h-8 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--primary-strong)] hover:bg-[var(--v10-emerald-soft)]"
                      onClick={() => void markAsRead(unread.map((item) => item.id), true)}
                      type="button"
                    >
                      Đọc tất cả
                    </button>
                  ) : null}
                  <Badge tone="info">{notifications.length}</Badge>
                </div>
              </div>

              {error ? <Alert className="mt-3 text-xs" tone="warning">{error}</Alert> : null}

              <div className="mt-3 space-y-2">
            {notifications.length > 0 ? (
              notifications.map((notification) => {
                const moduleDefinition = getPortalModule(notification.module);
                return (
                  <Link
                    className={cn(
                      "focus-ring pressable block rounded-xl border p-3 transition-colors",
                      notification.readAt
                        ? "border-[var(--v10-card-outer-ring)] bg-white/45 dark:bg-white/[0.03]"
                        : "border-[var(--v10-card-hover-border)] bg-[var(--v10-emerald-soft)]"
                    )}
                    href={getNotificationHref(notification.module, notification.entityId, notification.href)}
                    key={notification.id}
                    onClick={() => {
                      if (!notification.readAt) void markAsRead([notification.id]);
                      setIsOpen(false);
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--foreground)]">
                        {notification.title}
                      </p>
                      <Badge className="shrink-0" tone="neutral">
                        {moduleDefinition?.shortLabel ?? notification.module.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-line break-words text-xs font-medium leading-5 text-[var(--text-muted)]">
                      {getNotificationDisplayMessage(notification)}
                    </p>
                    <p className="mt-2 text-xs font-normal text-[var(--text-soft)]">
                      {new Date(notification.createdAt).toLocaleString("vi-VN")}
                    </p>
                  </Link>
                );
              })
            ) : (
              <p className="py-5 text-center text-sm font-medium text-[var(--text-muted)]">
                Chưa có thông báo.
              </p>
            )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
};
