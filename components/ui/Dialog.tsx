"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/ui";

interface DialogProps {
  readonly title: string;
  readonly eyebrow?: string;
  readonly eyebrowTone?: "primary" | "danger";
  readonly description?: string;
  readonly onClose: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}

export const Dialog = ({
  title,
  eyebrow,
  eyebrowTone = "primary",
  description,
  onClose,
  className,
  children
}: DialogProps): React.ReactElement | null => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialogNode = dialogRef.current;
    const focusableSelector = [
      "button:not([disabled])",
      "a[href]",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      "[tabindex]:not([tabindex='-1'])"
    ].join(",");
    const initialFocus = dialogNode?.querySelector<HTMLElement>(focusableSelector);
    (initialFocus ?? dialogNode)?.focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogNode) return;
      const focusable = Array.from(
        dialogNode.querySelectorAll<HTMLElement>(focusableSelector)
      ).filter((element) => !element.hidden);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogNode.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  const dialog = (
    <div
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className="fixed inset-0 z-[1000] flex items-end overflow-y-auto bg-[#091811]/45 p-0 backdrop-blur-md sm:items-center sm:justify-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={cn(
          "v10-dialog bottom-sheet max-h-[calc(100dvh-var(--safe-top))] w-full overflow-y-auto px-4 pb-[max(1rem,var(--safe-bottom))] pt-5 sm:max-w-lg sm:rounded-2xl sm:p-6",
          className
        )}
      >
        {eyebrow ? (
          <p
            className={cn(
              "text-[11.5px] font-semibold uppercase tracking-[0.06em]",
              eyebrowTone === "danger"
                ? "text-[var(--danger)]"
                : "text-[var(--primary-strong)]"
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1.5 text-[18px] font-semibold leading-tight" id={titleId}>{title}</h2>
        {description ? (
          <p className="mt-1.5 text-[13.5px] font-normal leading-5 text-[var(--text-muted)]" id={descriptionId}>
            {description}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(dialog, document.body);
};
