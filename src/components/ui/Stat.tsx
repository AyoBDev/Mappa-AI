import { type ReactNode } from "react";
import { Card, Caption, CardTitle } from "./Card";
import { cn } from "@/lib/cn";

interface StatProps {
  label: string;
  value: ReactNode;
  caption?: string;
  hero?: boolean;
  className?: string;
}

/** "Numbers tell the story": big Urbanist stat inside a cutout card. */
export function Stat({ label, value, caption, hero, className }: StatProps) {
  return (
    <Card tone={hero ? "hero" : "white"} className={cn("flex flex-col gap-3", className)}>
      <CardTitle>{label}</CardTitle>
      <p className="type-stat">{value}</p>
      {caption && (
        // Slate on lime is forbidden: hero cards fall back to navy.
        <Caption className={hero ? "text-navy" : undefined}>{caption}</Caption>
      )}
    </Card>
  );
}
