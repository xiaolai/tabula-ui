import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export interface SliderProps
  extends React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  label?: string;
  formatValue?: (value: number) => string;
  thumbAriaLabel?: string;
  thumbAriaLabels?: readonly string[];
  rootClassName?: string;
}

export const Slider = React.forwardRef<
  React.ComponentRef<typeof SliderPrimitive.Root>,
  SliderProps
>(
  (
    {
      className,
      rootClassName,
      label,
      formatValue,
      thumbAriaLabel,
      thumbAriaLabels,
      value,
      defaultValue,
      onValueChange,
      min = 0,
      id,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const field = useFormField();
    const autoId = React.useId();
    const sliderId = id ?? field?.id ?? autoId;
    const labelId = label ? `${sliderId}-label` : undefined;
    const isControlled = value !== undefined;
    const normalizedValue =
      value !== undefined ? (value.length > 0 ? value : [min]) : undefined;
    const normalizedDefaultValue =
      defaultValue !== undefined ? (defaultValue.length > 0 ? defaultValue : [min]) : undefined;

    // P1-04 & Wave F: Track uncontrolled slider values and normalize empty arrays to [min] so Radix never hides thumbs or renders Infinity%.
    const [uncontrolledValues, setUncontrolledValues] = React.useState<number[]>(() =>
      normalizedDefaultValue ? [...normalizedDefaultValue] : [min],
    );

    const activeValues = isControlled ? normalizedValue! : uncontrolledValues;

    const handleValueChange = (next: number[]) => {
      const safeNext = next.length > 0 ? next : [min];
      if (!isControlled) {
        setUncontrolledValues(safeNext);
      }
      onValueChange?.(safeNext);
    };

    const formattedBadge = formatValue
      ? activeValues.length > 1
        ? activeValues.map((v) => formatValue(v)).join(" – ")
        : formatValue(activeValues[0] ?? min)
      : null;

    const resolvedLabelledBy = ariaLabelledBy ?? labelId ?? field?.labelId;
    const resolvedInvalid = field?.invalid ? true : undefined;

    return (
      <div
        data-slot="slider-field"
        data-disabled={props.disabled ? "" : undefined}
        className={cn("flex w-full min-w-0 flex-col gap-2", className)}
      >
        {label || formattedBadge !== null ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            {label ? (
              <label id={labelId} htmlFor={sliderId} className="font-medium text-foreground">
                {label}
              </label>
            ) : (
              <span />
            )}
            {formattedBadge !== null ? (
              <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-micro font-medium text-foreground tb-tabular">
                {formattedBadge}
              </span>
            ) : null}
          </div>
        ) : null}
        <SliderPrimitive.Root
          ref={ref}
          id={sliderId}
          data-slot="slider"
          min={min}
          value={normalizedValue}
          defaultValue={normalizedDefaultValue}
          onValueChange={handleValueChange}
          className={cn(
            "relative flex h-5 w-full touch-none select-none items-center data-[disabled]:opacity-50 data-[disabled]:pointer-events-none",
            rootClassName,
          )}
          {...props}
        >
          <SliderPrimitive.Track
            data-slot="slider-track"
            className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted"
          >
            <SliderPrimitive.Range
              data-slot="slider-range"
              className="absolute h-full rounded-full bg-primary"
            />
          </SliderPrimitive.Track>
          {activeValues.map((val, idx) => {
            const perThumbLabel =
              thumbAriaLabels?.[idx] ??
              (activeValues.length > 1
                ? `${thumbAriaLabel ?? ariaLabel ?? label ?? field?.label ?? "Value"} ${idx + 1}`
                : (thumbAriaLabel ?? ariaLabel));
            return (
              <SliderPrimitive.Thumb
                key={idx}
                data-slot="slider-thumb"
                aria-label={perThumbLabel}
                aria-labelledby={!perThumbLabel ? resolvedLabelledBy : undefined}
                aria-describedby={field?.describedBy}
                aria-invalid={resolvedInvalid}
                aria-valuetext={formatValue ? formatValue(val) : undefined}
                className="block size-4 cursor-pointer rounded-full border-2 border-primary bg-background transition-transform duration-150 hover:scale-110 active:scale-95 data-[disabled]:pointer-events-none data-[disabled]:opacity-45"
              />
            );
          })}
        </SliderPrimitive.Root>
      </div>
    );
  },
);
Slider.displayName = SliderPrimitive.Root.displayName;
