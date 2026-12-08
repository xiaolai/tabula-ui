import type { ReactNode } from "react";
import { Download, FileText, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { CopyButton } from "../CopyButton.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface ArtifactProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  copyValue?: string;
  onDownload?: () => void;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}

export function Artifact({
  title,
  subtitle,
  icon,
  copyValue,
  onDownload,
  onClose,
  children,
  className,
}: ArtifactProps) {
  return (
    <Surface
      tone="card"
      className={cn(
        "flex min-w-0 flex-col overflow-hidden text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-artifact"
    >
      <section aria-label={title} className="flex min-w-0 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-card text-primary [&>svg]:size-3.5">
            {icon ?? <FileText aria-hidden="true" />}
          </span>
          <div className="flex min-w-0 flex-col">
            <strong className="truncate text-xs font-semibold text-foreground">{title}</strong>
            {subtitle ? <span className="truncate text-micro text-muted-foreground">{subtitle}</span> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {copyValue !== undefined ? <CopyButton value={copyValue} label="Copy artifact" /> : null}
          {onDownload ? (
            <IconButton
              size="sm"
              ariaLabel={`Download ${title}`}
              tooltip="Download"
              onClick={onDownload}
            >
              <Download aria-hidden="true" />
            </IconButton>
          ) : null}
          {onClose ? (
            <IconButton
              size="sm"
              ariaLabel={`Close ${title}`}
              tooltip="Close artifact"
              onClick={onClose}
            >
              <X aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      </header>
      <div className="min-w-0 overflow-x-auto p-4">{children}</div>
      </section>
    </Surface>
  );
}
