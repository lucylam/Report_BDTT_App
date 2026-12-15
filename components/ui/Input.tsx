import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/ui";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly trailing?: ReactNode;
}

export const Input = ({
  trailing,
  className,
  ...props
}: InputProps): React.ReactElement => {
  if (trailing) {
    return (
      <div className={cn("v10-input v10-input-group flex min-h-10 items-center", className)}>
        <input
          className="min-h-10 min-w-0 flex-1 rounded-l-[var(--radius-field)] border-0 bg-transparent px-3.5 text-[13.5px] font-medium placeholder:text-[var(--text-soft)] focus:outline-none"
          {...props}
        />
        {trailing}
      </div>
    );
  }
  return (
    <input
      className={cn(
        "v10-input min-h-10 w-full px-3.5 text-[13.5px] font-medium placeholder:text-[var(--text-soft)]",
        className
      )}
      {...props}
    />
  );
};
