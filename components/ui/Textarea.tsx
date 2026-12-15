import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/ui";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = ({
  className,
  ...props
}: TextareaProps): React.ReactElement => {
  return (
    <textarea
      className={cn(
        "v10-textarea min-h-24 w-full resize-y px-3.5 py-2.5 text-[13.5px] font-normal leading-relaxed placeholder:text-[var(--text-soft)]",
        className
      )}
      {...props}
    />
  );
};
