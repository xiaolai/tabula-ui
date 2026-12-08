import { useState } from "react";
import { Activity, Cpu, Inbox, Layers, Zap } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Card } from "../../components/Card.tsx";
import { DataTable } from "../../components/DataTable.tsx";
import { Alert } from "../../components/ui/alert.tsx";
import { Avatar, AvatarFallback, AvatarGroup } from "../../components/ui/avatar.tsx";
import { EmptyState } from "../../components/ui/empty-state.tsx";
import { KeyValueList } from "../../components/ui/key-value-list.tsx";
import { ProgressBar } from "../../components/ui/progress.tsx";
import {
  SkeletonAvatarRow,
  SkeletonCard,
  SkeletonText,
} from "../../components/ui/skeleton.tsx";
import { Spinner } from "../../components/ui/spinner.tsx";
import { KpiRow, StatCard } from "../../components/ui/stat-card.tsx";
import { StatusDot } from "../../components/ui/status-dot.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { toast } from "../../components/ui/toast.tsx";
import { ComponentSpec } from "../Specimen.tsx";

const SAMPLE_NODES = [
  { id: "node-1", host: "i-0a1b2c3d", region: "us-west-2", agents: 12, status: "healthy" as const },
  { id: "node-2", host: "i-0e4f5a6b", region: "us-west-2", agents: 8, status: "starting" as const },
  { id: "node-3", host: "i-0c9d8e7f", region: "us-east-1", agents: 0, status: "stopped" as const },
];

export interface DataDisplaySectionProps {
  showItem: (name: string, keywords: string) => boolean;
}

export function DataDisplaySection({ showItem }: DataDisplaySectionProps) {
  const [selectedRows, setSelectedRows] = useState<Set<string>>(() => new Set(["node-1"]));
  const [tableLoading, setTableLoading] = useState(false);
  const [progress, setProgress] = useState(68);
  const [dismissedAlert, setDismissedAlert] = useState(false);

  const showCardsKv = showItem("Cards, StatCard KPIs & KeyValueList", "card stat kpi sparkline key value list metadata");
  const showTable = showItem("DataTable (Sortable, Selectable & Mobile Cards)", "table data table sort checkbox selection skeleton mobile");
  const showAvatarsProgress = showItem("Avatar, AvatarGroup, ProgressBar, Spinner & Skeletons", "avatar group progress bar spinner skeleton loader");
  const showAlertsToasts = showItem("Alert, EmptyState & Toast Notifications", "alert banner info success warning destructive empty state toast notification");

  if (!showCardsKv && !showTable && !showAvatarsProgress && !showAlertsToasts) return null;

  return (
    <div id="cat-data" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Data &amp; Feedback
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          Cards, KPI StatCards with inline sparklines, KeyValueList, sortable/selectable DataTable, Avatars, Progress/Skeleton loaders, EmptyState, Alerts, and Toasts.
        </p>
      </div>

      {showCardsKv ? (
        <ComponentSpec
          id="spec-cards-kpi"
          title="StatCard, KpiRow, Card Variants & KeyValueList"
          status="New"
          description="Tabular KPI cards with optional sparklines, four card surface variants, and hairline metadata lists with copyable values."
          importSnippet='import { StatCard, KpiRow, Card, KeyValueList } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-5">
            <KpiRow>
              <StatCard
                label="Active Agents"
                value={24}
                delta="+14.2%"
                deltaTone="ok"
                icon={<Cpu />}
                sparkline={[12, 15, 14, 18, 20, 22, 24]}
                sparklineColor="var(--chart-1)"
              />
              <StatCard
                label="Tokens / 24h"
                value="1.42M"
                delta="+8.4%"
                deltaTone="ok"
                icon={<Zap />}
                sparkline={[820, 910, 1050, 980, 1190, 1340, 1420]}
                sparklineColor="var(--chart-2)"
              />
              <StatCard
                label="Median Stream"
                value="184ms"
                delta="-12ms"
                deltaTone="ok"
                icon={<Activity />}
                sparkline={[230, 220, 212, 205, 198, 191, 184]}
                sparklineColor="var(--chart-3)"
              />
              <StatCard
                label="Pending Approvals"
                value={3}
                delta="Needs review"
                deltaTone="warn"
                icon={<Layers />}
                sparkline={[1, 2, 1, 4, 2, 3, 3]}
                sparklineColor="var(--chart-4)"
              />
            </KpiRow>

            <div className="grid gap-3 sm:grid-cols-3">
              <Card variant="default" title="Default Card" subtitle="Pure white + whisper-thin border">
                <p className="m-0 text-xs text-muted-foreground">Primary container for interactive surfaces.</p>
              </Card>
              <Card variant="subtle" title="Subtle Card" subtitle="Cool sumi-mist surface-subtle inset">
                <p className="m-0 text-xs text-muted-foreground">Borderless secondary grouping surface.</p>
              </Card>
              <Card variant="interactive" title="Interactive Card" subtitle="Elevated hover lift">
                <p className="m-0 text-xs text-muted-foreground">Highlights cleanly on pointer focus.</p>
              </Card>
            </div>

            <KeyValueList
              columns={2}
              items={[
                { label: "Cluster", value: "tabula-prod-usw2", mono: true, copyValue: "tabula-prod-usw2" },
                { label: "Runtime Build", value: "v0.1.39 (Build 90)", mono: true, copyValue: "0.1.39" },
                { label: "Default Profile", value: "GPT Sol, thorough" },
                { label: "TLS / Relay", value: "Healthy · 14ms RTT", mono: true },
              ]}
            />
          </div>
        </ComponentSpec>
      ) : null}

      {showTable ? (
        <ComponentSpec
          id="spec-data-table"
          title="DataTable (Sortable, Selectable & Loading Skeleton)"
          status="Upgraded"
          description="Click column headers to sort, toggle checkboxes to select rows, or preview loading skeleton rows."
          importSnippet='import { DataTable } from "@tabula-ui/react";'
          actions={
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground tb-tabular">
                {selectedRows.size} selected
              </span>
              <Button size="sm" variant="secondary" onClick={() => setTableLoading((v) => !v)}>
                {tableLoading ? "Show Data" : "Preview Loading"}
              </Button>
            </div>
          }
        >
          <DataTable
            rows={SAMPLE_NODES}
            rowKey={(r) => r.id}
            loading={tableLoading}
            selectable
            selectedKeys={selectedRows}
            onSelectedKeysChange={setSelectedRows}
            renderMobileCard={(r) => (
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono font-medium text-foreground">{r.host}</span>
                  <span className="text-muted-foreground">{r.region} · {r.agents} agents</span>
                </div>
                <StatusDot
                  tone={r.status === "healthy" ? "ready" : r.status === "starting" ? "starting" : "stopped"}
                  label={r.status}
                />
              </div>
            )}
            columns={[
              {
                key: "host",
                header: "Instance",
                sortable: true,
                sortValue: (r) => r.host,
                render: (r) => <span className="font-mono text-xs">{r.host}</span>,
              },
              {
                key: "region",
                header: "Region",
                sortable: true,
                sortValue: (r) => r.region,
                render: (r) => <span className="text-muted-foreground">{r.region}</span>,
              },
              {
                key: "agents",
                header: "Agents",
                numeric: true,
                sortable: true,
                sortValue: (r) => r.agents,
                render: (r) => r.agents,
              },
              {
                key: "status",
                header: "Health",
                render: (r) => (
                  <StatusDot
                    tone={r.status === "healthy" ? "ready" : r.status === "starting" ? "starting" : "stopped"}
                    label={r.status}
                  />
                ),
              },
            ]}
          />
        </ComponentSpec>
      ) : null}

      {showAvatarsProgress ? (
        <ComponentSpec
          id="spec-avatars-progress"
          title="Avatar, AvatarGroup, ProgressBar, Spinner & Skeletons"
          status="Upgraded"
          description="Five Avatar sizes with live corner status dots, stacked AvatarGroup, Radix ProgressBar, Spinner, and matched-geometry Skeleton presets."
          importSnippet='import { Avatar, AvatarGroup, ProgressBar, Spinner, SkeletonCard } from "@tabula-ui/react";'
        >
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar size="xs"><AvatarFallback>XS</AvatarFallback></Avatar>
                <Avatar size="sm" status="ready"><AvatarFallback>ML</AvatarFallback></Avatar>
                <Avatar size="md" status="starting"><AvatarFallback>DP</AvatarFallback></Avatar>
                <Avatar size="lg" status="stopped"><AvatarFallback>SS</AvatarFallback></Avatar>
                <Avatar size="xl" status="error"><AvatarFallback>EO</AvatarFallback></Avatar>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <AvatarGroup
                  max={3}
                  items={[
                    { id: "1", name: "Maya Lin", fallback: "ML" },
                    { id: "2", name: "Devon Park", fallback: "DP" },
                    { id: "3", name: "Sora Sato", fallback: "SS" },
                    { id: "4", name: "Elena Ortiz", fallback: "EO" },
                    { id: "5", name: "Kai Chen", fallback: "KC" },
                  ]}
                />
                <div className="flex items-center gap-3">
                  <Spinner size="sm" />
                  <Spinner size="md" />
                  <Spinner size="lg" />
                </div>
              </div>
              <Surface tone="subtle" radius="surface" padding="md" className="flex flex-col gap-3">
                <ProgressBar value={progress} label="Bundle Compilation" showValue />
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setProgress((p) => Math.max(0, p - 15))}>
                    -15%
                  </Button>
                  <Button size="sm" variant="tonal" onClick={() => setProgress((p) => Math.min(100, p + 15))}>
                    +15%
                  </Button>
                </div>
                <ProgressBar indeterminate label="Syncing Worktree State..." />
              </Surface>
            </div>

            <div className="flex flex-col gap-3">
              <SkeletonAvatarRow />
              <SkeletonText lines={2} />
              <SkeletonCard />
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showAlertsToasts ? (
        <ComponentSpec
          id="spec-alerts-toasts"
          title="Alert, EmptyState & Live Toast Notifications"
          status="New"
          description="Unified semantic Alert banners, EmptyState fallback, and Radix Toast triggers (click any button below to fire live toasts)."
          importSnippet='import { Alert, EmptyState, toast, Toaster } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-4">
            <div className="grid gap-2.5">
              <Alert tone="info" title="Design tokens synchronized">
                Pure white light and cool-neutral dark surfaces are active across all 7 categories.
              </Alert>
              <Alert tone="success" title="All checks passed">
                Typecheck, unit tests, production Vite build, and Go embed checks succeeded.
              </Alert>
              {!dismissedAlert ? (
                <Alert
                  tone="warning"
                  title="Approaching monthly token threshold"
                  onDismiss={() => setDismissedAlert(true)}
                  action={
                    <Button size="sm" variant="secondary" onClick={() => toast({ title: "Opened billing limits" })}>
                      Manage
                    </Button>
                  }
                >
                  82% of workspace monthly quota has been consumed.
                </Alert>
              ) : (
                <Button size="sm" variant="ghost" className="w-fit" onClick={() => setDismissedAlert(false)}>
                  Restore dismissed warning
                </Button>
              )}
              <Alert tone="destructive" title="Connection interrupted">
                WebSocket stream dropped; automatic polling reconciliation is active.
              </Alert>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => toast({ title: "Saved preferences", description: "Synced across all paired devices." })}
              >
                Toast Default
              </Button>
              <Button
                size="sm"
                variant="tonal"
                onClick={() => toast({ title: "Deployed v0.1.39", description: "User App and Dashboard live.", tone: "success" })}
              >
                Toast Success
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toast({ title: "Rate limit approaching", description: "Consider switching to Fast profile.", tone: "warning" })}
              >
                Toast Warning
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => toast({ title: "Approval expired", description: "Re-run the tool call to request fresh consent.", tone: "destructive" })}
              >
                Toast Destructive
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  toast({
                    title: "Memory archived",
                    description: "Removed from active agent recall.",
                    action: {
                      label: "Undo",
                      onClick: () => toast({ title: "Memory restored", tone: "success" }),
                    },
                  })
                }
              >
                Toast with Action
              </Button>
            </div>

            <EmptyState
              icon={<Inbox />}
              title="No pending approvals"
              description="Tool execution requests requiring human review will appear here automatically."
              primaryAction={
                <Button size="sm" variant="primary" onClick={() => toast({ title: "Refreshed queue" })}>
                  Refresh Queue
                </Button>
              }
              secondaryAction={
                <Button size="sm" variant="secondary" onClick={() => toast({ title: "Opened policy docs" })}>
                  View Policy
                </Button>
              }
            />
          </div>
        </ComponentSpec>
      ) : null}
    </div>
  );
}
