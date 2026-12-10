import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { IconButton, type IconButtonProps } from "../ui/icon-button.tsx";

export interface MessageProps extends React.HTMLAttributes<HTMLElement> {
  from: "user" | "assistant" | "system";
}

export function Message({ from, className, children, ...props }: MessageProps) {
  return (
    <article
      data-from={from}
      className={cn(
        "group flex min-w-0 max-w-full flex-col gap-1.5",
        from === "user" ? "items-end" : "items-start",
        className,
      )}
      {...props}
    >
      {children}
    </article>
  );
}

export interface MessageContentProps extends React.HTMLAttributes<HTMLDivElement> {
  from?: "user" | "assistant" | "system";
}

export function MessageContent({
  from = "assistant",
  className,
  children,
  ...props
}: MessageContentProps) {
  if (from === "user") {
    return (
      <div
        className={cn(
          "min-w-0 max-w-[var(--chat-message-max-width)] rounded-[var(--radius-composer)] bg-muted px-4 py-2.5 text-[length:var(--text-chat)] leading-[var(--leading-chat)] text-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex w-full min-w-0 max-w-[var(--chat-message-max-width)] flex-col gap-4 text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function MessageAvatar({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-micro font-medium text-muted-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {label}
    </span>
  );
}

export function MessageActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 text-muted-foreground opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
        className,
      )}
      {...props}
    />
  );
}

export interface MessageActionProps
  extends Omit<IconButtonProps, "ariaLabel"> {
  ariaLabel?: string;
  "aria-label"?: string;
}

export function MessageAction({
  ariaLabel,
  "aria-label": ariaLabelProp,
  title,
  size = "sm",
  ...props
}: MessageActionProps) {
  return (
    <IconButton
      size={size}
      ariaLabel={ariaLabel ?? ariaLabelProp ?? title ?? "Message action"}
      {...(title !== undefined ? { title } : {})}
      {...props}
    />
  );
}
