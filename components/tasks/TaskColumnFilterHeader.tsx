"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui";
import {
  normalizeTaskColumnSearch,
  type TaskColumnFilterOption
} from "@/components/tasks/taskColumnFilters";

interface TaskColumnFilterHeaderProps {
  readonly label: string;
  readonly options: readonly TaskColumnFilterOption[];
  readonly selectedValues: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly align?: "left" | "center";
}

interface PopupPosition {
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

export const TaskColumnFilterHeader = ({
  label,
  options,
  selectedValues,
  onChange,
  align = "left"
}: TaskColumnFilterHeaderProps): React.ReactElement => {
  const popupId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [draftValues, setDraftValues] = useState<ReadonlySet<string>>(() => new Set());
  const [position, setPosition] = useState<PopupPosition>({ left: 8, top: 8, width: 288 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const active = selectedValues.length > 0;
  const normalizedSearch = normalizeTaskColumnSearch(search);
  const visibleOptions = useMemo(
    () => options.filter((option) =>
      normalizeTaskColumnSearch(option.label).includes(normalizedSearch)
    ),
    [normalizedSearch, options]
  );
  const allVisibleSelected = visibleOptions.length > 0 &&
    visibleOptions.every((option) => draftValues.has(option.value));

  const closePopup = useCallback((restoreFocus = false): void => {
    setIsOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const openPopup = (): void => {
    setSearch("");
    setDraftValues(new Set(active ? selectedValues : options.map((option) => option.value)));
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = (): void => {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const gutter = 8;
      const gap = 6;
      const width = Math.min(288, window.innerWidth - gutter * 2);
      const popupHeight = Math.min(420, window.innerHeight - gutter * 2);
      const triggerRect = trigger.getBoundingClientRect();
      const fitsBelow = triggerRect.bottom + gap + popupHeight <= window.innerHeight - gutter;
      const top = fitsBelow
        ? triggerRect.bottom + gap
        : Math.max(gutter, triggerRect.top - popupHeight - gap);
      const left = Math.min(
        Math.max(gutter, triggerRect.left),
        window.innerWidth - width - gutter
      );

      setPosition({ left, top, width });
    };

    const animationFrameId = window.requestAnimationFrame(() => {
      updatePosition();
      searchRef.current?.focus();
    });
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!popupRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        closePopup();
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") closePopup(true);
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closePopup, isOpen]);

  const toggleOption = (value: string): void => {
    setDraftValues((current) => {
      const next = new Set(current);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const updateSearch = (value: string): void => {
    setSearch(value);
    const normalizedValue = normalizeTaskColumnSearch(value);
    if (!normalizedValue) {
      setDraftValues(new Set(active ? selectedValues : options.map((option) => option.value)));
      return;
    }
    setDraftValues(new Set(
      options
        .filter((option) =>
          normalizeTaskColumnSearch(option.label).includes(normalizedValue)
        )
        .map((option) => option.value)
    ));
  };

  const toggleVisibleOptions = (): void => {
    setDraftValues((current) => {
      const next = new Set(current);
      visibleOptions.forEach((option) => {
        if (allVisibleSelected) next.delete(option.value);
        else next.add(option.value);
      });
      return next;
    });
  };

  const applyFilter = (): void => {
    if (draftValues.size === 0) return;
    const values = options
      .map((option) => option.value)
      .filter((value) => draftValues.has(value));
    onChange(values.length === options.length ? [] : values);
    closePopup(true);
  };

  const clearFilter = (): void => {
    onChange([]);
    closePopup(true);
  };

  return (
    <>
      <button
        aria-controls={isOpen ? popupId : undefined}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Lọc cột ${label}${active ? `, đang chọn ${selectedValues.length} giá trị` : ""}`}
        className={`focus-ring group inline-flex min-h-8 w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 font-semibold uppercase hover:bg-[var(--surface-muted)] hover:text-[var(--primary-strong)] ${
          align === "center" ? "justify-center text-center" : "justify-between text-left"
        } ${active ? "text-[var(--primary-strong)]" : "text-[var(--text-soft)]"}`}
        onClick={() => isOpen ? closePopup() : openPopup()}
        ref={triggerRef}
        type="button"
      >
        <span className="min-w-0 break-words">{label}</span>
        <span className="relative shrink-0">
          <Icon className="h-3.5 w-3.5" name="filter" strokeWidth={active ? 2.6 : 2} />
          {active ? (
            <span className="absolute -right-2.5 -top-2.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary-strong)] px-1 text-[9px] font-bold leading-none text-[var(--primary-contrast)]">
              {selectedValues.length}
            </span>
          ) : null}
        </span>
      </button>

      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-label={`Lọc cột ${label}`}
              aria-modal="false"
              className="fixed z-[1100] flex max-h-[min(420px,calc(100dvh-16px))] flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-strong)] bg-[var(--surface)] text-left normal-case text-[var(--foreground)] shadow-[var(--shadow-float)]"
              id={popupId}
              ref={popupRef}
              role="dialog"
              style={position}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
                <p className="min-w-0 break-words text-sm font-semibold">Lọc {label}</p>
                <button
                  aria-label="Đóng bộ lọc"
                  className="focus-ring pressable inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  onClick={() => closePopup(true)}
                  type="button"
                >
                  <Icon className="h-4 w-4" name="close" />
                </button>
              </div>

              <div className="border-b border-[var(--line)] p-2.5">
                <label className="relative block">
                  <span className="sr-only">Tìm trong cột {label}</span>
                  <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" name="search" />
                  <input
                    autoComplete="off"
                    className="focus-ring min-h-10 w-full rounded-[var(--radius-field)] border border-[var(--border-strong)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--foreground)] placeholder:text-[var(--text-soft)]"
                    onChange={(event) => updateSearch(event.target.value)}
                    placeholder="Nhập nội dung lọc..."
                    ref={searchRef}
                    type="search"
                    value={search}
                  />
                </label>
              </div>

              <div className="border-b border-[var(--line)] px-3 py-2">
                <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input
                    checked={allVisibleSelected}
                    className="h-4 w-4 accent-[var(--primary)]"
                    disabled={visibleOptions.length === 0}
                    onChange={toggleVisibleOptions}
                    type="checkbox"
                  />
                  <span>Chọn tất cả kết quả</span>
                </label>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {visibleOptions.length > 0 ? visibleOptions.map((option) => (
                  <label
                    className="flex min-h-10 cursor-pointer items-start gap-2 rounded px-2 py-2 text-sm hover:bg-[var(--surface-muted)]"
                    key={option.value}
                  >
                    <input
                      checked={draftValues.has(option.value)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
                      onChange={() => toggleOption(option.value)}
                      type="checkbox"
                    />
                    <span className="min-w-0 break-words">{option.label}</span>
                  </label>
                )) : (
                  <p className="px-2 py-5 text-center text-sm text-[var(--text-muted)]">
                    Không có giá trị phù hợp
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] p-2.5">
                <button
                  className="focus-ring pressable min-h-10 rounded-[var(--radius-field)] px-3 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  onClick={clearFilter}
                  type="button"
                >
                  Xóa lọc
                </button>
                <button
                  className="focus-ring pressable min-h-10 rounded-[var(--radius-field)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-[var(--primary-contrast)] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={draftValues.size === 0}
                  onClick={applyFilter}
                  type="button"
                >
                  Áp dụng
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
};
