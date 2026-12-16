"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui";
import {
  readThemePreference,
  setThemePreference,
  THEME_CHANGE_EVENT,
  type Theme
} from "@/lib/theme";
import { cn } from "@/lib/ui";

interface ThemeToggleProps {
  readonly initialTheme?: Theme;
  readonly className?: string;
}

const getClientTheme = (): Theme =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";

const subscribeTheme = (onStoreChange: () => void): (() => void) => {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
};

/** Khi chọn "Theo máy", đổi theo máy ngay lúc người dùng đổi sáng/tối của hệ điều hành. */
const useFollowSystemTheme = (): void => {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => {
      if (readThemePreference() === "system") setThemePreference("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
};

export const ThemeToggle = ({
  initialTheme = "light",
  className
}: ThemeToggleProps): React.ReactElement => {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientTheme,
    () => initialTheme
  );
  useFollowSystemTheme();

  const nextTheme = theme === "dark" ? "light" : "dark";
  const handleToggle = (): void => {
    setThemePreference(nextTheme);
  };

  return (
    <button
      aria-label={
        theme === "dark"
          ? "Chuyển sang giao diện sáng"
          : "Chuyển sang giao diện tối"
      }
      className={cn("focus-ring icon-button", className)}
      onClick={handleToggle}
      title={theme === "dark" ? "Giao diện sáng" : "Giao diện tối"}
      type="button"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
};
