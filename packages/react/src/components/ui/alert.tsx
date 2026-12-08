import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { IconButton } from "./icon-button.tsx";

export type AlertTone = "info" | "success" | "warning" | "destructive" | "danger";

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
}

function normalizeTone(tone: AlertTone): "info" | "success" | "warning" | "destructive" {
  return tone === "danger" ? "destructive" : tone;
}

const ALERT_STYLES: Record<"info" | "success" | "warning" | "destructive", string> = {
  info: "bg-info-soft text-foreground",
  success: "bg-ok-soft text-foreground",
  warning: "bg-warn-soft text-foreground",
  destructive: "bg-danger-soft text-foreground",
};

const ALERT_ICON_COLOR: Record<"info" | "success" | "warning" | "destructive", string> = {
  info: "text-info",
  success: "text-ok",
  warning: "text-warn",
  destructive: "text-destructive",
};

function AlertIcon({ tone }: { tone: "info" | "success" | "warning" | "destructive" }) {
  const cls = cn("mt-0.5 size-4 shrink-0", ALERT_ICON_COLOR[tone]);
  if (tone === "success") return <CheckCircle2 className={cls} aria-hidden="true" />;
  if (tone === "warning") return <AlertTriangle className={cls} aria-hidden="true" />;
  if (tone === "destructive") return <AlertCircle className={cls} aria-hidden="true" />;
  return <Info className={cls} aria-hidden="true" />;
}

export function Alert({
  tone = "info",
  title,
  children,
  action,
  onDismiss,
  className,
  role,
  ...props
}: AlertProps) {
  const messages = useTabulaMessages();
  const norm = normalizeTone(tone);
  return (
    <div
      {...props}
      role={role ?? (norm === "destructive" || norm === "warning" ? "alert" : "status")}
      aria-live={props["aria-live"] ?? (norm === "destructive" ? "assertive" : "polite")}
      data-slot="alert"
      data-alert-tone={norm}
      className={cn(
        "flex min-w-0 items-start justify-between gap-3 rounded-[var(--radius-surface)] px-3.5 py-2.5 text-sm",
        ALERT_STYLES[norm],
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <AlertIcon tone={norm} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {title ? <strong className="text-compact font-semibold text-foreground">{title}</strong> : null}
          <div className="min-w-0 text-compact text-foreground/90">{children}</div>
        </div>
      </div>
      {action || onDismiss ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {action}
          {onDismiss ? (
            <IconButton size="sm" ariaLabel={messages.close} tooltip={messages.close} onClick={onDismiss}>
              <X aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
