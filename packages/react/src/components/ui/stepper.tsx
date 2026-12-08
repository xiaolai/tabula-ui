import * as React from "react";
import { AlertCircle, Check } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";

export type StepStatus = "completed" | "active" | "upcoming" | "error";

export interface StepItem {
  id: string;
  title: string;
  description?: string;
  status?: StepStatus;
  disabled?: boolean;
}

export interface StepperProps {
  steps: readonly StepItem[];
  /** Zero-based index of the current active step (used when individual step.status is omitted). */
  activeStep?: number;
  orientation?: "horizontal" | "vertical";
  onStepChange?: (index: number, step: StepItem) => void;
  ariaLabel?: string;
  className?: string;
}

function resolveStepStatus(step: StepItem, idx: number, activeStep: number): StepStatus {
  if (step.status) return step.status;
  if (idx < activeStep) return "completed";
  if (idx === activeStep) return "active";
  return "upcoming";
}

export function Stepper({
  steps,
  activeStep = 0,
  orientation = "horizontal",
  onStepChange,
  ariaLabel,
  className,
}: StepperProps) {
  const messages = useTabulaMessages();
  const isVertical = orientation === "vertical";

  return (
    <nav
      data-slot="stepper"
      aria-label={ariaLabel ?? messages.stepperNav}
      className={cn("w-full min-w-0", className)}
    >
      <ol
        className={cn(
          "m-0 flex list-none p-0",
          isVertical ? "flex-col gap-3" : "flex-wrap items-start gap-2 sm:flex-nowrap",
        )}
      >
        {steps.map((step, idx) => {
          const status = resolveStepStatus(step, idx, activeStep);
          const isLast = idx === steps.length - 1;
          const isInteractive = Boolean(onStepChange) && !step.disabled;

          const indicator = (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tb-tabular transition-colors",
                status === "completed" &&
                  "border-primary bg-primary text-primary-foreground",
                status === "active" &&
                  "border-primary bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]",
                status === "error" &&
                  "border-destructive bg-danger-soft text-danger-fg",
                status === "upcoming" &&
                  "border-border-strong bg-card text-muted-foreground",
              )}
            >
              {status === "completed" ? (
                <Check className="size-3.5" strokeWidth={2.5} />
              ) : status === "error" ? (
                <AlertCircle className="size-3.5" />
              ) : (
                idx + 1
              )}
            </span>
          );

          const statusAnnouncement =
            typeof messages.stepStatus === "function"
              ? messages.stepStatus(idx + 1, steps.length, status)
              : `Step ${idx + 1} of ${steps.length} (${status})`;

          const labelBlock = (
            <span className="flex min-w-0 flex-col gap-0.5 text-start">
              <span className="sr-only">{statusAnnouncement}: </span>
              <span
                className={cn(
                  "text-sm font-medium leading-tight",
                  status === "upcoming" ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {step.title}
              </span>
              {step.description ? (
                <span className="text-xs leading-snug text-muted-foreground">
                  {step.description}
                </span>
              ) : null}
            </span>
          );

          return (
            <li
              key={step.id}
              data-slot="stepper-item"
              data-status={status}
              className={cn(
                "flex min-w-0",
                isVertical ? "items-start gap-3" : "flex-1 items-center gap-2",
              )}
            >
              {isInteractive ? (
                <button
                  type="button"
                  data-slot="stepper-trigger"
                  aria-current={status === "active" ? "step" : undefined}
                  disabled={step.disabled}
                  onClick={() => onStepChange?.(idx, step)}
                  className="tb-motion-interactive flex min-w-0 cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] p-1 text-start hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {indicator}
                  {labelBlock}
                </button>
              ) : (
                <div
                  aria-current={status === "active" ? "step" : undefined}
                  className="flex min-w-0 items-center gap-2.5 p-1"
                >
                  {indicator}
                  {labelBlock}
                </div>
              )}

              {!isLast && !isVertical ? (
                <div
                  aria-hidden="true"
                  className={cn(
                    "hidden h-px flex-1 sm:block",
                    status === "completed" ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
