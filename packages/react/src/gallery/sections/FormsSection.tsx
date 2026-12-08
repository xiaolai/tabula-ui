import { useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { Combobox } from "../../components/ui/combobox.tsx";
import { FileDropzone, type FileChipItem } from "../../components/ui/file-dropzone.tsx";
import { FormField } from "../../components/ui/form-field.tsx";
import { Input } from "../../components/ui/input.tsx";
import { RadioCard, RadioGroup, RadioGroupItem } from "../../components/ui/radio-group.tsx";
import { SearchInput } from "../../components/ui/search-input.tsx";
import { SecretInput } from "../../components/ui/secret-input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select.tsx";
import { Slider } from "../../components/ui/slider.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Switch } from "../../components/ui/switch.tsx";
import { Textarea } from "../../components/ui/textarea.tsx";
import { ComponentSpec } from "../Specimen.tsx";

export interface FormsSectionProps {
  showItem: (name: string, keywords: string) => boolean;
}

const AGENT_OPTIONS = [
  { value: "maya", label: "Maya Lin", description: "Planner & Release Ops" },
  { value: "devon", label: "Devon Park", description: "Principal Architect" },
  { value: "sora", label: "Sora Sato", description: "Lead Systems Engineer" },
  { value: "elena", label: "Elena Ortiz", description: "Infrastructure & Ops" },
] as const;

export function FormsSection({ showItem }: FormsSectionProps) {
  const [email, setEmail] = useState("alex@example.com");
  const [searchVal, setSearchVal] = useState("");
  const [apiKey, setApiKey] = useState("tb_example_placeholder_value");
  const [notes, setNotes] = useState("Auto-sizing textarea with tabular character counter.");
  const [region, setRegion] = useState("us-west-2");
  const [agentPick, setAgentPick] = useState("maya");
  const [streamEnabled, setStreamEnabled] = useState(true);
  const [compactMode, setCompactMode] = useState(false);
  const [checks, setChecks] = useState({ web: true, apple: true, android: false });
  const [engine, setEngine] = useState("pro");
  const [temperature, setTemperature] = useState([65]);
  const [files, setFiles] = useState<FileChipItem[]>([
    { id: "f1", name: "architecture.pdf", sizeLabel: "248 KB", status: "ready" },
    { id: "f2", name: "budget.csv", sizeLabel: "18 KB", status: "failed", error: "Network reset" },
  ]);

  const showTextInputs = showItem("Input, SearchInput, SecretInput & Textarea", "input search secret password api key textarea form field");
  const showPickers = showItem("Select, Combobox, Switch, Checkbox, Radio & Slider", "select combobox switch checkbox indeterminate radio card slider");
  const showDropzone = showItem("FileDropzone & FileChip Queue", "file dropzone upload chip drag drop retry");

  if (!showTextInputs && !showPickers && !showDropzone) return null;

  const allChecked = checks.web && checks.apple && checks.android;
  const someChecked = (checks.web || checks.apple || checks.android) && !allChecked;

  const simulateUpload = () => {
    const id = `sim-${Date.now()}`;
    setFiles((prev) => [
      ...prev,
      { id, name: `trace-${prev.length + 1}.json`, sizeLabel: "42 KB", status: "uploading" },
    ]);
    setTimeout(() => {
      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, status: "ready" } : f)),
      );
    }, 850);
  };

  return (
    <div id="cat-forms" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Forms &amp; Inputs
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          Accessible form fields with clear focus states, never-blocked paste, searchable Combobox, Radix toggles, and upload queues.
        </p>
      </div>

      {showTextInputs ? (
        <ComponentSpec
          id="spec-text-inputs"
          title="Input, SearchInput, SecretInput, Textarea & FormField"
          status="Upgraded"
          description="Control and pill inputs, clearable search bar, revealable/copyable secret field, and auto-resizing textarea with live counter."
          importSnippet='import { Input, SearchInput, SecretInput, Textarea, FormField } from "@tabula-ui/react";'
        >
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="Account Email"
              required
              hint="Used for one-time sign-in codes."
              error={email && !email.includes("@") ? "Enter a valid email address." : null}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="email"
                  value={email}
                  invalid={invalid}
                  aria-describedby={describedBy}
                  leadingIcon={<Mail className="size-3.5" />}
                  onChange={(ev) => setEmail(ev.target.value)}
                />
              )}
            </FormField>

            <FormField label="Quick Search (Pill)" hint={searchVal ? `Filtering: "${searchVal}"` : "Try typing to reveal the circular clear button."}>
              {({ id }) => (
                <SearchInput
                  id={id}
                  value={searchVal}
                  onValueChange={setSearchVal}
                  shortcutHint="⌘K"
                  placeholder="Search agents, nodes, or tokens..."
                />
              )}
            </FormField>

            <FormField label="API Key (SecretInput)" hint="Paste is always enabled; circular eye & copy icons.">
              {({ id }) => (
                <SecretInput
                  id={id}
                  value={apiKey}
                  copyable
                  onChange={(ev) => setApiKey(ev.target.value)}
                />
              )}
            </FormField>

            <FormField label="Release Notes (Auto-Resize Textarea)">
              {({ id }) => (
                <Textarea
                  id={id}
                  autoResize
                  maxRows={5}
                  maxLength={240}
                  showCount
                  value={notes}
                  onChange={(ev) => setNotes(ev.target.value)}
                />
              )}
            </FormField>
          </div>
        </ComponentSpec>
      ) : null}

      {showPickers ? (
        <ComponentSpec
          id="spec-pickers-toggles"
          title="Select, Combobox, Switch, Checkbox, RadioGroup & Slider"
          status="New"
          description="Radix-powered pickers, searchable agent Combobox, capsule Switch, indeterminate Checkbox, selectable RadioCard tiles, and live Slider."
          importSnippet='import { Select, Combobox, Switch, Checkbox, RadioGroup, RadioCard, Slider } from "@tabula-ui/react";'
        >
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-foreground">Region (Select)</span>
                  <Select value={region} onValueChange={setRegion}>
                    <SelectTrigger aria-label="Region">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="us-west-2">us-west-2 (Oregon)</SelectItem>
                      <SelectItem value="us-east-1">us-east-1 (Virginia)</SelectItem>
                      <SelectItem value="ap-northeast-1">ap-northeast-1 (Tokyo)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-foreground">Agent (Combobox)</span>
                  <Combobox
                    value={agentPick}
                    onValueChange={setAgentPick}
                    options={AGENT_OPTIONS}
                    ariaLabel="Select agent"
                    searchPlaceholder="Filter agents..."
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] bg-surface-subtle p-3.5">
                <Switch
                  checked={streamEnabled}
                  onCheckedChange={setStreamEnabled}
                  label="Live WebSocket Streaming"
                  description="Stream reasoning, tool activity, and replies token-by-token."
                />
                <Switch
                  size="sm"
                  checked={compactMode}
                  onCheckedChange={setCompactMode}
                  label="Compact Density"
                  description="Tighter row padding for high-density operator tables."
                />
              </div>

              <Surface tone="card" className="flex flex-col gap-2 p-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                  <Checkbox
                    checked={allChecked ? true : someChecked ? "indeterminate" : false}
                    onCheckedChange={(next) => {
                      const val = next === true;
                      setChecks({ web: val, apple: val, android: val });
                    }}
                  />
                  <span>All Target Platforms (Indeterminate Parent)</span>
                </label>
                <div className="flex flex-wrap items-center gap-4 ps-6 pt-1 text-xs text-foreground">
                  {(["web", "apple", "android"] as const).map((k) => (
                    <label key={k} className="flex cursor-pointer items-center gap-1.5 capitalize">
                      <Checkbox
                        checked={checks[k]}
                        onCheckedChange={(next) => setChecks((prev) => ({ ...prev, [k]: next === true }))}
                      />
                      <span>{k}</span>
                    </label>
                  ))}
                </div>
              </Surface>
            </div>

            <div className="flex flex-col gap-4">
              <RadioGroup value={engine} onValueChange={setEngine} aria-label="Reasoning tier">
                <RadioCard
                  value="pro"
                  title="Pro Reasoning"
                  description="Deep multi-step architectural planning and verification."
                  badge={<Badge variant="tonal">Recommended</Badge>}
                />
                <RadioCard
                  value="fast"
                  title="Fast Flash"
                  description="Sub-second responses for routine lookups and triage."
                />
                <div className="flex items-center gap-4 pt-2 text-xs text-foreground">
                  <label className="flex cursor-pointer items-center gap-2">
                    <RadioGroupItem value="pro" />
                    <span>Pro</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <RadioGroupItem value="fast" />
                    <span>Fast</span>
                  </label>
                </div>
              </RadioGroup>

              <div className="rounded-[var(--radius-surface)] bg-surface-subtle p-4">
                <Slider
                  label="Token Budget Allocation"
                  value={temperature}
                  onValueChange={setTemperature}
                  min={0}
                  max={100}
                  step={5}
                  formatValue={(v) => `${v}%`}
                />
              </div>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showDropzone ? (
        <ComponentSpec
          id="spec-file-dropzone"
          title="FileDropzone & FileChip Queue"
          status="New"
          description="Drag-and-drop upload surface with live uploading, ready, and retryable failed file chips."
          importSnippet='import { FileDropzone, FileChip } from "@tabula-ui/react";'
          actions={
            <Button size="sm" variant="tonal" onClick={simulateUpload}>
              Simulate Upload
            </Button>
          }
        >
          <FileDropzone
            accept=".png,.pdf,.csv,.json"
            maxFiles={5}
            maxBytesLabel="10 MB"
            files={files}
            onFilesSelected={(picked) =>
              setFiles((prev) => [
                ...prev,
                ...picked.map((f, idx) => ({
                  id: `picked-${Date.now()}-${idx}`,
                  name: f.name,
                  sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
                  status: "ready" as const,
                })),
              ])
            }
            onRetryFile={(id) => {
              setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "uploading", error: null } : f)));
              setTimeout(() => {
                setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "ready" } : f)));
              }, 700);
            }}
            onRemoveFile={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
          />
        </ComponentSpec>
      ) : null}
    </div>
  );
}
