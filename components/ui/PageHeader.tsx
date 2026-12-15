import type { ReactNode } from "react";
import { cn } from "@/lib/ui";

interface PageHeaderProps {
  readonly eyebrow?: string;
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  readonly className?: string;
  readonly mobileCompact?: boolean;
}

export const PageHeader = ({
  eyebrow,
  title,
  description,
  actions,
  className,
  mobileCompact = true
}: PageHeaderProps): React.ReactElement => {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center",
        mobileCompact ? "gap-2 lg:gap-3" : "gap-3",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--primary-strong)] [overflow-wrap:anywhere]">
            {eyebrow}
          </p>
        ) : null}
        <h1
          className={cn(
            "max-w-full text-balance break-words font-bold leading-tight tracking-[-0.02em] text-[var(--foreground)]",
            mobileCompact ? "text-xl lg:mt-0.5 lg:text-[24px]" : "mt-0.5 text-[22px] lg:text-[26px]"
          )}
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-1 break-words text-[13.5px] font-normal leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
};
