import { useId } from "react";
import { Download, RefreshCw, Sparkles } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { CopyButton } from "../CopyButton.tsx";
import { Badge } from "../ui/badge.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface AIImageProps {
  src?: string;
  alt: string;
  prompt: string;
  model?: string;
  aspectLabel?: string;
  onRegenerate?: () => void;
  onDownload?: () => void;
  className?: string;
}

export function AIImage({
  src,
  alt,
  prompt,
  model = "Imagen 4",
  aspectLabel = "16:9",
  onRegenerate,
  onDownload,
  className,
}: AIImageProps) {
  const gradId = `lgAiImgGrad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Surface
      tone="card"
      className={cn(
        "m-0 flex min-w-0 flex-col overflow-hidden text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-image"
    >
      <figure className="m-0 flex min-w-0 flex-col">
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-surface-subtle">
        {src ? (
          <img src={src} alt={alt} className="size-full object-cover" />
        ) : (
          <svg
            viewBox="0 0 320 180"
            role="img"
            aria-label={alt}
            className="size-full"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.22" />
                <stop offset="55%" stopColor="var(--chart-3)" stopOpacity="0.18" />
                <stop offset="100%" stopColor="var(--chart-5)" stopOpacity="0.24" />
              </linearGradient>
            </defs>
            <rect width="320" height="180" fill={`url(#${gradId})`} />
            <circle cx="92" cy="76" r="34" fill="var(--chart-1)" fillOpacity="0.25" />
            <path d="M0 144 Q90 92 175 128 T320 112 L320 180 L0 180 Z" fill="var(--chart-1)" fillOpacity="0.22" />
            <path d="M0 162 Q115 120 218 148 T320 138 L320 180 L0 180 Z" fill="var(--chart-5)" fillOpacity="0.26" />
          </svg>
        )}
        <div className="absolute start-2.5 top-2.5 flex items-center gap-1.5">
          <Badge variant="secondary" className="bg-card text-foreground shadow-[var(--shadow-card)]">
            <Sparkles className="size-3 text-primary" aria-hidden="true" />
            <span>{model}</span>
          </Badge>
          <Badge variant="secondary" className="bg-card font-mono text-foreground shadow-[var(--shadow-card)]">
            {aspectLabel}
          </Badge>
        </div>
      </div>
      <figcaption className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs">
        <span className="min-w-0 truncate text-muted-foreground" title={prompt}>
          {prompt}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <CopyButton value={prompt} label="Copy image prompt" />
          {onRegenerate ? (
            <IconButton
              size="sm"
              ariaLabel="Regenerate image"
              tooltip="Regenerate"
              onClick={onRegenerate}
            >
              <RefreshCw aria-hidden="true" />
            </IconButton>
          ) : null}
          {onDownload ? (
            <IconButton
              size="sm"
              ariaLabel="Download generated image"
              tooltip="Download"
              onClick={onDownload}
            >
              <Download aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      </figcaption>
      </figure>
    </Surface>
  );
}
