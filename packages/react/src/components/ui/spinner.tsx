import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";

export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  variant?: "spinner" | "dots";
  label?: string;
  ariaLabel?: string;
  className?: string;
}

export type LoaderProps = SpinnerProps;

const SPINNER_SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "size-3.5",
  md: "size-5",
  lg: "size-7",
};

export function Spinner({
  size = "md",
  variant = "spinner",
  label,
  ariaLabel = "Loading...",
  className,
}: SpinnerProps) {
  return (
    <span
      data-slot="spinner"
      role="status"
      aria-live="polite"
      data-testid="ai-loader"
      className={cn("inline-flex items-center gap-2 text-xs text-muted-foreground", className)}
    >
      {variant === "dots" ? (
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
          <span className="size-1.5 animate-pulse rounded-full bg-primary/70" />
          <span className="size-1.5 animate-pulse rounded-full bg-primary/45" />
        </span>
      ) : (
        <Loader2 className={cn("animate-spin text-primary", SPINNER_SIZES[size])} aria-hidden="true" />
      )}
      {label ? (
        <span>{label}</span>
      ) : (
        <span className="sr-only tb-reduced-motion-label">{ariaLabel}</span>
      )}
    </span>
  );
}

/** Canonical AI Elements alias for Spinner. */
export const Loader = Spinner;
