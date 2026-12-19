import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

/**
 * Contrast rules baked into the variants:
 *  - on lime  → navy text      (primary: navy fill + paper text)
 *  - on navy  → paper or lime  (accent: lime fill + navy text)
 */
export const button = cva(
  [
    "inline-flex items-center justify-center gap-2 rounded-pill font-ui font-semibold",
    "transition-transform duration-150 select-none cursor-pointer",
    "hover:-translate-y-0.5 active:translate-y-0",
    "disabled:pointer-events-none disabled:opacity-50",
  ],
  {
    variants: {
      variant: {
        primary: "bg-navy text-paper",
        accent: "bg-lime text-navy",
        secondary: "bg-white text-navy border-2 border-line",
        ghost: "bg-transparent text-navy hover:bg-navy/10",
        // End session only (founder design): the one button that uses the error colours.
        danger: "bg-error-soft text-error hover:bg-error hover:text-white",
      },
      size: {
        sm: "h-9 px-4 type-caption font-semibold",
        md: "h-11 px-6 type-body font-semibold",
        lg: "h-14 px-8 type-card-title",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(button({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
