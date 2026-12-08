import * as React from "react";
import { ChevronDown, Play, TerminalSquare } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { stripBidiOverrides, truncateLines } from "../../lib/sanitize.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { Button } from "../ui/button.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { Badge } from "../ui/badge.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs.tsx";

export interface SandboxProps {
  title?: string;
  language?: string;
  code: string;
  output: string;
  status?: "idle" | "running" | "success" | "error";
  tab?: "code" | "output";
  defaultTab?: "code" | "output";
  onTabChange?: (tab: "code" | "output") => void;
  defaultOpen?: boolean;
  onRun?: () => void;
  className?: string;
}

export const Sandbox = React.forwardRef<HTMLDivElement, SandboxProps>(
  (
    {
      title = "Execution Sandbox",
      language = "typescript",
      code,
      output,
      status = "success",
      tab: controlledTab,
      defaultTab = "code",
      onTabChange,
      defaultOpen = true,
      onRun,
      className,
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const [uncontrolledTab, setUncontrolledTab] = React.useState<"code" | "output">(defaultTab);
    const tab = controlledTab ?? uncontrolledTab;
    const setTab = React.useCallback(
      (next: "code" | "output") => {
        if (controlledTab === undefined) setUncontrolledTab(next);
        onTabChange?.(next);
      },
      [controlledTab, onTabChange],
    );
    const badgeVariant =
      status === "success" ? "ok" : status === "error" ? "destructive" : status === "running" ? "warn" : "secondary";
    const safeTitle = stripBidiOverrides(title);
    const safeLanguage = stripBidiOverrides(language);
    const codePreview = React.useMemo(() => truncateLines(code), [code]);
    const outputPreview = React.useMemo(() => truncateLines(output), [output]);
    const displayedCode = codePreview.lines.join("\n");
    const displayedOutput = outputPreview.lines.join("\n");
    const activePreview = tab === "code" ? codePreview : outputPreview;
    const activeCopyText = tab === "code" ? displayedCode : displayedOutput;
    const copyLabel = activePreview.truncated ? "Copy displayed lines" : `Copy ${tab}`;

    return (
      <Surface
        ref={ref}
        tone="card"
        className={cn("overflow-hidden text-card-foreground", className)}
        data-testid="ai-sandbox"
      >
        <Collapsible defaultOpen={defaultOpen}>
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-2">
        <CollapsibleTrigger className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-start text-xs font-medium text-foreground">
          <TerminalSquare className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="tb-bidi-plaintext truncate">{safeTitle}</span>
          <Badge variant={badgeVariant} className="shrink-0 whitespace-nowrap">{status}</Badge>
          <ChevronDown className="ms-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </CollapsibleTrigger>
        {onRun ? (
          <Button
            size="sm"
            variant="tonal"
            className="h-7 px-2.5 text-xs"
            leadingIcon={<Play className="size-3" />}
            onClick={() => {
              onRun();
              setTab("output");
            }}
          >
            Run
          </Button>
        ) : null}
      </div>
      <CollapsibleContent className="p-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "code" | "output")}>
          <div className="flex items-center justify-between gap-2 pb-2">
            <TabsList>
              <TabsTrigger value="code">Code ({safeLanguage})</TabsTrigger>
              <TabsTrigger value="output">Output</TabsTrigger>
            </TabsList>
            <CopyButton
              value={activeCopyText}
              label={copyLabel}
              ariaLabel={copyLabel}
            />
          </div>
          <TabsContent value="code" className="mt-0">
            <Surface
              tone="code"
              radius="control"
              padding="sm"
              tabIndex={0}
              role="region"
              aria-label={`Code (${safeLanguage})`}
              data-slot="code-scroll"
              className="overflow-x-auto"
            >
              <pre className="tb-bidi-plaintext m-0 font-mono text-xs leading-relaxed text-foreground">
                <code>{displayedCode}</code>
              </pre>
            </Surface>
            {codePreview.truncated ? (
              <p
                className="mt-2 mb-0 font-mono text-micro text-muted-foreground"
                data-testid="sandbox-truncated-banner"
              >
                {messages.truncatedLines(codePreview.omittedCount)}
              </p>
            ) : null}
          </TabsContent>
          <TabsContent value="output" className="mt-0">
            <Surface
              tone="code"
              radius="control"
              padding="sm"
              tabIndex={0}
              role="region"
              aria-label="Sandbox output"
              data-slot="code-scroll"
              className="overflow-x-auto"
            >
              <pre className="tb-bidi-plaintext m-0 font-mono text-xs leading-relaxed text-foreground">
                <code>{displayedOutput}</code>
              </pre>
            </Surface>
            {outputPreview.truncated ? (
              <p
                className="mt-2 mb-0 font-mono text-micro text-muted-foreground"
                data-testid="sandbox-truncated-banner"
              >
                {messages.truncatedLines(outputPreview.omittedCount)}
              </p>
            ) : null}
          </TabsContent>
        </Tabs>
      </CollapsibleContent>
        </Collapsible>
      </Surface>
    );
  },
);
Sandbox.displayName = "Sandbox";
