import { BookOpen, ChevronDown, ExternalLink, Globe } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { isSafeLinkHref, stripBidiOverrides } from "../../lib/sanitize.ts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface SourceItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet?: string;
}

export interface SourcesProps {
  sources: readonly SourceItem[];
  defaultOpen?: boolean;
  className?: string;
}

function resolveSourceDomain(safeHref: string | null, fallbackDomain: string): string {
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

export function Sources({ sources, defaultOpen = false, className }: SourcesProps) {
  if (sources.length === 0) return null;

  return (
    <Collapsible defaultOpen={defaultOpen} className={cn("flex min-w-0 flex-col gap-2", className)} data-testid="ai-sources">
      <CollapsibleTrigger className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted">
        <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
        <span>
          Used {sources.length} {sources.length === 1 ? "source" : "sources"}
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-2 sm:grid-cols-2">
        {sources.map((src) => {
          const safeHref = isSafeLinkHref(src.url);
          const safeDomain = resolveSourceDomain(safeHref, src.domain);
          const safeTitle = stripBidiOverrides(src.title);
          const safeSnippet = src.snippet ? stripBidiOverrides(src.snippet) : undefined;
          const body = (
            <>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-micro text-muted-foreground">
                  <Globe className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{safeDomain}</span>
                </span>
                <span className="truncate font-medium text-foreground">{safeTitle}</span>
                {safeSnippet ? (
                  <span className="line-clamp-2 text-micro text-muted-foreground">{safeSnippet}</span>
                ) : null}
              </div>
              {safeHref ? (
                <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : null}
            </>
          );
          return (
            <Surface
              key={src.id}
              tone="card"
              radius="control"
              className={cn("min-w-0 transition-colors", safeHref && "hover:bg-surface-subtle")}
            >
              {safeHref ? (
                <a
                  data-slot="source-link"
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-start justify-between gap-2 p-2.5 text-start text-xs no-underline"
                >
                  {body}
                </a>
              ) : (
                <div className="flex min-w-0 items-start justify-between gap-2 p-2.5 text-start text-xs">
                  {body}
                </div>
              )}
            </Surface>
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
}
