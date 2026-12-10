"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  doneNavigationProgress,
  isLoadingProgressActive,
  shouldTrackLinkClick,
  startNavigationProgress,
  subscribeLoadingProgress,
  trickleProgress
} from "@/lib/loadingProgress";

// Chờ một chút mới hiện thanh: chuyển trang tức thì (đã cache) thì không nháy.
const SHOW_DELAY_MS = 90;
const TRICKLE_MS = 220;
const FINISH_MS = 220;
const FADE_MS = 260;
// Phòng khi click link nhưng trang không đổi (link bị chặn, lỗi mạng).
const NAVIGATION_TIMEOUT_MS = 12_000;

type Phase = "idle" | "running" | "finishing";

const getServerSnapshot = (): boolean => false;

/** Thanh tiến trình mảnh trên đầu trang, kiểu GitHub/YouTube. */
export const RouteProgress = (): React.ReactElement => {
  const active = useSyncExternalStore(subscribeLoadingProgress, isLoadingProgressActive, getServerSnapshot);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [phase, setPhase] = useState<Phase>("idle");
  const [value, setValue] = useState(0);

  // Bắt click vào link nội bộ (pha capture, trước khi Next.js chặn mặc định).
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      if (event.defaultPrevented) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const tracked = shouldTrackLinkClick(
        {
          button: event.button,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          href: anchor.getAttribute("href"),
          target: anchor.getAttribute("target"),
          download: anchor.hasAttribute("download")
        },
        window.location.href
      );
      if (tracked) startNavigationProgress();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Đường dẫn đổi = chuyển trang xong.
  useEffect(() => {
    doneNavigationProgress();
  }, [routeKey]);

  useEffect(() => {
    if (!active) return;
    const timeout = window.setTimeout(doneNavigationProgress, NAVIGATION_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [active]);

  // Bắt đầu / kết thúc. Đang mờ dần mà có tải mới: chờ mờ xong rồi chạy lại (không chạy lùi).
  useEffect(() => {
    if (active && phase === "idle") {
      const timer = window.setTimeout(() => {
        setValue(0.08);
        setPhase("running");
      }, SHOW_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    if (!active && phase === "running") {
      const timer = window.setTimeout(() => {
        setValue(1);
        setPhase("finishing");
      }, 0);
      return () => window.clearTimeout(timer);
    }
    if (phase === "finishing") {
      const timer = window.setTimeout(() => {
        setPhase("idle");
        setValue(0);
      }, FINISH_MS + FADE_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [active, phase]);

  // Nhích dần khi đang chạy.
  useEffect(() => {
    if (phase !== "running") return;
    const interval = window.setInterval(() => setValue(trickleProgress), TRICKLE_MS);
    return () => window.clearInterval(interval);
  }, [phase]);

  return (
    <div
      aria-hidden="true"
      className="route-progress"
      data-phase={phase}
      data-testid="route-progress"
    >
      <div className="route-progress-bar" style={{ transform: `scaleX(${value})` }} />
    </div>
  );
};
