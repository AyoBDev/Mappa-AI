import { type HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Navy block, paper text, rotated -1.5°. Max one per post. */
export function Band({ className, style, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("type-band inline-block bg-navy px-6 py-3 text-paper", className)}
      style={{ transform: "rotate(-1.5deg)", ...style }}
      {...props}
    >
      {children}
    </div>
  );
}
