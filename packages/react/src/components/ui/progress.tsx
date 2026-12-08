import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "../../lib/utils.ts";

export interface ProgressBarProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  value?: number | null;
  indeterminate?: boolean;
  label?: string;
  showValue?: boolean;
}

export const ProgressBar = React.forwardRef<
  React.ComponentRef<typeof ProgressPrimitive.Root>,
  ProgressBarProps
>(({ className, value = 0, max = 100, indeterminate = false, label, showValue = false, ...props }, ref) => {
  const safeMax = typeof max === "number" && Number.isFinite(max) && max > 0 ? max : 100;
  const clampedValue = Math.min(safeMax, Math.max(0, value ?? 0));
  const pct = (clampedValue / safeMax) * 100;

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-1.5", className)}>
      {label || showValue ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label ? <span className="font-medium text-foreground">{label}</span> : <span />}
          {showValue && !indeterminate ? (
            <span className="font-mono text-muted-foreground tb-tabular">{Math.round(pct)}%</span>
          ) : null}
        </div>
      ) : null}
      <ProgressPrimitive.Root
        ref={ref}
        data-slot="progress"
        value={indeterminate ? null : clampedValue}
        max={safeMax}
        aria-label={props["aria-label"] ?? label ?? "Progress"}
        className="relative h-2 w-full overflow-hidden rounded-full bg-muted"
        {...props}
      >
        <ProgressPrimitive.Indicator
          data-slot="progress-indicator"
          className={cn(
            "h-full rounded-full bg-primary transition-[width] duration-150",
            indeterminate && "tb-progress-indeterminate",
          )}
          style={indeterminate ? undefined : { width: `${pct}%` }}
        />
      </ProgressPrimitive.Root>
    </div>
  );
});
ProgressBar.displayName = "ProgressBar";
