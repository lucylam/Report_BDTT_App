import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/ui";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "md" | "sm";

const variantClass: Record<ButtonVariant, string> = {
  primary:
    "bg-[linear-gradient(135deg,#1b805c_0%,#14684a_100%)] text-white shadow-[0_6px_16px_-6px_rgba(20,104,74,0.48),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-105",
  secondary:
    "border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--foreground)] backdrop-blur-md hover:border-[var(--v10-card-hover-border)] hover:bg-[var(--v10-card-solid)]",
  danger:
    "bg-[var(--danger)] text-[var(--on-danger)] shadow-[var(--shadow-soft-sm)] hover:bg-[var(--danger-strong)]",
  ghost:
    "text-[var(--text-muted)] hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--foreground)]"
};

const sizeClass: Record<ButtonSize, string> = {
  md: "min-h-10 px-4 text-[13.5px]",
  sm: "min-h-8 px-3 text-[12.5px]"
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly full?: boolean;
}

export const Button = ({
  variant = "primary",
  size = "md",
  full = false,
  className,
  type = "button",
  ...props
}: ButtonProps): React.ReactElement => {
  return (
    <button
      className={cn(
        "focus-ring pressable inline-flex max-w-full min-w-0 items-center justify-center gap-2 rounded-[var(--radius-field)] text-center font-semibold leading-tight whitespace-normal [overflow-wrap:anywhere] disabled:pointer-events-none disabled:cursor-not-allowed disabled:border disabled:border-[var(--v10-card-outer-ring)] disabled:bg-[var(--surface-muted)] disabled:bg-none disabled:text-[var(--text-muted)] disabled:shadow-none disabled:hover:brightness-100",
        variantClass[variant],
        sizeClass[size],
        full && "w-full",
        className
      )}
      type={type}
      {...props}
    />
  );
};
