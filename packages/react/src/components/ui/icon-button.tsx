import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  useHasTooltipProvider,
} from "./tooltip.tsx";

export const iconButtonVariants = cva(
  "tb-motion-interactive tb-press-sm inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        standard:
          "bg-transparent text-muted-foreground hover:bg-[var(--btn-ghost-hover)] hover:text-foreground",
        tonal:
          "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)] hover:bg-[var(--btn-tonal-hover)]",
        filled:
          "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)]",
        outlined:
          "border border-field bg-card text-foreground hover:border-border-strong hover:bg-[var(--btn-secondary-bg)]",
        destructive:
          "bg-[var(--btn-danger-bg)] text-[var(--btn-danger-fg)] hover:bg-[var(--btn-danger-hover)]",
      },
      size: {
        xs: "size-6 [&_svg]:size-3",
        sm: "size-7 [&_svg]:size-3.5",
        md: "size-8 [&_svg]:size-4",
        lg: "size-10 [&_svg]:size-4.5",
      },
    },
    defaultVariants: {
      variant: "standard",
      size: "md",
    },
  },
);

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label">,
    VariantProps<typeof iconButtonVariants> {
  ariaLabel: string;
  tooltip?: string;
  loading?: boolean;
  active?: boolean;
  /** Opt-in toggle semantics; when set, emits `aria-pressed={pressed}` cleanly in both states. */
  pressed?: boolean;
  touchTarget?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      ariaLabel,
      tooltip,
      loading = false,
      active = false,
      pressed,
      touchTarget = false,
      variant = "standard",
      size = "md",
      className,
      disabled,
      type = "button",
      title,
      children,
      ...props
    },
    ref,
  ) => {
    const hasProvider = useHasTooltipProvider();
    const isExpanded = props["aria-expanded"] === true || props["aria-expanded"] === "true";
    const showRadixTooltip = Boolean(tooltip) && !isExpanded;
    const isVisualActive = Boolean(active || pressed);
    const resolvedVariant =
      isVisualActive && variant === "standard" ? "tonal" : (variant ?? "standard");
    const isInactive = Boolean(disabled || loading);

    const btn = (
      <button
        {...props}
        ref={ref}
        data-slot="icon-button"
        data-variant={resolvedVariant}
        data-disabled={isInactive ? "true" : undefined}
        data-active={isVisualActive ? "true" : undefined}
        type={type}
        aria-label={ariaLabel}
        title={showRadixTooltip ? undefined : title}
        aria-pressed={pressed !== undefined ? pressed : props["aria-pressed"]}
        aria-busy={loading ? true : props["aria-busy"]}
        disabled={isInactive}
        className={cn(
          iconButtonVariants({ variant: resolvedVariant, size }),
          touchTarget && "tb-touch-target",
          className,
        )}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : children}
      </button>
    );

    if (!showRadixTooltip) return btn;

    const wrapped = (
      <Tooltip>
        <TooltipTrigger asChild>{btn}</TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    );

    return hasProvider ? wrapped : <TooltipProvider delayDuration={250}>{wrapped}</TooltipProvider>;
  },
);
IconButton.displayName = "IconButton";
