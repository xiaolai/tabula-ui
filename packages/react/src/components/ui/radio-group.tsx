import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export const RadioGroup = React.forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>
>(({ className, id, required, ...props }, ref) => {
  const field = useFormField();
  return (
    <RadioGroupPrimitive.Root
      {...props}
      ref={ref}
      id={id ?? field?.id}
      data-slot="radio-group"
      required={required ?? field?.required}
      aria-labelledby={props["aria-labelledby"] ?? field?.labelId}
      aria-invalid={props["aria-invalid"] ?? (field?.invalid ? true : undefined)}
      aria-describedby={props["aria-describedby"] ?? field?.describedBy}
      className={cn("grid gap-2", className)}
    />
  );
});
RadioGroup.displayName = RadioGroupPrimitive.Root.displayName;

export const RadioGroupItem = React.forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>
>(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Item
    ref={ref}
    data-slot="radio-item"
    className={cn(
      "inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-control bg-card text-primary transition-[border-color,transform] duration-150 hover:border-border-control-hover tb-press-sm disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:border-primary",
      className,
    )}
    {...props}
  >
    <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
      <span data-slot="radio-indicator" className="size-2 rounded-full bg-primary" />
    </RadioGroupPrimitive.Indicator>
  </RadioGroupPrimitive.Item>
));
RadioGroupItem.displayName = RadioGroupPrimitive.Item.displayName;

export interface RadioCardProps {
  value: string;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function RadioCard({
  value,
  title,
  description,
  badge,
  disabled = false,
  className,
  "data-testid": testId,
}: RadioCardProps) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-card"
      data-testid={testId}
      value={value}
      disabled={disabled}
      className={cn(
        "flex w-full cursor-pointer items-start justify-between gap-3 rounded-[var(--radius-surface)] border border-border bg-card p-3.5 text-start transition-colors duration-150 hover:border-border-hover disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:border-[var(--chip-selected-border)] data-[state=checked]:bg-[var(--chip-selected-bg)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{title}</span>
          {badge}
        </div>
        {description ? <span className="text-xs text-muted-foreground">{description}</span> : null}
      </div>
      <span
        className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border-control bg-card"
        aria-hidden="true"
      >
        <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
          <span data-slot="radio-indicator" className="size-2 rounded-full bg-primary" />
        </RadioGroupPrimitive.Indicator>
      </span>
    </RadioGroupPrimitive.Item>
  );
}
