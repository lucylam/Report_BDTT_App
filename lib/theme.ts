export type Theme = "light" | "dark";
/** Lựa chọn của người dùng: sáng, tối hoặc theo cài đặt của máy. */
export type ThemePreference = Theme | "system";

export const THEME_COOKIE_NAME = "bdtt-theme";
export const THEME_CHANGE_EVENT = "bdtt-theme-change";

export const isTheme = (value: string | undefined): value is Theme =>
  value === "light" || value === "dark";

export const isThemePreference = (value: string | null | undefined): value is ThemePreference =>
  value === "light" || value === "dark" || value === "system";

const systemTheme = (): Theme =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/** Đọc lựa chọn đã lưu trên máy (mặc định: sáng, như trước). */
export const readThemePreference = (): ThemePreference => {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem(THEME_COOKIE_NAME);
  return isThemePreference(saved) ? saved : document.documentElement.classList.contains("dark") ? "dark" : "light";
};

export const resolveThemePreference = (preference: ThemePreference): Theme =>
  preference === "system" ? systemTheme() : preference;

/** Lưu và áp lựa chọn sáng/tối/theo máy. Cookie luôn giữ giá trị đã quy ra (light/dark). */
export const setThemePreference = (preference: ThemePreference): void => {
  const theme = resolveThemePreference(preference);
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
  window.localStorage.setItem(THEME_COOKIE_NAME, preference);
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
};
