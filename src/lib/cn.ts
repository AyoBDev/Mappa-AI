import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge needs to know our custom type roles / tokens,
 * otherwise `type-body` and `type-caption` wouldn't override each other.
 */
const twMerge = extendTailwindMerge<"type-role">({
  extend: {
    classGroups: {
      "type-role": [
        {
          type: [
            "headline",
            "headline-landscape",
            "band",
            "byline",
            "bubble-title",
            "bubble-body",
            "stat",
            "greeting",
            "card-title",
            "body",
            "caption",
          ],
        },
      ],
      rounded: [{ rounded: ["sm", "card", "sticker", "pill"] }],
      shadow: [{ shadow: ["sticker", "bubble"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
