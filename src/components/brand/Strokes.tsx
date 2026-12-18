import { type SVGProps } from "react";

/**
 * Hand-drawn navy strokes. Round caps, 4–16px weight.
 * Arrows, underlines and bursts ONLY; never used as icons.
 */
const base: SVGProps<SVGSVGElement> = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

/** Two strokes, the second shorter and inset. */
export function Underline({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 400 40" className={`text-navy ${className ?? ""}`} {...base} {...props}>
      <path d="M6 12 C90 4, 220 18, 394 8" strokeWidth={8} />
      <path d="M60 32 C140 26, 230 34, 330 28" strokeWidth={6} />
    </svg>
  );
}

/** Starts with a dot, loops once, points down. */
export function CurlyArrow({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 160 200" className={`text-navy ${className ?? ""}`} {...base} {...props}>
      <circle cx="12" cy="14" r="7" fill="currentColor" stroke="none" />
      <path d="M20 16 C90 6, 150 40, 110 80 C75 112, 40 70, 80 58 C125 46, 130 120, 112 170" strokeWidth={6} />
      <path d="M92 150 L112 176 L134 150" strokeWidth={6} />
    </svg>
  );
}

/** Three thick strokes radiating from a point (bottom-left origin). */
export function Burst({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" className={`text-navy ${className ?? ""}`} {...base} {...props}>
      <path d="M14 70 L8 22" strokeWidth={12} />
      <path d="M38 52 L66 12" strokeWidth={12} />
      <path d="M60 78 L110 62" strokeWidth={12} />
    </svg>
  );
}

/** Five thick paper strokes for the top-right corner. */
export function Crosshatch({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 140 140" className={`text-paper ${className ?? ""}`} {...base} {...props}>
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${20 + i * 24} 126 L${56 + i * 24} 14`} strokeWidth={14} />
      ))}
    </svg>
  );
}
