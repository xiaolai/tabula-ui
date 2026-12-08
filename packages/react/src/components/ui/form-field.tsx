import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Label } from "./label.tsx";

export interface FormFieldContextValue {
  id: string;
  labelId: string;
  label: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

export const FormFieldContext = React.createContext<FormFieldContextValue | null>(null);

export function useFormField(): FormFieldContextValue | null {
  return React.useContext(FormFieldContext);
}

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children:
    | React.ReactNode
    | ((fieldProps: FormFieldContextValue) => React.ReactNode);
}

export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  const autoId = React.useId();
  const id = htmlFor ?? autoId;
  const labelId = `${id}-label`;
  const errId = error ? `${id}-error` : undefined;
  // P1-01: emit hintId ONLY when hint is actually rendered (!error && hint)
  const hintId = !error && hint ? `${id}-hint` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(" ") || undefined;
  const invalid = Boolean(error);

  const ctx = React.useMemo<FormFieldContextValue>(
    () => ({ id, labelId, label, describedBy, invalid, required }),
    [id, labelId, label, describedBy, invalid, required],
  );

  return (
    <FormFieldContext.Provider value={ctx}>
      <div data-slot="form-field" className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        <Label
          id={labelId}
          htmlFor={id}
          className="flex items-center gap-1 text-compact font-medium text-foreground"
        >
          <span>{label}</span>
          {required ? (
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          ) : null}
        </Label>
        {typeof children === "function" ? children(ctx) : children}
        {error ? (
          <p id={errId} role="alert" className="m-0 text-xs text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="m-0 text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </FormFieldContext.Provider>
  );
}
