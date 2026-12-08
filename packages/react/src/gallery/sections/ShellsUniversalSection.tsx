import { useState } from "react";
import { Layers, LayoutGrid, Shield, SlidersHorizontal, UserCheck } from "lucide-react";
import {
  AppShell,
  AuthShell,
  PageHeader,
  SettingsSection,
  SplitShell,
} from "../../components/shells/index.ts";
import { Badge } from "../../components/ui/badge.tsx";
import { Breadcrumb } from "../../components/ui/breadcrumbs.tsx";
import { Button } from "../../components/ui/button.tsx";
import { DatePicker, DateRangePicker, type DateRangeValue } from "../../components/ui/date-picker.tsx";
import { FileDropzone, type FileChipItem } from "../../components/ui/file-dropzone.tsx";
import { FormField } from "../../components/ui/form-field.tsx";
import { Input } from "../../components/ui/input.tsx";
import { MultiSelect } from "../../components/ui/multi-select.tsx";
import { NavRow } from "../../components/ui/nav-row.tsx";
import { Pagination } from "../../components/ui/pagination.tsx";
import { Stepper } from "../../components/ui/stepper.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Switch } from "../../components/ui/switch.tsx";
import { ComponentSpec } from "../Specimen.tsx";

export interface ShellsUniversalSectionProps {
  showItem: (title: string, keywords: string) => boolean;
}

export function ShellsUniversalSection({ showItem }: ShellsUniversalSectionProps) {
  const [dateVal, setDateVal] = useState<string | null>("2026-12-07");
  const [rangeVal, setRangeVal] = useState<DateRangeValue>({
    start: "2026-12-01",
    end: "2026-12-14",
  });
  const [tags, setTags] = useState<string[]>(["design-tokens", "wcag-aa"]);
  const [step, setStep] = useState(1);
  const [page, setPage] = useState(2);
  const [files, setFiles] = useState<FileChipItem[]>([
    { id: "f-1", name: "tokens.json", sizeLabel: "24 KB", kind: "code", status: "ready" },
  ]);

  const showShells = showItem(
    "Application Shells (AppShell, SplitShell, AuthShell, PageHeader, SettingsSection)",
    "shell app split auth page header settings section layout frame",
  );
  const showUniversal = showItem(
    "Universal Primitives (DatePicker, DateRangePicker, MultiSelect, FileDropzone, Stepper, Breadcrumb, Pagination)",
    "date picker range multi select tags creatable file dropzone stepper breadcrumb pagination",
  );

  if (!showShells && !showUniversal) return null;

  return (
    <div id="cat-shells-universal" className="scroll-mt-16 flex flex-col gap-6">
      {showShells ? (
        <ComponentSpec
          id="spec-application-shells"
          title="Application Shells (AppShell, SplitShell, AuthShell, PageHeader, SettingsSection)"
          status="New"
          description="Five composable, responsive, RTL-safe page and workspace shells built directly on Tabula tokens."
          importSnippet='import { AppShell, SplitShell, AuthShell, PageHeader, SettingsSection } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-6">
            <Surface tone="subtle" radius="surface" padding="md">
              <PageHeader
                breadcrumbs={[
                  { label: "Workspace", href: "#spec-application-shells" },
                  { label: "Settings", href: "#spec-application-shells" },
                  { label: "Design System" },
                ]}
                title="PageHeader"
                badge={<Badge variant="info">v1.0</Badge>}
                description="Structured header with breadcrumbs, badge, actions slot, and responsive layout."
                actions={
                  <>
                    <Button size="sm" variant="secondary">Export</Button>
                    <Button size="sm" variant="primary">Publish</Button>
                  </>
                }
              />
            </Surface>

            <SettingsSection
              title="SettingsSection"
              description="Accessible two-column settings group pairing section metadata with framed controls."
              badge={<Badge variant="ok">AA Verified</Badge>}
              footer={
                <>
                  <Button size="sm" variant="secondary">Cancel</Button>
                  <Button size="sm" variant="primary">Save Changes</Button>
                </>
              }
            >
              <FormField label="Workspace Name" hint="Displayed in headers and exported reports.">
                <Input defaultValue="Tabula Studio" />
              </FormField>
              <Switch
                defaultChecked
                label="Enforce WCAG 2.2 AA contrast gate"
                description="Automatically remediate custom theme tokens before applying."
              />
            </SettingsSection>

            <SplitShell
              ratio="1:2"
              primaryLabel="Navigation list"
              secondaryLabel="Workspace detail"
              primary={
                <div className="flex flex-col gap-1 p-3">
                  <NavRow active leading={<LayoutGrid className="size-4" />}>Overview</NavRow>
                  <NavRow leading={<SlidersHorizontal className="size-4" />}>Tokens</NavRow>
                  <NavRow leading={<Shield className="size-4" />}>Accessibility</NavRow>
                </div>
              }
              secondary={
                <div className="flex flex-col gap-2 p-4">
                  <strong className="text-sm font-semibold text-foreground">SplitShell Workspace</strong>
                  <p className="m-0 text-xs text-muted-foreground">
                    Logical RTL-safe split panes that collapse smoothly into a single column on narrow viewports.
                  </p>
                </div>
              }
            />

            <div className="grid gap-4 xl:grid-cols-2">
              <Surface tone="card" radius="surface" className="flex flex-col overflow-hidden">
                <AppShell
                  className="h-full min-h-56 flex-1"
                  header={
                    <span className="inline-flex items-center gap-2 text-xs font-semibold">
                      <Layers className="size-3.5 text-primary" aria-hidden="true" />
                      <span>AppShell Frame</span>
                    </span>
                  }
                  sidebar={
                    <div className="flex flex-col gap-1">
                      <NavRow density="compact" active>Dashboard</NavRow>
                      <NavRow density="compact">Components</NavRow>
                    </div>
                  }
                >
                  <p className="m-0 text-xs text-muted-foreground">
                    AppShell provides skip-to-content link, collapsible sidebar, mobile Sheet drawer, and sticky header.
                  </p>
                </AppShell>
              </Surface>

              <Surface tone="card" radius="surface" className="overflow-hidden">
                <AuthShell
                  className="min-h-56"
                  brand={
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                      <UserCheck className="size-4 text-primary" aria-hidden="true" />
                      <span>Tabula Workspace</span>
                    </span>
                  }
                  title="Sign in"
                  description="AuthShell frames authentication and onboarding flows cleanly."
                  footer="Protected by passkeys and one-time codes"
                >
                  <FormField label="Work Email">
                    <Input type="email" placeholder="alex@example.com" />
                  </FormField>
                  <Button variant="primary" className="w-full">Continue</Button>
                </AuthShell>
              </Surface>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showUniversal ? (
        <ComponentSpec
          id="spec-universal-primitives"
          title="Universal Primitives (DatePicker, DateRangePicker, MultiSelect, FileDropzone, Stepper, Breadcrumb, Pagination)"
          status="New"
          description="Six universal interactive primitives wired to FormFieldContext, scoped Portals, i18n messages, and logical RTL layout."
          importSnippet='import { DatePicker, DateRangePicker, MultiSelect, FileDropzone, Stepper, Breadcrumb, Pagination } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <FormField label="Release Date" hint="Single-day ISO date picker">
                <DatePicker value={dateVal} onValueChange={setDateVal} />
              </FormField>

              <FormField label="Audit Window" hint="Start & end date range">
                <DateRangePicker value={rangeVal} onValueChange={setRangeVal} />
              </FormField>

              <FormField label="Tags (Searchable + Creatable)" hint="Press Enter to create, Backspace to remove">
                <MultiSelect
                  creatable
                  value={tags}
                  onValueChange={setTags}
                  options={[
                    { value: "design-tokens", label: "Design Tokens" },
                    { value: "wcag-aa", label: "WCAG 2.2 AA" },
                    { value: "rtl", label: "Logical RTL" },
                    { value: "shells", label: "App Shells" },
                  ]}
                />
              </FormField>
            </div>

            <Stepper
              activeStep={step}
              onStepChange={(idx) => setStep(idx)}
              steps={[
                { id: "tokens", title: "Compile Tokens", description: "10-mode WCAG AA" },
                { id: "kit", title: "Build React Kit", description: "Primitives & shells" },
                { id: "audit", title: "Verify Contract", description: "Static + DOM checks" },
              ]}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border-subtle py-3">
              <Breadcrumb
                items={[
                  { label: "Home", href: "#spec-universal-primitives" },
                  { label: "Packages", href: "#spec-universal-primitives" },
                  { label: "@tabula-ui/react" },
                ]}
              />
              <Pagination page={page} totalPages={8} onPageChange={setPage} />
            </div>

            <FileDropzone
              accept=".json,.css,.svg"
              maxBytesLabel="16 KB"
              files={files}
              onFilesSelected={(selected) =>
                setFiles((prev) => [
                  ...prev,
                  ...selected.map((f, i) => ({
                    id: `f-${Date.now()}-${i}`,
                    name: f.name,
                    sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
                    kind: "file" as const,
                    status: "ready" as const,
                  })),
                ])
              }
              onRemoveFile={(id) => setFiles((prev) => prev.filter((item) => item.id !== id))}
            />
          </div>
        </ComponentSpec>
      ) : null}
    </div>
  );
}
