import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AppShell,
  AuthShell,
  Breadcrumb,
  DatePicker,
  DateRangePicker,
  FileDropzone,
  FormField,
  MultiSelect,
  PageHeader,
  Pagination,
  SettingsSection,
  SplitShell,
  Stepper,
} from "../src/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

describe("5 Application Shells", () => {
  it("renders AppShell, SplitShell, AuthShell, PageHeader, and SettingsSection with landmarks & data-slots", () => {
    const { container } = render(
      <div>
        <AppShell header={<span>Header</span>} sidebar={<span>Nav</span>} inspector={<span>Inspector</span>}>
          <PageHeader
            breadcrumbs={[{ label: "Home", href: "/" }, { label: "Settings" }]}
            title="Workspace Settings"
            description="Configure global defaults"
          />
          <SettingsSection title="Security" description="Access rules">
            <span>Controls</span>
          </SettingsSection>
          <SplitShell primary={<div>Left Pane</div>} secondary={<div>Right Pane</div>} />
        </AppShell>
        <AuthShell title="Sign In" description="Welcome back">
          <span>Form</span>
        </AuthShell>
      </div>,
    );

    expect(container.querySelector('[data-slot="app-shell"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="split-shell"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="auth-shell"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="page-header"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="settings-section"]')).not.toBeNull();
    expect(screen.getByText("Skip to content")).toBeInTheDocument();
  });
});

describe("6 Universal Primitives", () => {
  it("DatePicker selects and clears an ISO date", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FormField label="Start Date">
        <DatePicker defaultValue="2026-12-07" onValueChange={onChange} />
      </FormField>,
    );

    const trigger = screen.getByLabelText("Start Date");
    await user.click(trigger);
    const day15 = document.querySelector('[data-date="2026-12-15"]') as HTMLButtonElement;
    expect(day15).not.toBeNull();
    await user.click(day15);
    expect(onChange).toHaveBeenCalledWith("2026-12-15");

    await user.click(screen.getByRole("button", { name: "Clear date" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("DateRangePicker selects a start and end range", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateRangePicker onValueChange={onChange} />);

    const trigger = screen.getByRole("button", { name: /Select date range/i });
    await user.click(trigger);
    const days = document.querySelectorAll<HTMLButtonElement>('[data-slot="calendar-day"]');
    expect(days.length).toBeGreaterThan(15);
    await user.click(days[4]!);
    await user.click(days[10]!);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        end: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    );
  });

  it("MultiSelect supports search, creatable tags, and Backspace remove", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <FormField label="Labels">
        <MultiSelect
          creatable
          defaultValue={["a"]}
          onValueChange={onValueChange}
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
          ]}
        />
      </FormField>,
    );

    const input = screen.getByLabelText("Labels");
    await user.click(input);
    await user.type(input, "Gamma{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "Gamma"]);

    // Backspace with empty input removes last tag
    await user.keyboard("{Backspace}");
    expect(onValueChange).toHaveBeenLastCalledWith(["a"]);
  });

  it("Stepper, Breadcrumb, Pagination, and FileDropzone render cleanly with ARIA & RTL", async () => {
    const user = userEvent.setup();
    const onStep = vi.fn();
    const onPage = vi.fn();
    const onRemove = vi.fn();

    render(
      <div>
        <Stepper
          activeStep={1}
          onStepChange={onStep}
          steps={[
            { id: "1", title: "One" },
            { id: "2", title: "Two" },
            { id: "3", title: "Three" },
          ]}
        />
        <Breadcrumb items={[{ label: "Root", href: "/" }, { label: "Leaf" }]} />
        <Pagination page={2} totalPages={5} onPageChange={onPage} />
        <FileDropzone
          onFilesSelected={() => {}}
          files={[{ id: "f1", name: "spec.md", status: "ready" }]}
          onRemoveFile={onRemove}
        />
      </div>,
    );

    expect(screen.getByText("Two").closest("button")).toHaveAttribute("aria-current", "step");
    await user.click(screen.getByText("Three"));
    expect(onStep).toHaveBeenCalledWith(2, expect.objectContaining({ id: "3" }));

    expect(screen.getByText("Leaf")).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPage).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole("button", { name: "Remove spec.md" }));
    expect(onRemove).toHaveBeenCalledWith("f1");
  });
});

const FORBIDDEN_BRAND_STR = ["leg", "iod"].join("");
const FORBIDDEN_BRAND_RE = new RegExp(
  [
    ["leg", "iod"].join(""),
    ["leg", "ion"].join(""),
    ["grav", "itas"].join(""),
    `\\b${["pe", "le"].join("")}\\b`,
  ].join("|"),
  "i",
);

describe("P1-10, P1-11, P1-17, P1-18: Compiled CSS, Zero Upstream Brand, 100% Logical RTL & Root Bundle Graph Hygiene", () => {
  it("compiled dist/styles.css wraps slot rules in @layer components, includes forced-colors & coarse pointer rules, and zero upstream brand/--lg-", () => {
    const cssPath = path.join(pkgRoot, "dist/styles.css");
    expect(fs.existsSync(cssPath), "dist/styles.css must exist (run build first)").toBe(true);
    const css = fs.readFileSync(cssPath, "utf8");
    expect(css).toContain("@layer components");
    expect(css).toContain("--focus-bloom-accent");
    expect(css).toContain("--focus-bloom-destructive");
    expect(css).toContain("--focus-bloom-neutral");
    expect(css).toContain("forced-colors:active");
    expect(css).toContain("pointer:coarse");
    expect(css.toLowerCase()).not.toContain(FORBIDDEN_BRAND_STR);
    expect(css).not.toContain("--lg-");
  });

  it("packages/react/src has 0 occurrences of upstream brand and 0 physical RTL classes", () => {
    const srcDir = path.join(pkgRoot, "src");
    const walk = (dir: string): string[] => {
      let out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out = out.concat(walk(full));
        else if (/\.(ts|tsx|css)$/.test(full)) out.push(full);
      }
      return out;
    };

    const physicalRe = /(?:^|["'`\s:])(ml-|mr-|pl-|pr-|left-|right-|border-l(?:$|[\s-])|border-r(?:$|[\s-])|text-left|text-right|-ml-|-mr-)/;
    const brandHits: string[] = [];
    const rtlHits: string[] = [];

    for (const file of walk(srcDir)) {
      const content = fs.readFileSync(file, "utf8");
      if (FORBIDDEN_BRAND_RE.test(content)) brandHits.push(path.relative(pkgRoot, file));
      if (file.endsWith(".tsx") || file.endsWith(".ts")) {
        const lines = content.split("\n");
        lines.forEach((line, idx) => {
          // Ignore prose phrase "right-click" or comments
          const stripped = line.replace(/right-click/gi, "").replace(/\/\/.*$/, "");
          if (physicalRe.test(stripped)) {
            rtlHits.push(`${path.relative(pkgRoot, file)}:${idx + 1}: ${line.trim()}`);
          }
        });
      }
    }

    expect(brandHits).toEqual([]);
    expect(rtlHits).toEqual([]);
  });

  it("P1-18: root '.' bundle graph (dist/index.js + all transitive chunks) contains 0 bytes of Mermaid, Recharts, Studio, or Pele", () => {
    const distDir = path.join(pkgRoot, "dist");
    const visited = new Set<string>();
    const queue = [path.join(distDir, "index.js")];
    const importRe = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["'](\.[^"']+\.js)["']/g;

    let combinedRootGraph = "";
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const code = fs.readFileSync(current, "utf8");
      combinedRootGraph += `\n/* ${path.basename(current)} */\n${code}`;

      let m: RegExpExecArray | null;
      while ((m = importRe.exec(code)) !== null) {
        const dep = path.resolve(path.dirname(current), m[1]!);
        if (fs.existsSync(dep) && !visited.has(dep)) {
          queue.push(dep);
        }
      }
    }

    expect(visited.size).toBeGreaterThan(0);
    expect(combinedRootGraph).not.toMatch(/\bmermaid\b/i);
    expect(combinedRootGraph).not.toMatch(/\brecharts\b/i);
    expect(combinedRootGraph).not.toContain("DisplayProfileStudio");
    expect(combinedRootGraph).not.toContain("tabula-display-profile.v1");
    expect(combinedRootGraph).not.toMatch(/\bpele\b/i);
    expect(combinedRootGraph).not.toMatch(FORBIDDEN_BRAND_RE);
  });
});
