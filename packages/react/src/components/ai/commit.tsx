import { ChevronDown, FileDiff, GitCommitHorizontal } from "lucide-react";
import { stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { CopyButton } from "../CopyButton.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface CommitFileChange {
  path: string;
  additions: number;
  deletions: number;
}

export interface CommitProps {
  sha: string;
  message: string;
  author: string;
  timestamp: string;
  files?: readonly CommitFileChange[];
  defaultOpen?: boolean;
  className?: string;
}

export function Commit({
  sha,
  message,
  author,
  timestamp,
  files = [],
  defaultOpen = false,
  className,
}: CommitProps) {
  const safeSha = stripBidiOverrides(sha);
  const shortSha = safeSha.slice(0, 8);
  const safeMessage = stripBidiOverrides(message);
  const safeAuthor = stripBidiOverrides(author);
  const safeTimestamp = stripBidiOverrides(timestamp);
  const totalAdd = files.reduce((acc, f) => acc + f.additions, 0);
  const totalDel = files.reduce((acc, f) => acc + f.deletions, 0);

  return (
    <Surface
      tone="card"
      className={cn("overflow-hidden text-card-foreground", className)}
      data-testid="ai-commit"
    >
      <Collapsible defaultOpen={defaultOpen}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="tb-bidi-plaintext text-compact font-medium text-foreground">{safeMessage}</span>
            <span className="tb-bidi-plaintext text-xs text-muted-foreground">
              {safeAuthor} · {safeTimestamp}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle ps-2.5 pe-1 py-0.5 font-mono text-micro text-foreground">
            <span className="tb-bidi-plaintext">{shortSha}</span>
            <CopyButton value={safeSha} label="Copy commit SHA" />
          </span>
          {files.length > 0 ? (
            <span className="font-mono text-xs tb-tabular">
              <span className="text-ok">+{totalAdd}</span>{" "}
              <span className="text-destructive">-{totalDel}</span>
            </span>
          ) : null}
        </div>
      </div>

      {files.length > 0 ? (
        <>
          <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 border-t border-border bg-surface-subtle px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <FileDiff className="size-3.5" aria-hidden="true" />
              <span>
                {files.length} changed {files.length === 1 ? "file" : "files"}
              </span>
            </span>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t border-border px-3.5 py-2">
            <ul className="tb-bidi-plaintext m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-code">
              {files.map((f, idx) => (
                <li key={`${idx}-${f.path}`} className="flex items-center justify-between gap-2">
                  <span className="tb-bidi-plaintext truncate text-foreground">
                    {stripBidiOverrides(f.path)}
                  </span>
                  <span className="shrink-0 tb-tabular">
                    <span className="text-ok">+{f.additions}</span>{" "}
                    <span className="text-destructive">-{f.deletions}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </>
      ) : null}
      </Collapsible>
    </Surface>
  );
}
