import * as React from "react";
import { ArrowUp, Cpu } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import type { DropdownOption } from "../Dropdown.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";
import { Textarea } from "../ui/textarea.tsx";
import { ComposerOptionMenu } from "./composer-option-menu.tsx";

export interface PromptInputProps extends React.HTMLAttributes<HTMLDivElement> {
  dragging?: boolean;
}

export function PromptInput({ dragging = false, className, ...props }: PromptInputProps) {
  return (
    <div className="tb-composer-dock mx-auto w-full min-w-0 max-w-[var(--layout-chat-max-w)] px-4 pt-2 md:px-6">
      <Surface
        tone="card"
        radius="composer"
        data-dragging={dragging ? "true" : "false"}
        className={cn(
          "tb-composer-shell relative flex min-w-0 max-w-full flex-col gap-1.5 overflow-visible bg-composer px-3.5 pb-2.5 pt-3 transition-colors",
          dragging && "border-primary bg-accent/50",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export const PromptInputTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <Textarea
    ref={ref}
    data-slot="composer-textarea"
    className={cn(
      "tb-composer__textarea w-full resize-none rounded-none border-0 bg-transparent px-0.5 py-0.5 text-[length:var(--text-chat)] leading-bubble text-foreground placeholder:text-muted-foreground hover:border-transparent",
      className,
    )}
    {...props}
  />
));
PromptInputTextarea.displayName = "PromptInputTextarea";

export function PromptInputToolbar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex min-h-9 flex-wrap items-center justify-between gap-2 pt-0.5", className)}
      {...props}
    />
  );
}

export function PromptInputTools({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-1", className)} {...props} />;
}

export function PromptInputModelSelect({
  label,
  value,
  options,
  onSelect,
  ariaLabel = "Select LLM profile",
  open: openProp,
  onOpenChange,
  disabled = false,
  anchorToComposer = false,
}: {
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onSelect: (value: string) => void;
  ariaLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  anchorToComposer?: boolean;
}) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = disabled ? false : isControlled ? openProp : internalOpen;
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (disabled && next) return;
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [disabled, isControlled, onOpenChange],
  );

  React.useEffect(() => {
    if (disabled) {
      if (!isControlled) setInternalOpen(false);
      onOpenChange?.(false);
    }
  }, [disabled, isControlled, onOpenChange]);

  return (
    <ComposerOptionMenu
      open={open}
      onOpenChange={setOpen}
      title="Model Profile"
      items={options}
      selectedValue={value}
      onSelect={(next) => {
        if (disabled) return;
        onSelect(next);
      }}
      align="end"
      anchorToComposer={anchorToComposer}
      renderTrigger={(triggerProps) => (
        <IconButton
          {...triggerProps}
          disabled={disabled}
          size="sm"
          variant="standard"
          className="[&_svg]:size-4"
          ariaLabel={ariaLabel}
          tooltip={`Model: ${label}`}
        >
          <Cpu strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      )}
    />
  );
}

export interface PromptInputSubmitProps {
  disabled?: boolean;
  sending?: boolean;
  isSteering?: boolean;
  onClick: () => void;
}

export function PromptInputSubmit({
  disabled = false,
  sending = false,
  isSteering = false,
  onClick,
}: PromptInputSubmitProps) {
  const label = sending ? "Sending..." : isSteering ? "Steer" : "Send";
  return (
    <IconButton
      size="md"
      variant="tonal"
      disabled={disabled}
      loading={sending}
      ariaLabel={label}
      title={label}
      onClick={onClick}
      className={cn(
        "bg-muted text-[var(--btn-tonal-fg)]",
        !disabled && "hover:bg-accent",
      )}
    >
      <ArrowUp
        className={cn("size-4 transition-opacity", disabled && "opacity-45")}
        strokeWidth={2}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </IconButton>
  );
}
