import * as React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  applyThemeToDocument,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  getPairedThemeForMode,
  getPairedThemeId,
  getRegisteredPairedThemes,
  getRegisteredThemeCatalog,
  getThemeMeta,
  isDocumentDark,
  PAIRED_THEMES,
  PairedThemeMenuItems,
  registerThemePack,
  resolveCanonicalThemeId,
  TabulaProvider,
  type ThemePack,
} from "../src/index.ts";

const CUSTOM_PACK: ThemePack = {
  id: "urtext-pack",
  pairedThemes: [
    {
      id: "urtext",
      label: "Urtext",
      shortLabel: "Urtext",
      summary: "Warm sheet parchment light and walnut studio dark",
      swatchVar: "var(--swatch-urtext)",
      lightThemeId: "urtext-light",
      darkThemeId: "urtext-dark",
    },
  ],
  modes: [
    {
      id: "urtext-light",
      pairedTheme: "urtext",
      label: "Urtext (Light)",
      shortLabel: "Urtext Light",
      group: "paired",
      scheme: "light",
      dataTheme: "urtext-light",
      dataAppearance: "light",
      cardTheme: "urtext-light",
      summary: "Warm sheet parchment light",
    },
    {
      id: "urtext-dark",
      pairedTheme: "urtext",
      label: "Urtext (Dark)",
      shortLabel: "Urtext Dark",
      group: "paired",
      scheme: "dark",
      dataTheme: "urtext-dark",
      dataAppearance: "dark",
      cardTheme: "urtext-dark",
      summary: "Walnut studio dark",
    },
  ],
};

describe("Custom ThemePack runtime registry", () => {
  it("registers, ref-counts, resolves, and idempotently unregisters custom themes", () => {
    const baseCount = getRegisteredPairedThemes().length;
    const unregister1 = registerThemePack(CUSTOM_PACK);
    const unregister2 = registerThemePack(CUSTOM_PACK);

    expect(getRegisteredPairedThemes().length).toBe(baseCount + 1);
    expect(getRegisteredThemeCatalog().some((m) => m.id === "urtext-dark")).toBe(true);
    expect(resolveCanonicalThemeId("urtext-light")).toBe("urtext-light");
    expect(getThemeMeta("urtext-dark").scheme).toBe("dark");
    expect(getPairedThemeId("urtext", true)).toBe("urtext-dark");
    expect(getPairedThemeId("urtext", false)).toBe("urtext-light");
    expect(getPairedThemeForMode("urtext-dark")).toBe("urtext");

    const el = document.createElement("div");
    applyThemeToDocument("urtext-dark", el);
    expect(el.getAttribute("data-theme")).toBe("urtext-dark");
    expect(el.getAttribute("data-appearance")).toBe("dark");
    expect(el.classList.contains("dark")).toBe(true);
    expect(isDocumentDark(el)).toBe(true);

    applyThemeToDocument("urtext-light", el);
    expect(isDocumentDark(el)).toBe(false);

    // First unregister keeps count=1
    unregister1();
    expect(resolveCanonicalThemeId("urtext-light")).toBe("urtext-light");
    // Double call is idempotent
    unregister1();
    expect(resolveCanonicalThemeId("urtext-light")).toBe("urtext-light");

    // Second unregister drops custom pack cleanly
    unregister2();
    expect(resolveCanonicalThemeId("urtext-light")).toBeNull();
    expect(getRegisteredPairedThemes().length).toBe(baseCount);
  });

  it("rejects overriding built-in or invalid theme ids", () => {
    expect(() =>
      registerThemePack({
        pairedThemes: [
          {
            ...CUSTOM_PACK.pairedThemes[0]!,
            id: "washi-sumi",
          },
        ],
        modes: [],
      }),
    ).toThrow(/reserved|built-in/);

    expect(() =>
      registerThemePack({
        pairedThemes: [
          {
            ...CUSTOM_PACK.pairedThemes[0]!,
            id: "Bad ID",
          },
        ],
        modes: [],
      }),
    ).toThrow(/Invalid/);
  });

  it("integrates with TabulaProvider themePack in StrictMode and cleans up on unmount", () => {
    const host = document.createElement("div");
    const { unmount } = render(
      <React.StrictMode>
        <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-dark" rootEl={host}>
          <div>studio</div>
        </TabulaProvider>
      </React.StrictMode>,
    );

    expect(host.getAttribute("data-theme")).toBe("urtext-dark");
    expect(host.getAttribute("data-appearance")).toBe("dark");
    expect(host.classList.contains("dark")).toBe(true);
    expect(resolveCanonicalThemeId("urtext-dark")).toBe("urtext-dark");

    unmount();
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
  });

  it("supports custom themes prop in PairedThemeMenuItems while keeping built-in default", () => {
    render(
      <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-light">
        <DropdownMenu open>
          <DropdownMenuTrigger>Theme</DropdownMenuTrigger>
          <DropdownMenuContent>
            <PairedThemeMenuItems
              value="urtext"
              themes={[...PAIRED_THEMES, ...CUSTOM_PACK.pairedThemes]}
              onValueChange={() => {}}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </TabulaProvider>,
    );

    expect(screen.getByText("Urtext")).toBeTruthy();
    expect(screen.getByText("Washi & Sumi")).toBeTruthy();
  });
});
