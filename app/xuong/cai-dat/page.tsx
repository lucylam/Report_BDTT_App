"use client";

import { useEffect, useId, useState } from "react";
import { Button, Icon } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useUiPrefs } from "@/hooks/useUiPrefs";
import {
  readThemePreference,
  setThemePreference,
  THEME_CHANGE_EVENT,
  type ThemePreference
} from "@/lib/theme";
import { cn } from "@/lib/ui";
import {
  DEFAULT_UI_PREFS,
  type FontScalePref,
  type MotionPref,
  type SidebarPref,
  type StartPagePref
} from "@/lib/uiPrefs";

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly hint?: string;
}

/** Nhóm lựa chọn dạng nút bấm, dùng radio thật để đi được bằng phím mũi tên. */
const ChoiceGroup = <T extends string,>({
  legend,
  description,
  options,
  value,
  onChange,
  className
}: {
  readonly className?: string;
  readonly legend: string;
  readonly description: string;
  readonly options: readonly Option<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}): React.ReactElement => {
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-2.5 border-t border-[var(--v10-card-outer-ring)] pt-4 first:border-t-0 first:pt-0", className)}>
      <legend className="contents">
        <span className="text-[1rem] font-bold text-[var(--foreground)]">{legend}</span>
      </legend>
      <p className="-mt-1 text-[0.875rem] text-[var(--text-muted)]">{description}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              className={cn(
                "relative inline-flex min-h-11 cursor-pointer flex-col justify-center rounded-xl border px-4 py-2 text-[0.9375rem] font-semibold transition-colors",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--v10-emerald)]",
                checked
                  ? "border-[var(--v10-emerald)] bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]"
                  : "border-[var(--line)] bg-[var(--v10-card)] text-[var(--foreground)] hover:border-[var(--v10-emerald)]"
              )}
              key={option.value}
            >
              <input
                checked={checked}
                className="sr-only"
                name={name}
                onChange={() => onChange(option.value)}
                type="radio"
                value={option.value}
              />
              <span className="inline-flex items-center gap-1.5">
                {checked ? <Icon className="h-4 w-4 shrink-0" name="check" strokeWidth={2.4} /> : null}
                {option.label}
              </span>
              {option.hint ? (
                <span className="text-[0.75rem] font-medium text-[var(--text-muted)]">{option.hint}</span>
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};

const THEME_OPTIONS: readonly Option<ThemePreference>[] = [
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
  { value: "system", label: "Theo máy", hint: "Tự đổi theo điện thoại/máy tính" }
];

const FONT_OPTIONS: readonly Option<FontScalePref>[] = [
  { value: "md", label: "Vừa", hint: "Mặc định" },
  { value: "lg", label: "Lớn" },
  { value: "xl", label: "Rất lớn" }
];

const MOTION_OPTIONS: readonly Option<MotionPref>[] = [
  { value: "system", label: "Theo máy" },
  { value: "reduce", label: "Giảm tối đa", hint: "Tắt hiệu ứng trượt, mờ dần" }
];

const SIDEBAR_OPTIONS: readonly Option<SidebarPref>[] = [
  { value: "expanded", label: "Mở đầy đủ" },
  { value: "collapsed", label: "Thu gọn", hint: "Chỉ còn biểu tượng" }
];

const useThemePreference = (): readonly [ThemePreference, (value: ThemePreference) => void] => {
  const [theme, setTheme] = useState<ThemePreference>("light");
  useEffect(() => {
    const sync = (): void => setTheme(readThemePreference());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [theme, setThemePreference] as const;
};

const XuongSettingsPage = (): React.ReactElement => {
  const [prefs, updatePrefs] = useUiPrefs();
  const [theme, setTheme] = useThemePreference();

  const resetAll = (): void => {
    setTheme("light");
    updatePrefs(DEFAULT_UI_PREFS);
  };

  return (
    <XuongShell
      description="Chỉnh giao diện cho vừa mắt. Cài đặt lưu trên máy này, đổi là áp dụng ngay."
      title="Cài đặt giao diện"
    >
      {(_me, modules) => {
        const startOptions: Option<StartPagePref>[] = [
          { value: "home", label: "Tổng quan" },
          { value: "leave", label: "Kế hoạch làm việc" },
          { value: "weekly", label: "Báo cáo tuần" },
          ...(modules.some((module) => module.key === "fi")
            ? [{ value: "fi" as const, label: "Sáng kiến FI" }]
            : [])
        ];
        const startValue = startOptions.some((option) => option.value === prefs.startPage)
          ? prefs.startPage
          : "home";

        return (
          <div className="flex max-w-3xl flex-col gap-5">
            <section className="v10-card flex flex-col gap-4 p-4 sm:p-5">
              <h2 className="text-[0.8125rem] font-bold uppercase tracking-[0.04em] text-[var(--text-soft)]">Hiển thị</h2>
              <ChoiceGroup
                description="Áp cho toàn bộ trang web, kể cả BDTT."
                legend="Giao diện"
                onChange={setTheme}
                options={THEME_OPTIONS}
                value={theme}
              />
              <ChoiceGroup
                description="Áp cho các trang Cổng Xưởng."
                legend="Cỡ chữ"
                onChange={(value) => updatePrefs({ fontScale: value })}
                options={FONT_OPTIONS}
                value={prefs.fontScale}
              />
              <p className="rounded-xl border border-dashed border-[var(--line)] px-4 py-3 text-[0.9375rem] text-[var(--foreground)]">
                Chữ xem thử: Kế hoạch làm việc tháng 12, Đội TB Đo lường.
              </p>
              <ChoiceGroup
                description="Giảm hiệu ứng chuyển cảnh cho đỡ chóng mặt hoặc máy chạy nhẹ hơn."
                legend="Chuyển động"
                onChange={(value) => updatePrefs({ motion: value })}
                options={MOTION_OPTIONS}
                value={prefs.motion}
              />
            </section>

            <section className="v10-card flex flex-col gap-4 p-4 sm:p-5">
              <h2 className="text-[0.8125rem] font-bold uppercase tracking-[0.04em] text-[var(--text-soft)]">Điều hướng</h2>
              <ChoiceGroup
                className="hidden lg:flex"
                description="Chỉ có trên máy tính. Thu gọn để bảng rộng hơn."
                legend="Menu bên trái"
                onChange={(value) => updatePrefs({ sidebar: value })}
                options={SIDEBAR_OPTIONS}
                value={prefs.sidebar}
              />
              <ChoiceGroup
                description="Trang mở ra ngay sau khi đăng nhập."
                legend="Trang mở đầu"
                onChange={(value) => updatePrefs({ startPage: value })}
                options={startOptions}
                value={startValue}
              />
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={resetAll} variant="secondary">
                Về mặc định
              </Button>
              <p className="text-[0.8125rem] text-[var(--text-muted)]">
                Cài đặt chỉ lưu trên trình duyệt này; đổi sang máy khác cần chỉnh lại.
              </p>
            </div>
          </div>
        );
      }}
    </XuongShell>
  );
};

export default XuongSettingsPage;
