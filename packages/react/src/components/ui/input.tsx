import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  inputSize?: "sm" | "md" | "lg";
  shape?: "control" | "pill";
  invalid?: boolean;
  leadingIcon?: React.ReactNode;
  trailingAddon?: React.ReactNode;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-8 text-xs",
  md: "h-9 text-sm",
  lg: "h-10 text-sm",
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = "text",
      inputSize = "md",
      shape = "control",
      invalid,
      leadingIcon,
      trailingAddon,
      id,
      required,
      ...props
    },
    ref,
  ) => {
    const field = useFormField();
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") {
          const cleanup: unknown = ref(node);
          if (typeof cleanup === "function") {
            return () => {
              innerRef.current = null;
              (cleanup as () => void)();
            };
          }
          return;
        }
        if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const resolvedId = id ?? field?.id;
    const resolvedInvalid =
      invalid !== undefined
        ? invalid
        : props["aria-invalid"] !== undefined
          ? props["aria-invalid"]
          : field?.invalid
            ? true
            : undefined;
    const resolvedDescribedBy = props["aria-describedby"] ?? field?.describedBy;
    const resolvedRequired = required ?? field?.required;
    const radiusClass = shape === "pill" ? "rounded-full" : "rounded-[var(--radius-control)]";

    if (!leadingIcon && !trailingAddon) {
      return (
        <input
          data-slot="input"
          {...props}
          ref={setRefs}
          id={resolvedId}
          type={type}
          required={resolvedRequired}
          aria-required={resolvedRequired ? true : props["aria-required"]}
          aria-invalid={resolvedInvalid}
          aria-describedby={resolvedDescribedBy}
          className={cn(
            "flex w-full min-w-0 border border-border-field bg-field-bg px-3 py-1 text-foreground outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted-foreground hover:border-border-field-hover focus:border-border-field-focus focus:outline-none focus-visible:outline-none aria-[invalid=true]:focus:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
            SIZE_CLASSES[inputSize],
            radiusClass,
            Boolean(resolvedInvalid) && "border-destructive",
            className,
          )}
        />
      );
    }

    return (
      <div
        data-slot="input-shell"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            event.preventDefault();
            innerRef.current?.focus();
          }
        }}
        className={cn(
          "tb-pill-input-shell tb-field-surface flex w-full min-w-0 items-center gap-2 border border-border-field bg-field-bg px-3 text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus-within:border-border-field-focus",
          SIZE_CLASSES[inputSize],
          radiusClass,
          Boolean(resolvedInvalid) && "border-destructive focus-within:border-destructive",
          props.disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        {leadingIcon ? (
          <span
            className="inline-flex shrink-0 items-center text-muted-foreground"
            aria-hidden="true"
            onMouseDown={(event) => {
              event.preventDefault();
              innerRef.current?.focus();
            }}
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          data-slot="input-inner"
          {...props}
          ref={setRefs}
          id={resolvedId}
          type={type}
          required={resolvedRequired}
          aria-required={resolvedRequired ? true : props["aria-required"]}
          aria-invalid={resolvedInvalid}
          aria-describedby={resolvedDescribedBy}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-inherit placeholder:text-muted-foreground"
        />
        {trailingAddon ? (
          <span className="inline-flex shrink-0 items-center">{trailingAddon}</span>
        ) : null}
      </div>
    );
  },
);
Input.displayName = "Input";
