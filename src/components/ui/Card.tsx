import { type HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

/** UI-cutout cards: white cards on a mist ground, one lime hero card. */
const card = cva("rounded-card p-6", {
  variants: {
    tone: {
      white: "bg-white text-navy",
      hero: "bg-lime text-navy",
      mist: "bg-mist text-navy",
    },
  },
  defaultVariants: { tone: "white" },
});

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof card> {}

export function Card({ className, tone, ...props }: CardProps) {
  return <div className={cn(card({ tone }), className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("type-card-title", className)} {...props} />;
}

/** Slate is for captions on white or mist ONLY, never on lime. */
export function Caption({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("type-caption text-slate", className)} {...props} />;
}
