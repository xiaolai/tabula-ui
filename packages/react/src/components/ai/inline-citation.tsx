import * as React from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Quote } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";
import { isSafeLinkHref, stripBidiOverrides } from "../../lib/sanitize.ts";
import { IconButton } from "../ui/icon-button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover.tsx";

export interface CitationSource {
  id: string;
  title: string;
  domain: string;
  url: string;
  quote: string;
}

export interface InlineCitationProps {
  sources: readonly CitationSource[];
  label?: string;
  className?: string;
}

function resolveCitationDomain(safeHref: string | null, fallbackDomain: string): string {
  if (safeHref) {
    try {
      const parsed = new URL(safeHref);
      if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname) {
        return stripBidiOverrides(parsed.hostname);
      }
    } catch {
      // Fall through to sanitized fallback domain
    }
  }
  return stripBidiOverrides(fallbackDomain);
}

export function InlineCitation({ sources, label, className }: InlineCitationProps) {
  const [index, setIndex] = React.useState(0);
  if (sources.length === 0) return null;
  const current = sources[Math.min(index, sources.length - 1)]!;
  const safeHref = isSafeLinkHref(current.url);
  const safeDomain = resolveCitationDomain(safeHref, current.domain);
  const safeLabel = label !== undefined ? stripBidiOverrides(label) : undefined;
  const pillText =
    safeLabel ??
    (sources.length > 1 ? `${safeDomain} +${sources.length - 1}` : safeDomain);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="tonal"
          size="sm"
          className={cn(
            "h-auto px-2 py-0.5 align-baseline font-mono text-micro font-medium",
            className,
          )}
          data-testid="ai-inline-citation"
        >
          <span>{pillText}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <div className="flex items-center justify-between gap-2 pb-2">
          <span className="truncate font-mono text-micro text-muted-foreground">{safeDomain}</span>
          {sources.length > 1 ? (
            <div className="flex shrink-0 items-center gap-1">
              <IconButton
                size="sm"
                ariaLabel="Previous citation source"
                tooltip="Previous"
                disabled={index <= 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft aria-hidden="true" />
              </IconButton>
              <span className="font-mono text-micro text-muted-foreground tb-tabular">
                {index + 1}/{sources.length}
              </span>
              <IconButton
                size="sm"
                ariaLabel="Next citation source"
                tooltip="Next"
                disabled={index >= sources.length - 1}
                onClick={() => setIndex((i) => Math.min(sources.length - 1, i + 1))}
              >
                <ChevronRight aria-hidden="true" />
              </IconButton>
            </div>
          ) : null}
        </div>
        {(() => {
          const safeTitle = stripBidiOverrides(current.title);
          return safeHref ? (
            <a
              data-slot="citation-link"
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground no-underline hover:underline"
            >
              <span>{safeTitle}</span>
              <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
              <span>{safeTitle}</span>
            </span>
          );
        })()}
        <blockquote className="m-0 mt-2 flex items-start gap-1.5 border-s-2 border-primary/40 ps-2.5 text-xs text-muted-foreground">
          <Quote className="mt-0.5 size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{stripBidiOverrides(current.quote)}</span>
        </blockquote>
      </PopoverContent>
    </Popover>
  );
}
