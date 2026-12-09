import * as React from "react";
import { composeRefs } from "../../lib/compose-refs.ts";
import { cn } from "../../lib/utils.ts";
import { useFormField } from "./form-field.tsx";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  autoResize?: boolean;
  maxRows?: number;
  invalid?: boolean;
  showCount?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      autoResize = false,
      maxRows = 8,
      invalid,
      showCount = false,
      value,
      defaultValue,
      maxLength,
      onChange,
      rows = 3,
      id,
      required,
      ...props
    },
    ref,
  ) => {
    const field = useFormField();
    const autoCounterId = React.useId();
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const [uncontrolledLength, setUncontrolledLength] = React.useState(
      typeof defaultValue === "string" ? defaultValue.length : 0,
    );

    const setRefs = React.useMemo(() => composeRefs(innerRef, ref), [ref]);

    const syncHeight = React.useCallback(() => {
      const el = innerRef.current;
      if (!autoResize || !el) return;
      el.style.height = "auto";
      const cs = typeof window !== "undefined" ? window.getComputedStyle(el) : null;
      const linePx = cs ? Number.parseFloat(cs.lineHeight) || 20 : 20;
      const padPx = cs
        ? (Number.parseFloat(cs.paddingTop) || 0) + (Number.parseFloat(cs.paddingBottom) || 0)
        : 16;
      const maxPx = maxRows * linePx + padPx;
      el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
    }, [autoResize, maxRows]);

    React.useEffect(() => {
      syncHeight();
    }, [value, syncHeight]);

    React.useEffect(() => {
      const el = innerRef.current;
      const form = el?.form;
      if (!form) return;
      const handleReset = () => {
        if (value === undefined) {
          setUncontrolledLength(typeof defaultValue === "string" ? defaultValue.length : 0);
        }
        requestAnimationFrame(() => syncHeight());
      };
      form.addEventListener("reset", handleReset);
      return () => form.removeEventListener("reset", handleReset);
    }, [value, defaultValue, syncHeight]);

    const currentLen = typeof value === "string" ? value.length : uncontrolledLength;
    const hasCounter = showCount || maxLength !== undefined;
    const counterId = hasCounter ? `${autoCounterId}-count` : undefined;
    const resolvedId = id ?? field?.id;
    const resolvedInvalid =
      invalid !== undefined
        ? invalid
        : props["aria-invalid"] !== undefined
          ? props["aria-invalid"]
          : field?.invalid
            ? true
            : undefined;
    const resolvedRequired = required ?? field?.required;
    const resolvedDescribedBy =
      [props["aria-describedby"] ?? field?.describedBy, counterId].filter(Boolean).join(" ") ||
      undefined;

    const handleChange = (ev: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (value === undefined) setUncontrolledLength(ev.target.value.length);
      syncHeight();
      onChange?.(ev);
    };

    const textareaEl = (
      <textarea
        data-slot="textarea"
        {...props}
        ref={setRefs}
        id={resolvedId}
        rows={rows}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        required={resolvedRequired}
        aria-required={resolvedRequired ? true : props["aria-required"]}
        aria-invalid={resolvedInvalid}
        aria-describedby={resolvedDescribedBy}
        onChange={handleChange}
        className={cn(
          "flex min-h-16 w-full min-w-0 rounded-[var(--radius-control)] border border-border-field bg-field-bg px-3 py-2 text-sm text-foreground outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted-foreground hover:border-border-field-hover focus:border-border-field-focus focus:outline-none focus-visible:outline-none aria-[invalid=true]:focus:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
          autoResize && "resize-none overflow-y-auto",
          Boolean(resolvedInvalid) && "border-destructive",
          className,
        )}
      />
    );

    if (!hasCounter) return textareaEl;

    return (
      <div className="flex min-w-0 flex-col gap-1">
        {textareaEl}
        <div
          id={counterId}
          className="flex justify-end font-mono text-micro text-muted-foreground tb-tabular"
        >
          {maxLength !== undefined ? `${currentLen} / ${maxLength}` : `${currentLen}`}
        </div>
      </div>
    );
  },
);
Textarea.displayName = "Textarea";
