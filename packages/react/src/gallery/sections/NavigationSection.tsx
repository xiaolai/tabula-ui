import { useState } from "react";
import { Bot, MessageSquare, PanelLeft, Settings, User as UserIcon } from "lucide-react";
import { ContactRow } from "../../components/ContactRow.tsx";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../components/ui/accordion.tsx";
import { Breadcrumbs } from "../../components/ui/breadcrumbs.tsx";
import { IconButton } from "../../components/ui/icon-button.tsx";
import { MobileBottomNav } from "../../components/ui/mobile-bottom-nav.tsx";
import { LoadOlderButton, Pagination } from "../../components/ui/pagination.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs.tsx";
import { TopHeader } from "../../components/ui/top-header.tsx";
import { toast } from "../../components/ui/toast.tsx";
import { ComponentSpec } from "../Specimen.tsx";

export interface NavigationSectionProps {
  showItem: (name: string, keywords: string) => boolean;
}

export function NavigationSection({ showItem }: NavigationSectionProps) {
  const [page, setPage] = useState(2);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [mobileTab, setMobileTab] = useState("chat");
  const [activeContact, setActiveContact] = useState("maya");

  const showHeaderTabs = showItem("TopHeader, Tabs & Breadcrumbs", "header navigation tabs pill underline breadcrumbs");
  const showPagination = showItem("Pagination, MobileBottomNav & ContactRow", "pagination load older mobile bottom nav contact row sidebar");
  const showAccordion = showItem("Accordion", "accordion collapsible disclosure faq settings");

  if (!showHeaderTabs && !showPagination && !showAccordion) return null;

  return (
    <div id="cat-navigation" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Navigation &amp; Chrome
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          Frosted TopHeader, Pill &amp; Underline Tabs, Breadcrumbs, Pagination, MobileBottomNav, ContactRow address book rows, and Radix Accordion.
        </p>
      </div>

      {showHeaderTabs ? (
        <ComponentSpec
          id="spec-header-tabs"
          title="TopHeader, Tabs (Pill & Underline) & Breadcrumbs"
          status="Upgraded"
          description="48px sticky frosted header, semantic breadcrumb trail, and dual-variant Radix Tabs."
          importSnippet='import { TopHeader, Breadcrumbs, Tabs, TabsList, TabsTrigger, TabsContent } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-5">
            <Surface tone="card" className="overflow-hidden">
              <TopHeader
                sticky={false}
                scrolled
                leading={
                  <IconButton ariaLabel="Toggle sidebar" tooltip="Toggle sidebar">
                    <PanelLeft aria-hidden="true" />
                  </IconButton>
                }
                title="Maya Lin"
                subtitle="Planner & Release Ops"
                trailing={
                  <IconButton
                    ariaLabel="Workspace settings"
                    tooltip="Settings"
                    onClick={() => toast({ title: "Opened settings" })}
                  >
                    <Settings aria-hidden="true" />
                  </IconButton>
                }
              />
            </Surface>

            <Breadcrumbs
              items={[
                { label: "Platform", onClick: () => toast({ title: "Navigated to Platform" }) },
                { label: "Agents", onClick: () => toast({ title: "Navigated to Agents" }) },
                { label: "Maya Lin" },
              ]}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <Tabs defaultValue="overview" variant="pill">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="models">Models</TabsTrigger>
                  <TabsTrigger value="usage">Usage</TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  Pill tabs nest concentrically inside a rounded-full muted track.
                </TabsContent>
                <TabsContent value="models" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  Switch active LLM profiles per agent or per message.
                </TabsContent>
                <TabsContent value="usage" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  Token usage metrics with tabular numeric alignment.
                </TabsContent>
              </Tabs>

              <Tabs defaultValue="profile" variant="underline">
                <TabsList>
                  <TabsTrigger value="profile">Profile</TabsTrigger>
                  <TabsTrigger value="machines">Machines</TabsTrigger>
                  <TabsTrigger value="sessions">Sessions</TabsTrigger>
                </TabsList>
                <TabsContent value="profile" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  Underline tabs sit cleanly along a whisper-thin hairline border.
                </TabsContent>
                <TabsContent value="machines" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  2 paired workstations online and healthy.
                </TabsContent>
                <TabsContent value="sessions" className="rounded-[var(--radius-control)] bg-surface-subtle p-3 text-xs text-muted-foreground">
                  3 active authenticated browser sessions.
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showPagination ? (
        <ComponentSpec
          id="spec-pagination-chrome"
          title="Pagination, MobileBottomNav & ContactRow"
          status="New"
          description="Tabular pagination with circular arrows, chat LoadOlderButton, safe-area MobileBottomNav, and Agent Contacts address book rows."
          importSnippet='import { Pagination, LoadOlderButton, MobileBottomNav, ContactRow } from "@tabula-ui/react";'
        >
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Pagination page={page} totalPages={9} onPageChange={setPage} />
                <span className="font-mono text-xs text-muted-foreground tb-tabular">
                  Page {page} / 9
                </span>
              </div>
              <div>
                <LoadOlderButton
                  loading={loadingOlder}
                  onClick={() => {
                    setLoadingOlder(true);
                    setTimeout(() => setLoadingOlder(false), 750);
                  }}
                />
              </div>
              <Surface tone="card" className="overflow-hidden">
                <MobileBottomNav
                  activeId={mobileTab}
                  onSelect={setMobileTab}
                  items={[
                    { id: "chat", label: "Chat", icon: <MessageSquare aria-hidden="true" />, badgeDot: true },
                    { id: "agent", label: "Agent", icon: <Bot aria-hidden="true" /> },
                    { id: "account", label: "Account", icon: <UserIcon aria-hidden="true" /> },
                  ]}
                />
              </Surface>
            </div>

            <Surface tone="card" className="flex flex-col gap-1 border-sidebar-border bg-sidebar p-2">
              <ContactRow
                name="Maya Lin"
                preview="Planner & Release Ops"
                timeLabel="Now"
                status="starting"
                isPrimary
                needsInput
                unreadCount={2}
                active={activeContact === "maya"}
                onClick={() => setActiveContact("maya")}
              />
              <ContactRow
                name="Devon Park"
                preview="Principal Architect"
                timeLabel="4m"
                status="ready"
                monogram="DP"
                active={activeContact === "devon"}
                onClick={() => setActiveContact("devon")}
              />
              <ContactRow
                name="Sora Sato"
                preview="Lead Systems Engineer"
                timeLabel="18m"
                status="ready"
                monogram="SS"
                active={activeContact === "sora"}
                onClick={() => setActiveContact("sora")}
              />
            </Surface>
          </div>
        </ComponentSpec>
      ) : null}

      {showAccordion ? (
        <ComponentSpec
          id="spec-accordion"
          title="Accordion"
          status="New"
          description="Radix Accordion for structured settings and progressive disclosure."
          importSnippet='import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@tabula-ui/react";'
        >
          <Accordion type="single" collapsible defaultValue="tokens" className="w-full">
            <AccordionItem value="tokens">
              <AccordionTrigger>How does Pure White Light &amp; Cool Dark theming work?</AccordionTrigger>
              <AccordionContent>
                Every component references semantic CSS custom properties defined in primitives.css and mapped through Tailwind v4 @theme inline, guaranteeing instant theme switches with zero hardcoded hex values.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="motion">
              <AccordionTrigger>What motion physics rules apply to overlays and palettes?</AccordionTrigger>
              <AccordionContent>
                Micro-interactions use compositor-friendly transform and opacity (120–180ms), while 100+/day power triggers like the ⌘K Command Palette open at 0ms for instant responsiveness.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="zero-fetch">
              <AccordionTrigger>Does /__ui-components ever hit /v0/ or /v1/ APIs?</AccordionTrigger>
              <AccordionContent>
                Never. Both User and Operator apps check isUiComponentsShowcase() before bootstrapping auth or API clients and lazy-load @tabula-ui/react/gallery on demand.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </ComponentSpec>
      ) : null}
    </div>
  );
}
