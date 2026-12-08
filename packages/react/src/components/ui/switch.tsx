import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export interface SwitchProps
  extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  size?: "sm" | "md";
  label?: string;
  description?: string;
}

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  SwitchProps
>(({ className, size = "md", label, description, id, ...props }, ref) => {
  const field = useFormField();
  const autoId = React.useId();
  const switchId = id ?? field?.id ?? autoId;

  const control = (
    <SwitchPrimitive.Root
      {...props}
      ref={ref}
      id={switchId}
      data-slot="switch"
      aria-describedby={props["aria-describedby"] ?? field?.describedBy}
      aria-invalid={props["aria-invalid"] ?? (field?.invalid ? true : undefined)}
      aria-required={props["aria-required"] ?? (field?.required ? true : undefined)}
      className={cn(
        "peer inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-switch-track-off transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:bg-switch-track-on",
        size === "sm" ? "h-5 w-9" : "h-6 w-11",
        className,
      )}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-switch-thumb shadow-[var(--shadow-card)] transition-transform duration-150",
          size === "sm"
            ? "size-4 translate-x-0 ltr:data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4"
            : "size-5 translate-x-0 ltr:data-[state=checked]:translate-x-5 rtl:data-[state=checked]:-translate-x-5",
        )}
      />
    </SwitchPrimitive.Root>
  );

  if (!label && !description) return control;

  return (
    <div className="tb-switch-field flex items-start justify-between gap-3">
      <label htmlFor={switchId} className="flex min-w-0 cursor-pointer flex-col gap-0.5 text-start">
        {label ? <span className="text-sm font-medium text-foreground">{label}</span> : null}
        {description ? <span className="text-xs text-muted-foreground">{description}</span> : null}
      </label>
      {control}
    </div>
  );
});
Switch.displayName = SwitchPrimitive.Root.displayName;
