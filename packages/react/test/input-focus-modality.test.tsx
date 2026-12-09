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

describe("Input & Textarea focus modality & refined bloom contract", () => {
  it("components.css uses 1.5px --focus-bloom-accent on keyboard focus and 1px --primary hairline on pointer focus", () => {
    expect(COMPONENTS_CSS).toContain("box-shadow: 0 0 0 1.5px var(--focus-bloom-accent);");
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] [data-slot="textarea"]:not([aria-invalid="true"]):focus');
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] [data-slot="input"]:not([aria-invalid="true"]):focus');
    expect(COMPONENTS_CSS).toContain('html[data-tb-input-modality="pointer"] .tb-composer-shell:focus-within');
    // Form-field :focus-visible block must not use harsh charcoal --focus-bloom-neutral
    const formFocusBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('[data-slot="input"]:focus-visible'),
      COMPONENTS_CSS.indexOf('html[data-tb-input-modality="pointer"]'),
    );
    expect(formFocusBlock).toContain("border-color: var(--primary);");
    expect(formFocusBlock).toContain("box-shadow: 0 0 0 1.5px var(--focus-bloom-accent);");
    expect(formFocusBlock).not.toContain("--focus-bloom-neutral");
    // Menu / select items must use borderless tonal highlight on :focus, :focus-visible & [data-highlighted] (no harsh charcoal box)
    const menuItemBlock = COMPONENTS_CSS.slice(
      COMPONENTS_CSS.indexOf('[data-slot="menu-item"]:focus,'),
      COMPONENTS_CSS.indexOf('[data-slot="menu-item"][data-tone="destructive"]'),
    );
    expect(menuItemBlock).toContain('[data-slot="menu-item"]:focus,');
    expect(menuItemBlock).toContain("outline: 0;");
    expect(menuItemBlock).toContain("border-color: transparent;");
    expect(menuItemBlock).toContain("background-color: var(--btn-tonal-bg);");
    expect(menuItemBlock).toContain("color: var(--btn-tonal-fg);");
    expect(menuItemBlock).toContain("box-shadow: none;");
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
    expect(textarea?.className).toContain("outline-none");
    expect(textarea?.className).toContain("focus:outline-none");
    expect(textarea?.className).toContain("focus-visible:outline-none");

    const option = document.querySelector('[data-slot="menu-item"]');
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
