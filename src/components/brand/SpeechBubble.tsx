import { type HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Paper speech-bubble sticker. Conversational, sentence case. Max one per post. */
export function SpeechBubble({ className, style, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "type-bubble-title relative inline-block rounded-sticker border-8 border-white bg-paper px-6 py-4 text-navy shadow-bubble",
        className,
      )}
      style={{ transform: "rotate(3deg)", ...style }}
      {...props}
    >
      {children}
    </div>
  );
}
