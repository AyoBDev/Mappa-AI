import { type HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface StickerProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Degrees. Stickers are "always slightly rotated; never perfectly straight",
   * so 0 is not allowed. Brand range for cutouts is -3.5° to 7°.
   */
  rotate?: number;
}

/** White 14px border, radius-sticker, lifted with shadow-sticker. */
export function Sticker({ rotate = -2, className, style, ...props }: StickerProps) {
  const safeRotate = rotate === 0 ? -1 : rotate;
  return (
    <div
      className={cn(
        "overflow-hidden rounded-sticker border-14 border-white bg-mist shadow-sticker",
        className,
      )}
      style={{ transform: `rotate(${safeRotate}deg)`, ...style }}
      {...props}
    />
  );
}
