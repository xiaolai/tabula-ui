import { cn } from "../../lib/utils.ts";

export type StatusTone = "ready" | "starting" | "stopped" | "error";

export interface StatusDotProps {
  tone: StatusTone;
  label?: string;
  pulse?: boolean;
  className?: string;
}

const DOT_TONE_CLASS: Record<StatusTone, string> = {
  ready: "bg-status-ready",
  starting: "bg-status-starting",
  stopped: "bg-status-stopped",
  error: "bg-status-error",
};

/**
 * Quiet dot + label status indicator (zero outer pill border or card chrome).
 */
export function StatusDot({ tone, label, pulse, className }: StatusDotProps) {
  const shouldPulse = pulse ?? tone === "starting";
  return (
    <span
      data-slot="status-dot"
      data-status-tone={tone}
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-foreground", className)}
    >
      <span
        aria-hidden="true"
        data-status-dot="true"
        className={cn("size-1.5 shrink-0 rounded-full", DOT_TONE_CLASS[tone], shouldPulse && "animate-pulse")}
      />
      {label ? <span>{label}</span> : null}
    </span>
  );
}
