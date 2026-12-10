import { describe, expect, it } from "vitest";
import {
  beginLoadingBusy,
  doneNavigationProgress,
  isLoadingProgressActive,
  shouldTrackLinkClick,
  startNavigationProgress,
  subscribeLoadingProgress,
  trickleProgress,
  type LinkClickInfo
} from "@/lib/loadingProgress";

const click = (href: string | null, extra: Partial<LinkClickInfo> = {}): LinkClickInfo => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  href,
  target: null,
  download: false,
  ...extra
});

const here = "https://app.example/xuong?tab=a#top";

describe("shouldTrackLinkClick", () => {
  it("chạy khi sang trang khác hoặc đổi query", () => {
    expect(shouldTrackLinkClick(click("/xuong/nhan-su"), here)).toBe(true);
    expect(shouldTrackLinkClick(click("/xuong?tab=b"), here)).toBe(true);
    expect(shouldTrackLinkClick(click("https://app.example/admin"), here)).toBe(true);
  });

  it("bỏ qua cùng trang, chỉ đổi hash, link ngoài, tab mới, tải file", () => {
    expect(shouldTrackLinkClick(click("/xuong?tab=a"), here)).toBe(false);
    expect(shouldTrackLinkClick(click("#main"), here)).toBe(false);
    expect(shouldTrackLinkClick(click("https://other.example/"), here)).toBe(false);
    expect(shouldTrackLinkClick(click("mailto:a@b.c"), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/admin", { target: "_blank" }), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/file.xlsx", { download: true }), here)).toBe(false);
    expect(shouldTrackLinkClick(click(null), here)).toBe(false);
  });

  it("bỏ qua Ctrl/Cmd/Shift/Alt+click và chuột giữa", () => {
    expect(shouldTrackLinkClick(click("/admin", { ctrlKey: true }), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/admin", { metaKey: true }), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/admin", { shiftKey: true }), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/admin", { altKey: true }), here)).toBe(false);
    expect(shouldTrackLinkClick(click("/admin", { button: 1 }), here)).toBe(false);
  });
});

describe("trạng thái thanh tiến trình", () => {
  it("bật khi chuyển trang hoặc có khung chờ, tắt khi xong cả hai", () => {
    let calls = 0;
    const unsubscribe = subscribeLoadingProgress(() => {
      calls += 1;
    });
    expect(isLoadingProgressActive()).toBe(false);
    startNavigationProgress();
    const release = beginLoadingBusy();
    doneNavigationProgress();
    expect(isLoadingProgressActive()).toBe(true);
    release();
    release(); // gọi lại không làm âm bộ đếm
    expect(isLoadingProgressActive()).toBe(false);
    expect(calls).toBe(4);
    unsubscribe();
  });

  it("tăng dần nhưng dừng dưới 100%", () => {
    let value = 0.08;
    for (let index = 0; index < 500; index += 1) value = trickleProgress(value);
    expect(value).toBeGreaterThan(0.9);
    expect(value).toBeLessThan(1);
  });
});
