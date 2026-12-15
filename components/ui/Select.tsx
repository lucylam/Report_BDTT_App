import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/ui";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = ({
  className,
  children,
  ...props
}: SelectProps): React.ReactElement => {
  return (
    <select
      className={cn(
        "v10-select focus-ring min-h-10 w-full px-3 text-[13.5px] font-medium",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
};
