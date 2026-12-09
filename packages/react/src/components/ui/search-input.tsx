import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { useFormField } from "./form-field.tsx";
import { IconButton } from "./icon-button.tsx";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  value: string;
  onValueChange: (value: string) => void;
  shortcutHint?: string;
  shape?: "pill" | "control";
  inputSize?: "sm" | "md";
  clearAriaLabel?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onValueChange,
      shortcutHint,
      shape = "pill",
      inputSize = "md",
      clearAriaLabel,
      placeholder,
      className,
      disabled,
      readOnly,
      onChange,
      id,
      required,
      ...props
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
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
    const resolvedClearLabel = clearAriaLabel ?? messages.clearSearch;
    const resolvedPlaceholder = placeholder ?? messages.searchPlaceholder;
    const resolvedId = id ?? field?.id;
    const resolvedRequired = required ?? field?.required;

    return (
      <div
        data-slot="field-shell"
        className={cn(
          "tb-pill-input-shell tb-field-surface flex w-full min-w-0 items-center gap-2 border border-border-field bg-surface-subtle/70 px-3 text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus-within:border-border-field-focus focus-within:bg-field-bg",
          inputSize === "sm" ? "h-8 text-xs" : "h-9 text-sm",
          shape === "pill" ? "rounded-full" : "rounded-[var(--radius-control)]",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          {...props}
          ref={setRefs}
          id={resolvedId}
          data-slot="search-input"
          type="search"
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          required={resolvedRequired}
          aria-required={resolvedRequired ? true : props["aria-required"]}
          aria-invalid={props["aria-invalid"] ?? (field?.invalid ? true : undefined)}
          aria-describedby={props["aria-describedby"] ?? field?.describedBy}
          placeholder={resolvedPlaceholder}
          onChange={(ev) => {
            onValueChange(ev.target.value);
            onChange?.(ev);
          }}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-inherit placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {value.length > 0 && !disabled && !readOnly ? (
          <IconButton
            size="xs"
            onClick={() => {
              if (disabled || readOnly) return;
              onValueChange("");
              innerRef.current?.focus();
            }}
            ariaLabel={resolvedClearLabel}
            title={resolvedClearLabel}
          >
            <X aria-hidden="true" />
          </IconButton>
        ) : shortcutHint ? (
          <kbd className="hidden shrink-0 rounded-[var(--radius-kbd)] border border-border bg-card px-1.5 py-0.5 font-mono text-micro font-medium text-muted-foreground sm:inline-block">
            {shortcutHint}
          </kbd>
        ) : null}
      </div>
    );
  },
);
SearchInput.displayName = "SearchInput";
