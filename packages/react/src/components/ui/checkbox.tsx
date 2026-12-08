import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {}

export const Checkbox = React.forwardRef<
  React.ComponentRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, checked, defaultChecked, onCheckedChange, id, required, ...props }, ref) => {
  const field = useFormField();
  const isControlled = checked !== undefined;
  const [uncontrolledState, setUncontrolledState] = React.useState<CheckboxPrimitive.CheckedState>(
    defaultChecked ?? false,
  );
  const effectiveChecked = isControlled ? checked : uncontrolledState;
  const isIndeterminate = effectiveChecked === "indeterminate";

  return (
    <CheckboxPrimitive.Root
      {...props}
      ref={ref}
      id={id ?? field?.id}
      data-slot="checkbox"
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(next) => {
        if (!isControlled) setUncontrolledState(next);
        onCheckedChange?.(next);
      }}
      required={required ?? field?.required}
      aria-invalid={props["aria-invalid"] ?? (field?.invalid ? true : undefined)}
      aria-describedby={props["aria-describedby"] ?? field?.describedBy}
      className={cn(
        "peer tb-press-sm tb-motion-interactive inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-kbd)] border border-border-control bg-card text-primary-foreground hover:border-border-control-hover disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary",
        className,
      )}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        {isIndeterminate ? (
          <Minus className="size-3 stroke-[2.5]" aria-hidden="true" data-icon="indeterminate" />
        ) : (
          <Check className="size-3 stroke-[2.5]" aria-hidden="true" data-icon="checked" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});
Checkbox.displayName = CheckboxPrimitive.Root.displayName;
