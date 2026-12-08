import * as React from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { IconButton } from "../ui/icon-button.tsx";

export interface ConversationProps extends React.HTMLAttributes<HTMLDivElement> {
  scrollRef?: React.Ref<HTMLDivElement>;
}

export function Conversation({ scrollRef, className, children, ...props }: ConversationProps) {
  return (
    <div
      ref={scrollRef}
      tabIndex={props.tabIndex ?? -1}
      className={cn(
        "tb-scroll-thin relative min-w-0 max-w-full flex-1 overflow-x-hidden overflow-y-auto scroll-pt-4 scroll-pb-16 px-4 pb-16 pt-4 focus:outline-none md:px-6 md:pt-6",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ConversationContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mx-auto flex w-full min-w-0 max-w-[var(--layout-chat-max-w)] flex-col gap-6", className)}
      {...props}
    />
  );
}

export interface ConversationScrollButtonProps {
  visible: boolean;
  onClick: () => void;
  label?: string;
}

/**
 * Out-of-flow centered icon-only scroll button anchored cleanly above the composer dock.
 * Must be placed as a sibling outside the scrollport so it never overlaps transcript cards.
 * Preserves keyboard focus by moving it to transcript/composer before hiding.
 */
export function ConversationScrollButton({
  visible,
  onClick,
  label = "Jump to latest",
}: ConversationScrollButtonProps) {
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);

  const restoreFocusBeforeHide = React.useCallback(() => {
    if (typeof document === "undefined") return;
    const btn = buttonRef.current;
    if (!btn || document.activeElement !== btn) return;
    const host = wrapperRef.current?.parentElement;
    const fallback =
      host?.querySelector<HTMLElement>(
        '[data-slot="composer-textarea"], textarea, .tb-scroll-thin',
      ) ?? wrapperRef.current?.closest<HTMLElement>("main");
    fallback?.focus();
  }, []);

  React.useLayoutEffect(() => {
    if (!visible) {
      restoreFocusBeforeHide();
    }
  }, [visible, restoreFocusBeforeHide]);

  return (
    <div
      ref={wrapperRef}
      hidden={!visible}
      aria-hidden={!visible || undefined}
      className="pointer-events-none absolute inset-x-0 bottom-2 z-[var(--z-popover)] flex justify-center"
    >
      <IconButton
        ref={buttonRef}
        size="md"
        variant="outlined"
        data-elevated="true"
        tabIndex={visible ? 0 : -1}
        className="pointer-events-auto border-border bg-surface-elevated"
        ariaLabel={label}
        tooltip={label}
        onClick={() => {
          restoreFocusBeforeHide();
          onClick();
        }}
      >
        <ArrowDown aria-hidden="true" />
      </IconButton>
    </div>
  );
}
