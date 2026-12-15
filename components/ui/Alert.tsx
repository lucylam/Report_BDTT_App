import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/ui";

export type AlertTone = "danger" | "warning" | "success" | "info";

const toneClass: Record<AlertTone, string> = {
  danger: "border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/45 dark:text-rose-200",
  warning: "border-amber-500/30 bg-amber-500/[0.09] text-amber-800 dark:border-amber-400/30 dark:bg-amber-950/45 dark:text-amber-200",
  success: "border-emerald-500/30 bg-emerald-500/[0.09] text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-950/45 dark:text-emerald-200",
  info: "border-sky-500/30 bg-sky-500/[0.08] text-sky-800 dark:border-sky-400/30 dark:bg-sky-950/45 dark:text-sky-200"
};

const toneIcon: Record<AlertTone, IconName> = {
  danger: "alert",
  warning: "alert",
  success: "check",
  info: "info"
};

interface AlertProps {
  readonly tone?: AlertTone;
  readonly className?: string;
  readonly children: ReactNode;
}

export const Alert = ({
  tone = "danger",
  className,
  children
}: AlertProps): React.ReactElement => {
  return (
    <div
      aria-live="polite"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium leading-5 backdrop-blur-md",
        toneClass[tone],
        className
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" name={toneIcon[tone]} strokeWidth={1.9} />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
};
