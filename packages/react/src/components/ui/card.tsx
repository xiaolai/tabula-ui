import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils.ts";

export const cardVariants = cva(
  "rounded-[var(--radius-surface)] text-card-foreground transition-[border-color,box-shadow,transform] duration-150",
  {
    variants: {
      variant: {
        default: "border border-border bg-card shadow-[var(--shadow-xs)]",
        subtle: "border border-transparent bg-surface-subtle",
        outlined: "border border-border-field bg-transparent",
        interactive:
          "border border-border bg-card shadow-[var(--shadow-card)] hover:border-border-strong hover:shadow-[var(--shadow-popover)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface ShadcnCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export const ShadcnCard = React.forwardRef<HTMLDivElement, ShadcnCardProps>(
  ({ className, variant, ...props }, ref) => (
    <div ref={ref} data-slot="card" className={cn(cardVariants({ variant }), className)} {...props} />
  ),
);
ShadcnCard.displayName = "ShadcnCard";

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} data-slot="card-header" className={cn("flex flex-col gap-1 p-5", className)} {...props} />
  ),
);
CardHeader.displayName = "CardHeader";

export const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      data-slot="card-title"
      className={cn(
        "text-sm font-semibold leading-snug tracking-[var(--tb-tracking-control)] text-card-foreground",
        className,
      )}
      {...props}
    />
  ),
);
CardTitle.displayName = "CardTitle";

export const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} data-slot="card-description" className={cn("text-xs text-muted-foreground", className)} {...props} />
));
CardDescription.displayName = "CardDescription";

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} data-slot="card-content" className={cn("p-5 pt-0", className)} {...props} />
  ),
);
CardContent.displayName = "CardContent";

export const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} data-slot="card-footer" className={cn("flex items-center p-5 pt-0", className)} {...props} />
  ),
);
CardFooter.displayName = "CardFooter";
