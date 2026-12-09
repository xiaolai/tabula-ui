import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { render, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TabulaProvider, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../src/index.ts";

const COMPONENTS_CSS = readFileSync(
  resolve(__dirname, "../src/styles/components.css"),
  "utf8",
);
const TOKENS_CSS = readFileSync(
  resolve(__dirname, "../../tokens/dist/web/tokens.css"),
  "utf8",
);

describe("Input & Textarea focus modality & refined bloom contract", () => {
  it("components.css keeps border-color unchanged (--border-field) and lifts with directional bottom-right card shadow on pointer focus + 1.5px neutral bloom on keyboard Tab (zero blue, zero all-around 3px halo)", () => {
    const restingShadowIdx = COMPONENTS_CSS.indexOf("box-shadow: var(--shadow-field);");
    const focusVisibleIdx = COMPONENTS_CSS.indexOf('[data-slot="input"]:focus-visible');
    expect(restingShadowIdx).toBeGreaterThan(-1);
    expect(restingShadowIdx).toBeLessThan(focusVisibleIdx);
    expect(COMPONENTS_CSS).toContain("box-shadow: var(--shadow-field-hover);");
    expect(COMPONENTS_CSS).toContain("box-shadow: var(--shadow-xs);");
    expect(COMPONENTS_CSS).toContain("box-shadow: 0 0 0 1.5px var(--focus-bloom-neutral), var(--shadow-field-focus);");
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] [data-slot="textarea"]:not([aria-invalid="true"]):focus');
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] [data-slot="input"]:not([aria-invalid="true"]):focus');
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] .tb-composer-shell:focus-within');

    // Directional bottom-right card elevation shadow tokens: ZERO all-around 0 0 0 3px halo
    expect(TOKENS_CSS).toContain("--tb-shadow-field-focus: 2px 4px 12px -2px rgba(15, 23, 42, 0.11), 1px 2px 4px -1px rgba(15, 23, 42, 0.06);");
    expect(TOKENS_CSS).toContain("--tb-shadow-field-focus: 2px 6px 16px -2px rgba(0, 0, 0, 0.48), 1px 2px 6px -1px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.05);");
    expect(TOKENS_CSS).not.toContain("0 0 0 3px");

    // Form-field pointer & keyboard focus blocks preserve border-color: var(--border-field) unchanged (zero darkening, zero blue)
    const formPointerBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('[data-slot="input"]:focus:not(:focus-visible)'),
      COMPONENTS_CSS.indexOf('[data-slot="input"]:focus-visible'),
    );
    expect(formPointerBlock).toContain("border-color: var(--border-field);");
    expect(formPointerBlock).toContain("box-shadow: var(--shadow-field-focus);");
    expect(formPointerBlock).not.toContain("--border-field-focus");
    expect(formPointerBlock).not.toContain("--primary");
    expect(formPointerBlock).not.toContain("--focus-bloom-accent");

    const formFocusBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('[data-slot="input"]:focus-visible'),
      COMPONENTS_CSS.indexOf('html[data-tb-input-modality="pointer"]'),
    );
    expect(formFocusBlock).toContain("border-color: var(--border-field);");
    expect(formFocusBlock).toContain("box-shadow: 0 0 0 1.5px var(--focus-bloom-neutral), var(--shadow-field-focus);");
    expect(formFocusBlock).not.toContain("--border-field-focus");
    expect(formFocusBlock).not.toContain("--primary");
    expect(formFocusBlock).not.toContain("--focus-bloom-accent");

    const pointerOverrideBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('html[data-tb-input-modality="pointer"]'),
      COMPONENTS_CSS.indexOf('[data-slot="terminal"] [data-slot="icon-button"]:focus-visible'),
    );
    expect(pointerOverrideBlock).toContain("border-color: var(--border-field);");
    expect(pointerOverrideBlock).toContain("box-shadow: var(--shadow-field-focus);");
    expect(pointerOverrideBlock).not.toContain("--border-field-focus");
    expect(pointerOverrideBlock).not.toContain("--primary");

    // Menu / select items must use borderless neutral tonal pill highlight (zero blue, zero charcoal box)
    const menuItemBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('[data-slot="menu-item"]:focus,'),
      COMPONENTS_CSS.indexOf('[data-slot="menu-item"][data-tone="destructive"]'),
    );
    expect(menuItemBlock).toContain('[data-slot="menu-item"]:focus,');
    expect(menuItemBlock).toContain("outline: 0;");
    expect(menuItemBlock).toContain("border-color: transparent;");
    expect(menuItemBlock).toContain("background-color: var(--accent);");
    expect(menuItemBlock).toContain("color: var(--accent-foreground);");
    expect(menuItemBlock).toContain("box-shadow: none;");
    expect(menuItemBlock).not.toContain("--btn-tonal-bg");
    expect(menuItemBlock).not.toContain("--focus-bloom-neutral");
    // Floating popover/select/menu surfaces carry refined glass blur + concentric 12px radius
    expect(COMPONENTS_CSS).toContain("backdrop-filter: blur(16px);");
    expect(COMPONENTS_CSS).toContain("border-radius: 12px;");
  });

  it("SelectItem and Textarea carry explicit zero-outline classes so browser focus boxes never appear", () => {
    const { container, unmount } = render(
      <TabulaProvider theme="washi">
        <Textarea aria-label="Persona" />
        <Select defaultValue="scientists" open>
          <SelectTrigger aria-label="Role set">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="scientists">Scientists</SelectItem>
          </SelectContent>
        </Select>
      </TabulaProvider>,
    );

    const textarea = container.querySelector('[data-slot="textarea"]');
    expect(textarea?.className).toContain("border-border-field");
    expect(textarea?.className).not.toContain("hover:border-border-field-hover");
    expect(textarea?.className).not.toContain("focus:border-border-field-focus");
    expect(textarea?.className).not.toContain("shadow-[var(--shadow-field)]");
    expect(textarea?.className).not.toContain("focus:border-primary");
    expect(textarea?.className).toContain("outline-none");
    expect(textarea?.className).toContain("focus:outline-none");
    expect(textarea?.className).toContain("focus-visible:outline-none");

    const option = document.querySelector('[data-slot="menu-item"]');
    expect(option?.className).toContain("focus:bg-accent");
    expect(option?.className).toContain("focus:text-accent-foreground");
    expect(option?.className).not.toContain("btn-tonal-bg");
    expect(option?.className).toContain("outline-none");
    expect(option?.className).toContain("focus:outline-none");
    expect(option?.className).toContain("focus-visible:outline-none");
    expect(option?.className).toContain("ring-0");
    expect(option?.className).toContain("border-0");
    unmount();
  });

  it("TabulaProvider tracks pointerdown vs keyboard navigation modality cleanly on <html>", () => {
    document.documentElement.removeAttribute("data-tb-input-modality");

    const { getByLabelText, unmount } = render(
      <TabulaProvider theme="washi">
        <Input aria-label="Agent Name" />
        <Textarea aria-label="Persona" />
      </TabulaProvider>,
    );

    const textarea = getByLabelText("Persona");
    // Pointer click sets modality to "pointer"
    fireEvent.pointerDown(textarea);
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBe("pointer");

    // Typing regular characters, Enter, or Arrow keys while editing inside <textarea> stays in pointer mode
    fireEvent.keyDown(textarea, { key: "a" });
    fireEvent.keyDown(textarea, { key: "Enter" });
    fireEvent.keyDown(textarea, { key: "ArrowLeft" });
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBe("pointer");

    // Pressing Tab always switches immediately to "keyboard" so keyboard focus bloom renders
    fireEvent.keyDown(textarea, { key: "Tab" });
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBe("keyboard");

    // Pointer click again switches back to "pointer", then non-text ArrowDown switches to "keyboard"
    fireEvent.pointerDown(document.body);
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBe("pointer");
    fireEvent.keyDown(document.body, { key: "ArrowDown" });
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBe("keyboard");

    // Unmount restores prior attribute state cleanly
    unmount();
    expect(document.documentElement.getAttribute("data-tb-input-modality")).toBeNull();
  });
});
