/**
 * Cài đặt giao diện của người dùng (đợt 1: lưu trên từng máy, localStorage).
 * Sáng/tối vẫn dùng khóa cũ `bdtt-theme` để giữ tương thích với nút mặt trăng sẵn có.
 * Các cài đặt còn lại lưu chung một khóa JSON `xuong-ui-prefs`.
 * Cỡ chữ, chuyển động, menu thu gọn chỉ áp cho trang Cổng Xưởng (/xuong/*, trừ /xuong/bdtt).
 */

export type ThemePref = "light" | "dark" | "system";
export type FontScalePref = "md" | "lg" | "xl";
export type MotionPref = "system" | "reduce";
export type SidebarPref = "expanded" | "collapsed";
export type StartPagePref = "home" | "leave" | "weekly" | "fi";

export interface UiPrefs {
  readonly fontScale: FontScalePref;
  readonly motion: MotionPref;
  readonly sidebar: SidebarPref;
  readonly startPage: StartPagePref;
}

export const UI_PREFS_KEY = "xuong-ui-prefs";
export const UI_PREFS_EVENT = "xuong-ui-prefs-change";

export const DEFAULT_UI_PREFS: UiPrefs = {
  fontScale: "md",
  motion: "system",
  sidebar: "expanded",
  startPage: "home"
};

/** Tỉ lệ cỡ chữ gốc (html font-size). Đổi ở đây là đổi cho cả boot script và CSS. */
export const FONT_SCALE_PERCENT: Record<FontScalePref, number> = {
  md: 100,
  lg: 112.5,
  xl: 125
};

export const START_PAGE_HREF: Record<StartPagePref, string> = {
  home: "/xuong",
  leave: "/xuong/nghi-phep",
  weekly: "/xuong/bao-cao-tuan",
  fi: "/xuong/fi"
};

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

export const parseUiPrefs = (raw: string | null | undefined): UiPrefs => {
  if (!raw) return DEFAULT_UI_PREFS;
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_UI_PREFS;
    data = parsed as Record<string, unknown>;
  } catch {
    return DEFAULT_UI_PREFS;
  }
  return {
    fontScale: pick(data.fontScale, ["md", "lg", "xl"], DEFAULT_UI_PREFS.fontScale),
    motion: pick(data.motion, ["system", "reduce"], DEFAULT_UI_PREFS.motion),
    sidebar: pick(data.sidebar, ["expanded", "collapsed"], DEFAULT_UI_PREFS.sidebar),
    startPage: pick(data.startPage, ["home", "leave", "weekly", "fi"], DEFAULT_UI_PREFS.startPage)
  };
};

/** Trang Xưởng được áp cỡ chữ/chuyển động/menu thu gọn. BDTT nhúng (/xuong/bdtt) giữ nguyên. */
export const isUiPrefsRoute = (pathname: string): boolean =>
  (pathname === "/xuong" || pathname.startsWith("/xuong/")) &&
  pathname !== "/xuong/bdtt" &&
  !pathname.startsWith("/xuong/bdtt/");

/**
 * Trang mở đầu sau đăng nhập. Chỉ đổi khi đích mặc định là Tổng quan Xưởng;
 * FI chỉ dùng khi tài khoản có công tác FI, không thì về Tổng quan.
 */
export const resolveStartPage = (
  defaultTarget: string,
  prefs: Pick<UiPrefs, "startPage">,
  moduleKeys: readonly string[]
): string => {
  if (defaultTarget !== "/xuong") return defaultTarget;
  if (prefs.startPage === "fi" && !moduleKeys.includes("fi")) return defaultTarget;
  return START_PAGE_HREF[prefs.startPage];
};

/** Áp cài đặt lên thẻ <html>. Gọi ở trình duyệt. */
export const applyUiPrefsToDocument = (prefs: UiPrefs, pathname: string): void => {
  const root = document.documentElement;
  if (isUiPrefsRoute(pathname)) {
    root.dataset.fontScale = prefs.fontScale;
    root.dataset.motion = prefs.motion;
    root.dataset.sidebar = prefs.sidebar;
  } else {
    delete root.dataset.fontScale;
    delete root.dataset.motion;
    delete root.dataset.sidebar;
  }
};

export const readUiPrefs = (): UiPrefs => {
  if (typeof window === "undefined") return DEFAULT_UI_PREFS;
  try {
    return parseUiPrefs(window.localStorage.getItem(UI_PREFS_KEY));
  } catch {
    return DEFAULT_UI_PREFS;
  }
};

export const writeUiPrefs = (prefs: UiPrefs): void => {
  window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  applyUiPrefsToDocument(prefs, window.location.pathname);
  window.dispatchEvent(new Event(UI_PREFS_EVENT));
};

/** Script chạy trước khi vẽ trang để không nháy cỡ chữ/menu. Giữ ngắn, không phụ thuộc module. */
export const uiPrefsBootScript = `(function(){try{var p=location.pathname;if(!(p==="/xuong"||p.indexOf("/xuong/")===0)||p==="/xuong/bdtt"||p.indexOf("/xuong/bdtt/")===0)return;var r=JSON.parse(localStorage.getItem(${JSON.stringify(UI_PREFS_KEY)})||"{}")||{};var d=document.documentElement;if(r.fontScale==="lg"||r.fontScale==="xl")d.dataset.fontScale=r.fontScale;if(r.motion==="reduce")d.dataset.motion="reduce";if(r.sidebar==="collapsed")d.dataset.sidebar="collapsed";}catch(e){}})();`;
