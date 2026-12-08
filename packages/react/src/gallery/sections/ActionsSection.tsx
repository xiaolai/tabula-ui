import { useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Copy,
  Download,
  Moon,
  Plus,
  Rocket,
  RotateCw,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { CopyButton } from "../../components/CopyButton.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { FilterChip, InputChip, SuggestionChip } from "../../components/ui/chip.tsx";
import { IconButton } from "../../components/ui/icon-button.tsx";
import { SegmentedControl } from "../../components/ui/segmented-control.tsx";
import { SplitButton } from "../../components/ui/split-button.tsx";
import { StatusDot } from "../../components/ui/status-dot.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table.tsx";
import { toast } from "../../components/ui/toast.tsx";
import { ComponentSpec } from "../Specimen.tsx";

export interface ActionsSectionProps {
  showItem: (name: string, keywords: string) => boolean;
}

export function ActionsSection({ showItem }: ActionsSectionProps) {
  const [clickCount, setClickCount] = useState(0);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [density, setDensity] = useState<"compact" | "balanced" | "comfortable">("balanced");
  const [splitTarget, setSplitTarget] = useState("Deploy Staging");
  const [selectedFilters, setSelectedFilters] = useState<string[]>(["web", "ios"]);
  const [tags, setTags] = useState<string[]>(["gateway", "release-v0.1.39", "tokens"]);
  const [iconActive, setIconActive] = useState(true);

  const showButtons = showItem("Capsule Buttons & State Matrix", "button primary tonal secondary ghost danger destructive pill loading");
  const showIconBtns = showItem("IconButton (Circular Icon-Only)", "icon button circular tooltip aria-label back send stop delete");
  const showSegmented = showItem("SegmentedControl & SplitButton", "segmented control split button dropdown menu pill");
  const showChips = showItem("Chips, Badges & StatusDots", "filter chip suggestion input chip badge status dot copy button");

  if (!showButtons && !showIconBtns && !showSegmented && !showChips) return null;

  const triggerLoading = () => {
    setLoadingDemo(true);
    setTimeout(() => {
      setLoadingDemo(false);
      setClickCount((c) => c + 1);
      toast({ title: "Action completed", description: "Simulated 900ms async mutation.", tone: "success" });
    }, 900);
  };

  const toggleFilter = (key: string) => {
    setSelectedFilters((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <div id="cat-actions" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Actions &amp; Controls
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          macOS SwiftUI × Material 3 Expressive capsule buttons, circular icon-only actions, segmented pickers, split actions, chips, and status indicators.
        </p>
      </div>

      {showButtons ? (
        <ComponentSpec
          id="spec-buttons"
          title="Capsule Button & State Matrix"
          status="Upgraded"
          description="Pill-shaped buttons across Filled, Tonal (M3 primary tint), Secondary (cool neutral), Outlined, Ghost, Soft Red Destructive, and Solid Red variants."
          importSnippet='import { Button } from "@tabula-ui/react";'
          actions={
            <span className="font-mono text-xs text-muted-foreground tb-tabular">
              Clicks: {clickCount}
            </span>
          }
        >
          <div className="flex flex-col gap-5">
            {/* Mobile stacked variant cards (< sm) — zero horizontal pan */}
            <div className="flex flex-col gap-3 sm:hidden">
              {(
                [
                  ["Filled (Primary)", "primary"],
                  ["Tonal (M3 Tint)", "tonal"],
                  ["Secondary (Cool)", "secondary"],
                  ["Outlined", "outline"],
                  ["Ghost", "ghost"],
                  ["Destructive (Tonal)", "danger"],
                  ["Destructive (Solid)", "danger-solid"],
                ] as const
              ).map(([label, variant]) => (
                <Surface
                  key={variant}
                  tone="subtle"
                  radius="control"
                  padding="sm"
                  className="flex flex-col gap-2"
                >
                  <span className="text-xs font-medium text-foreground">{label}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant={variant} onClick={() => setClickCount((c) => c + 1)}>
                      Action
                    </Button>
                    <Button size="sm" variant={variant} data-focused="true" tabIndex={-1}>
                      Focused
                    </Button>
                    <Button size="sm" variant={variant} disabled>
                      Disabled
                    </Button>
                    <Button size="sm" variant={variant} loading>
                      Saving
                    </Button>
                  </div>
                </Surface>
              ))}
            </div>

            {/* Desktop & tablet full state matrix (sm+) */}
            <div className="hidden sm:block">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="ps-0 pe-3">Variant</TableHead>
                    <TableHead>Default</TableHead>
                    <TableHead>Focus Ring</TableHead>
                    <TableHead>Disabled</TableHead>
                    <TableHead>Loading</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(
                    [
                      ["Filled (Primary)", "primary"],
                      ["Tonal (M3 Tint)", "tonal"],
                      ["Secondary (Cool)", "secondary"],
                      ["Outlined", "outline"],
                      ["Ghost", "ghost"],
                      ["Destructive (Tonal)", "danger"],
                      ["Destructive (Solid)", "danger-solid"],
                    ] as const
                  ).map(([label, variant]) => (
                    <TableRow key={variant}>
                      <TableCell className="ps-0 pe-3 text-xs font-medium text-foreground">{label}</TableCell>
                      <TableCell>
                        <Button size="sm" variant={variant} onClick={() => setClickCount((c) => c + 1)}>
                          Action
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant={variant} data-focused="true" tabIndex={-1}>
                          Focused
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant={variant} disabled>
                          Disabled
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant={variant} loading>
                          Saving
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
              <Button size="sm" variant="primary" leadingIcon={<Plus className="size-3.5" />} onClick={() => setClickCount((c) => c + 1)}>
                Small (32px)
              </Button>
              <Button size="md" variant="primary" leadingIcon={<Rocket className="size-3.5" />} onClick={triggerLoading} loading={loadingDemo}>
                {loadingDemo ? "Running..." : "Test 900ms Async"}
              </Button>
              <Button size="lg" variant="tonal" trailingIcon={<Download className="size-4" />} onClick={() => setClickCount((c) => c + 1)}>
                Large Tonal (40px)
              </Button>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showIconBtns ? (
        <ComponentSpec
          id="spec-icon-button"
          title="IconButton (Circular Icon-Only)"
          status="New"
          description="First-class circular icon buttons enforcing aria-label + tooltip, active press scale(0.96), and coarse 44px touchTarget support."
          importSnippet='import { IconButton } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <IconButton ariaLabel="Back" tooltip="Back" variant="standard" onClick={() => setClickCount((c) => c + 1)}>
                <ArrowLeft aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Send message" tooltip="Send message" variant="filled" onClick={() => setClickCount((c) => c + 1)}>
                <ArrowUp aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Sparkle assistant" tooltip="Toggle active" variant="standard" active={iconActive} onClick={() => setIconActive((v) => !v)}>
                <Sparkles aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Attach file" tooltip="Attach file" variant="tonal" onClick={() => setClickCount((c) => c + 1)}>
                <Plus aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Settings" tooltip="Settings" variant="outlined" onClick={() => setClickCount((c) => c + 1)}>
                <Settings aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Stop run" tooltip="Stop run" variant="destructive" onClick={() => setClickCount((c) => c + 1)}>
                <Square className="size-3 fill-current" aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Delete item" tooltip="Delete item" variant="destructive" onClick={() => setClickCount((c) => c + 1)}>
                <Trash2 aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Refresh" tooltip="Loading spinner" variant="standard" loading>
                <RotateCw aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Theme toggle" tooltip="Toggle theme" variant="standard" size="sm">
                <Moon aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Large touch target" tooltip="Large 40px" variant="tonal" size="lg">
                <Copy aria-hidden="true" />
              </IconButton>
              <IconButton ariaLabel="Close" tooltip="Close" variant="standard" disabled>
                <X aria-hidden="true" />
              </IconButton>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showSegmented ? (
        <ComponentSpec
          id="spec-segmented-split"
          title="SegmentedControl & SplitButton"
          status="New"
          description="SwiftUI-style pill segmented picker and fused primary+menu split capsule button."
          importSnippet='import { SegmentedControl, SplitButton } from "@tabula-ui/react";'
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl
                ariaLabel="Density preset"
                value={density}
                onValueChange={setDensity}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "balanced", label: "Balanced" },
                  { value: "comfortable", label: "Comfortable" },
                ]}
              />
              <Badge variant="secondary" className="font-mono">
                density={density}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <SplitButton
                label={splitTarget}
                leadingIcon={<Rocket aria-hidden="true" />}
                onClick={() =>
                  toast({ title: splitTarget, description: "Primary split action executed.", tone: "success" })
                }
                actions={[
                  {
                    id: "staging",
                    label: "Deploy Staging",
                    onSelect: () => setSplitTarget("Deploy Staging"),
                  },
                  {
                    id: "canary",
                    label: "Deploy Canary (10%)",
                    onSelect: () => setSplitTarget("Deploy Canary"),
                  },
                  {
                    id: "rollback",
                    label: "Rollback Release",
                    destructive: true,
                    onSelect: () => {
                      setSplitTarget("Rollback Release");
                      toast({ title: "Rollback selected", tone: "warning" });
                    },
                  },
                ]}
              />
              <SplitButton
                label="Export"
                variant="tonal"
                size="sm"
                onClick={() => toast({ title: "Exported CSV" })}
                actions={[
                  { id: "csv", label: "Export as CSV", onSelect: () => toast({ title: "Exported CSV" }) },
                  { id: "json", label: "Export as JSON", onSelect: () => toast({ title: "Exported JSON" }) },
                ]}
              />
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showChips ? (
        <ComponentSpec
          id="spec-chips-badges"
          title="Chips, Badges, StatusDots & CopyButton"
          status="Upgraded"
          description="FilterChip (selectable toggle), SuggestionChip, removable InputChip, semantic Badges, StatusDots, and circular CopyButton."
          importSnippet='import { FilterChip, SuggestionChip, InputChip, Badge, StatusDot, CopyButton } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["web", "Web Next", 42],
                  ["ios", "Apple", 18],
                  ["android", "Android", 15],
                  ["win", "Windows", 12],
                ] as const
              ).map(([key, label, count]) => (
                <FilterChip
                  key={key}
                  selected={selectedFilters.includes(key)}
                  onSelectedChange={() => toggleFilter(key)}
                  count={count}
                >
                  {label}
                </FilterChip>
              ))}
              <SuggestionChip
                leadingIcon={<Sparkles aria-hidden="true" />}
                onClick={() => toast({ title: "Applied suggestion chip" })}
              >
                Summarize release diff
              </SuggestionChip>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tags.map((tag) => (
                <InputChip
                  key={tag}
                  label={tag}
                  onRemove={() => setTags((prev) => prev.filter((t) => t !== tag))}
                />
              ))}
              {tags.length < 3 ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setTags(["gateway", "release-v0.1.39", "tokens"])}
                >
                  Reset chips
                </Button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-3">
              <Badge variant="default">Primary</Badge>
              <Badge variant="tonal">Tonal</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outlined</Badge>
              <Badge variant="info">Info</Badge>
              <Badge variant="ok">Verified</Badge>
              <Badge variant="warn">Pending</Badge>
              <Badge variant="destructive">Error</Badge>
              <StatusDot tone="ready" label="Ready" />
              <StatusDot tone="starting" label="Starting" />
              <StatusDot tone="stopped" label="Stopped" />
              <StatusDot tone="error" label="Failed" />
              <CopyButton value='import { Button } from "@tabula-ui/react";' label="Copy" />
            </div>
          </div>
        </ComponentSpec>
      ) : null}
    </div>
  );
}
