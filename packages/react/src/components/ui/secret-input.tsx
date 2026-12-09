import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { composeRefs } from "../../lib/compose-refs.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { useFormField } from "./form-field.tsx";
import { IconButton } from "./icon-button.tsx";

export interface SecretInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  copyable?: boolean;
  invalid?: boolean;
  showAriaLabel?: string;
  hideAriaLabel?: string;
  copyAriaLabel?: string;
}

export const SecretInput = React.forwardRef<HTMLInputElement, SecretInputProps>(
  (
    {
      copyable = false,
      invalid,
      showAriaLabel,
      hideAriaLabel,
      copyAriaLabel,
      className,
      value,
      defaultValue,
      disabled,
      id,
      required,
      ...props
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const field = useFormField();
    const [visible, setVisible] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const setRefs = React.useMemo(() => composeRefs(inputRef, ref), [ref]);
    const isControlled = value !== undefined;
    const [uncontrolledText, setUncontrolledText] = React.useState<string>(() =>
      typeof defaultValue === "string" ? defaultValue : "",
    );

    React.useEffect(() => {
      const form = inputRef.current?.form;
      if (!form) return;
      const handleReset = () => {
        setVisible(false);
        if (!isControlled) {
          setUncontrolledText(typeof defaultValue === "string" ? defaultValue : "");
        }
      };
      form.addEventListener("reset", handleReset);
      return () => form.removeEventListener("reset", handleReset);
    }, [isControlled, defaultValue]);
    const hasCopyValue = isControlled
      ? typeof value === "string" && value.length > 0
      : uncontrolledText.length > 0;
    const getCopyValue = React.useCallback(
      () => inputRef.current?.value ?? (typeof value === "string" ? value : uncontrolledText),
      [value, uncontrolledText],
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
    const resolvedRequired = required ?? field?.required;
    const toggleLabel = visible
      ? (hideAriaLabel ?? messages.hidePassword)
      : (showAriaLabel ?? messages.showPassword);

    return (
      <div
        data-slot="field-shell"
        className={cn(
          "tb-pill-input-shell tb-field-surface flex h-9 w-full min-w-0 items-center gap-1 rounded-[var(--radius-control)] border border-border-field bg-field-bg ps-3 pe-1.5 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus-within:border-border-field-focus",
          Boolean(resolvedInvalid) && "border-destructive focus-within:border-destructive",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        <input
          {...props}
          ref={setRefs}
          id={resolvedId}
          data-slot="secret-input"
          type={visible ? "text" : "password"}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          required={resolvedRequired}
          spellCheck={false}
          aria-required={resolvedRequired ? true : props["aria-required"]}
          aria-invalid={resolvedInvalid}
          aria-describedby={props["aria-describedby"] ?? field?.describedBy}
          onChange={(ev) => {
            if (!isControlled) setUncontrolledText(ev.currentTarget.value);
            props.onChange?.(ev);
          }}
          className="h-full min-w-0 flex-1 border-0 bg-transparent font-mono text-xs text-foreground placeholder:font-sans placeholder:text-sm placeholder:text-muted-foreground"
        />
        {copyable && hasCopyValue ? (
          <CopyButton
            disabled={disabled}
            value={getCopyValue}
            iconOnly
            ariaLabel={copyAriaLabel ?? messages.copy}
          />
        ) : null}
        <IconButton
          size="sm"
          disabled={disabled}
          ariaLabel={toggleLabel}
          title={toggleLabel}
          pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </IconButton>
      </div>
    );
  },
);
SecretInput.displayName = "SecretInput";
