import { forwardRef, useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, className, id, ...props }, ref) => {
    const auto = useId();
    const inputId = id ?? auto;
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="type-card-title text-navy">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "type-body h-12 rounded-sm border-2 border-line bg-white px-4 text-navy",
            "placeholder:text-slate focus:border-navy",
            className,
          )}
          {...props}
        />
        {hint && <p className="type-caption text-slate">{hint}</p>}
      </div>
    );
  },
);
Input.displayName = "Input";
