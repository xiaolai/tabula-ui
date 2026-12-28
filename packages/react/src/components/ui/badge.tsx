import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils.ts";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 px-2.5 py-0.5 text-xs leading-tight font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        tonal: "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]",
        secondary: "bg-surface-subtle text-secondary-foreground",
        outline: "border border-border bg-transparent text-muted-foreground",
        info: "bg-badge-info-bg text-badge-info-fg",
        ok: "bg-badge-ok-bg text-badge-ok-fg",
        warn: "bg-badge-warn-bg text-badge-warn-fg",
        destructive: "bg-badge-danger-bg text-badge-danger-fg",
      },
      pill: {
        true: "rounded-full",
        false: "rounded-[var(--radius-control)]",
      },
    },
    defaultVariants: {
      variant: "secondary",
      pill: true,
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, pill, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant, pill }), className)}
      {...props}
    />
  );
}
