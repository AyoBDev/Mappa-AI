import { Link, type LinkProps } from "react-router-dom";
import type { VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";
import { button } from "./Button";

export interface LinkButtonProps extends LinkProps, VariantProps<typeof button> {}

/** A router link that looks like a Button, so a screen change goes through the router and stays a real link. */
export function LinkButton({ className, variant = "secondary", size, ...props }: LinkButtonProps) {
  return <Link className={cn(button({ variant, size }), className)} {...props} />;
}
