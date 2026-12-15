"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Icon, type IconName } from "@/components/ui";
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

const getCompactNotificationMessage = (notification: AppNotification): string =>
  notification.message.replace(/\s*\n+\s*/g, " · ").trim();

const formatRelativeNotificationTime = (createdAt: string, nowMs: number): string => {
  const date = new Date(createdAt);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((nowMs - ts) / 60_000);
  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};

const getModuleAvatar = (moduleKey: string): { icon: IconName; toneClass: string } => {
  if (moduleKey === "am") {
    return {
      icon: "workorder",
      toneClass: "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"
    };
  }
  if (moduleKey === "weekly" || moduleKey.includes("weekly")) {
    return {
      icon: "spreadsheet",
      toneClass: "bg-sky-500/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300"
    };
  }
  if (moduleKey === "leave" || moduleKey.startsWith("xuong")) {
    return {
      icon: "calendar",
      toneClass: "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
    };
  }
  return {
    icon: "bell",
    toneClass: "bg-slate-500/12 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300"
  };
};

/**
 * Một trang có thể gắn nhiều chuông (đầu trang desktop, thanh mobile, khung admin).
 * Gộp các lần gọi trong 5 giây thành một request để không gọi API nhiều lần cùng lúc.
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
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [error, setError] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPosition, setPanelPosition] = useState({
    top: 72,
    left: 8,
    width: 368,
    maxHeight: 480
  });

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const { ok, payload } = await fetchNotificationsShared();
      if (!ok) {
        throw new Error(payload?.error || "Không tải được thông báo.");
      }
      setNotifications(payload?.notifications ?? []);
      setNowMs(Date.now());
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
    const panelWidth = Math.min(368, window.innerWidth - gutter * 2);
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
      maxHeight: Math.max(140, window.innerHeight - top - gutter)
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
  const visibleItems = filter === "unread" ? unread : notifications;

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
    setNowMs(Date.now());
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
              className="v10-dialog fixed z-[1000] flex max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-2xl"
              ref={panelRef}
              role="dialog"
              style={panelPosition}
            >
              <div className="shrink-0 border-b border-[var(--v10-card-outer-ring)] px-3.5 pb-2.5 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[16px] font-bold text-[var(--foreground)]">Thông báo</p>
                  {unread.length > 0 ? (
                    <button
                      className="focus-ring rounded-lg px-2 py-1 text-[12px] font-semibold text-[var(--v10-emerald-text)] transition-colors hover:bg-[var(--v10-emerald-soft)]"
                      onClick={() => void markAsRead(unread.map((item) => item.id), true)}
                      type="button"
                    >
                      Đọc tất cả
                    </button>
                  ) : null}
                </div>

                <div className="mt-2 flex items-center gap-1.5" role="tablist">
                  <button
                    aria-selected={filter === "all"}
                    className={cn(
                      "focus-ring rounded-full px-3 py-1 text-[12px] transition-colors",
                      filter === "all"
                        ? "bg-[var(--v10-emerald-soft)] font-semibold text-[var(--v10-emerald-strong)] dark:text-emerald-300"
                        : "font-medium text-[var(--text-muted)] hover:bg-[var(--v10-card-hover)]"
                    )}
                    onClick={() => setFilter("all")}
                    role="tab"
                    type="button"
                  >
                    Tất cả
                  </button>
                  <button
                    aria-selected={filter === "unread"}
                    className={cn(
                      "focus-ring inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] transition-colors",
                      filter === "unread"
                        ? "bg-[var(--v10-emerald-soft)] font-semibold text-[var(--v10-emerald-strong)] dark:text-emerald-300"
                        : "font-medium text-[var(--text-muted)] hover:bg-[var(--v10-card-hover)]"
                    )}
                    onClick={() => setFilter("unread")}
                    role="tab"
                    type="button"
                  >
                    <span>Chưa đọc</span>
                    {unread.length > 0 ? (
                      <span className="tabular-nums text-[11px] opacity-80">{unread.length}</span>
                    ) : null}
                  </button>
                </div>
              </div>

              {error ? <Alert className="mx-3 mt-2.5 text-xs" tone="warning">{error}</Alert> : null}

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {visibleItems.length > 0 ? (
                  visibleItems.map((notification) => {
                    const moduleDefinition = getPortalModule(notification.module);
                    const avatar = getModuleAvatar(notification.module);
                    const compactBody = getCompactNotificationMessage(notification);
                    const isUnread = !notification.readAt;
                    return (
                      <Link
                        className={cn(
                          "focus-ring pressable flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--v10-card-hover)]",
                          isUnread && "bg-[color-mix(in_srgb,var(--v10-emerald)_5.5%,transparent)]"
                        )}
                        href={getNotificationHref(notification.module, notification.entityId, notification.href)}
                        key={notification.id}
                        onClick={() => {
                          if (isUnread) void markAsRead([notification.id]);
                          setIsOpen(false);
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                            avatar.toneClass
                          )}
                        >
                          <Icon className="h-4 w-4" name={avatar.icon} strokeWidth={2} />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="v10-notif-clamp text-[13px] leading-[1.35] text-[var(--foreground)]">
                            <span className={isUnread ? "font-semibold" : "font-medium"}>
                              {notification.title}
                            </span>
                            {compactBody && compactBody !== notification.title ? (
                              <span className="font-normal text-[var(--text-muted)]"> — {compactBody}</span>
                            ) : null}
                          </p>
                          <p
                            className={cn(
                              "mt-0.5 text-[11.5px]",
                              isUnread
                                ? "font-semibold text-[var(--v10-emerald-text)]"
                                : "font-normal text-[var(--text-soft)]"
                            )}
                          >
                            {formatRelativeNotificationTime(notification.createdAt, nowMs)}
                            {moduleDefinition?.shortLabel ? ` · ${moduleDefinition.shortLabel}` : ""}
                          </p>
                        </div>

                        {isUnread ? (
                          <span
                            aria-label="Chưa đọc"
                            className="mt-1 h-2.5 w-2.5 shrink-0 self-center rounded-full bg-[var(--v10-emerald)]"
                          />
                        ) : null}
                      </Link>
                    );
                  })
                ) : (
                  <p className="py-7 text-center text-[13px] font-medium text-[var(--text-muted)]">
                    {filter === "unread" ? "Bạn đã đọc hết thông báo." : "Chưa có thông báo."}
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
