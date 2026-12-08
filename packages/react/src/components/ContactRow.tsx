import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar.tsx";
import { NavRow } from "./ui/nav-row.tsx";
import type { StatusTone } from "./ui/status-dot.tsx";

export interface ContactRowProps {
  name: string;
  preview: string;
  timeLabel?: string | null;
  status: StatusTone | "attention";
  isPrimary?: boolean;
  needsInput?: boolean;
  active?: boolean;
  monogram?: string;
  avatar?: ReactNode;
  avatarSrc?: string | null;
  unreadCount?: number;
  onClick?: () => void;
  className?: string;
}

function deriveInitials(name: string, monogram?: string): string {
  if (monogram) return monogram.slice(0, 2).toUpperCase();
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || "?";
}

export function ContactRow({
  name,
  preview,
  timeLabel,
  status,
  needsInput = false,
  active = false,
  monogram,
  avatar,
  avatarSrc,
  unreadCount,
  onClick,
  className,
}: ContactRowProps) {
  const statusLabel = needsInput
    ? "Needs input"
    : status === "starting"
      ? "Running"
      : status === "stopped"
        ? "Stopped"
        : status === "error"
          ? "Error"
          : "Ready";

  const avatarNode = avatar ?? (
    <Avatar size="sm">
      {avatarSrc ? <AvatarImage src={avatarSrc} alt={name} /> : null}
      <AvatarFallback>{deriveInitials(name, monogram)}</AvatarFallback>
    </Avatar>
  );

  return (
    <NavRow
      data-testid="contact-row"
      active={active}
      onClick={onClick}
      leading={avatarNode}
      className={cn(
        "px-2 py-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        active
          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
          : "text-sidebar-foreground/85",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-compact font-medium leading-tight text-sidebar-foreground">
            {name}
          </span>
          {timeLabel ? (
            <span className="shrink-0 font-mono text-micro text-muted-foreground tb-tabular">
              {timeLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "truncate text-xs",
              needsInput ? "font-medium text-warn" : "text-muted-foreground",
            )}
          >
            {needsInput ? "Needs your input" : preview}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            {unreadCount && unreadCount > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-micro font-semibold text-primary-foreground tb-tabular">
                {unreadCount}
              </span>
            ) : null}
            <span
              role="img"
              aria-label={statusLabel}
              data-attention={needsInput ? "true" : undefined}
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                needsInput || status === "starting"
                  ? "bg-status-starting"
                  : status === "stopped"
                    ? "bg-status-stopped"
                    : status === "error"
                      ? "bg-status-error"
                      : "bg-status-ready",
              )}
            />
          </span>
        </div>
      </div>
    </NavRow>
  );
}
