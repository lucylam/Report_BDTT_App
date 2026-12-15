import type { ReactNode } from "react";
import { cn } from "@/lib/ui";

interface FieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

export const Field = ({
  label,
  hint,
  error,
  className,
  children
}: FieldProps): React.ReactElement => {
  return (
    <label className={cn("block", className)}>
      <span className="text-[13px] font-medium text-[var(--text-muted)]">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint ? (
        <p className="mt-1.5 text-[12px] font-normal text-[var(--text-soft)]">{hint}</p>
      ) : null}
      {error ? (
        <p aria-live="polite" className="mt-1.5 text-[12px] font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </label>
  );
};
