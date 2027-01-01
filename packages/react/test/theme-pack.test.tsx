import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UiGalleryPage } from "../src/gallery/index.ts";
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
  loadStoredQuickTheme,
  PAIRED_THEMES,
  PairedThemeMenuItems,
  registerThemePack,
  resolveCanonicalThemeId,
  saveStoredQuickTheme,
  subscribeQuickThemeStorage,
  TabulaProvider,
  useThemePacks,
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

const OVERLAPPING_PACK: ThemePack = {
  id: "urtext-override-pack",
  pairedThemes: [
    {
      id: "urtext",
      label: "Urtext Night Edition",
      shortLabel: "Urtext+",
      summary: "Overlapping urtext pair with alternate mode ids",
      swatchVar: "var(--swatch-urtext)",
      lightThemeId: "urtext-day",
      darkThemeId: "urtext-night",
    },
  ],
  modes: [
    {
      id: "urtext-day",
      pairedTheme: "urtext",
      label: "Urtext (Day)",
      shortLabel: "Urtext Day",
      group: "paired",
      scheme: "light",
      dataTheme: "urtext-day",
      dataAppearance: "light",
      cardTheme: "urtext-day",
      summary: "Day variant",
    },
    {
      id: "urtext-night",
      pairedTheme: "urtext",
      label: "Urtext (Night)",
      shortLabel: "Urtext Night",
      group: "paired",
      scheme: "dark",
      dataTheme: "urtext-night",
      dataAppearance: "dark",
      cardTheme: "urtext-night",
      summary: "Night variant",
    },
  ],
};

const ALT_PACK: ThemePack = {
  id: "slate-pack",
  pairedThemes: [
    {
      id: "atelier",
      label: "Atelier",
      shortLabel: "Atelier",
      summary: "Quiet drafting table theme",
      swatchVar: "var(--swatch-atelier)",
      lightThemeId: "atelier-light",
      darkThemeId: "atelier-dark",
    },
  ],
  modes: [
    {
      id: "atelier-light",
      pairedTheme: "atelier",
      label: "Atelier (Light)",
      shortLabel: "Atelier Light",
      group: "paired",
      scheme: "light",
      dataTheme: "atelier-light",
      dataAppearance: "light",
      cardTheme: "atelier-light",
      summary: "Light drafting surface",
    },
    {
      id: "atelier-dark",
      pairedTheme: "atelier",
      label: "Atelier (Dark)",
      shortLabel: "Atelier Dark",
      group: "paired",
      scheme: "dark",
      dataTheme: "atelier-dark",
      dataAppearance: "dark",
      cardTheme: "atelier-dark",
      summary: "Dark drafting surface",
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

  it("restores prior pack metadata cleanly when an overlapping pack unregisters", () => {
    const unregisterBase = registerThemePack(CUSTOM_PACK);
    expect(getPairedThemeId("urtext", true)).toBe("urtext-dark");
    expect(getPairedThemeId("urtext", false)).toBe("urtext-light");

    const unregisterOverlap = registerThemePack(OVERLAPPING_PACK);
    expect(getPairedThemeId("urtext", true)).toBe("urtext-night");
    expect(getPairedThemeId("urtext", false)).toBe("urtext-day");
    expect(resolveCanonicalThemeId("urtext-night")).toBe("urtext-night");

    // Removing the overlapping pack restores CUSTOM_PACK's metadata instead of leaving stale ids
    unregisterOverlap();
    expect(getPairedThemeId("urtext", true)).toBe("urtext-dark");
    expect(getPairedThemeId("urtext", false)).toBe("urtext-light");
    expect(resolveCanonicalThemeId("urtext-night")).toBeNull();
    expect(resolveCanonicalThemeId("urtext-dark")).toBe("urtext-dark");

    unregisterBase();
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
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
            id: "neutral-light",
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

  it("scopes TabulaProvider themePack via React Context under StrictMode without mutating globals", () => {
    const host = document.createElement("div");
    let observedDark: string | null = null;
    let observedPairDark: string | null = null;

    function Probe() {
      const packs = useThemePacks();
      observedDark = resolveCanonicalThemeId("urtext-dark", packs);
      observedPairDark = getPairedThemeId("urtext", true, packs);
      return <div>studio</div>;
    }

    const { unmount } = render(
      <React.StrictMode>
        <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-dark" rootEl={host}>
          <Probe />
        </TabulaProvider>
      </React.StrictMode>,
    );

    expect(host.getAttribute("data-theme")).toBe("urtext-dark");
    expect(host.getAttribute("data-appearance")).toBe("dark");
    expect(host.classList.contains("dark")).toBe(true);
    expect(observedDark).toBe("urtext-dark");
    expect(observedPairDark).toBe("urtext-dark");
    // Context-scoped packs never leak into the global registry
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();

    unmount();
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
  });

  it("supports nested TabulaProvider with explicit rootEl under StrictMode and pack switching", () => {
    const outerHost = document.createElement("div");
    const innerHost = document.createElement("div");
    let innerResolved: { urtext: string | null; atelier: string | null } = {
      urtext: null,
      atelier: null,
    };

    function InnerProbe() {
      const packs = useThemePacks();
      innerResolved = {
        urtext: resolveCanonicalThemeId("urtext-light", packs),
        atelier: resolveCanonicalThemeId("atelier-dark", packs),
      };
      return <div>inner</div>;
    }

    const { rerender, unmount } = render(
      <React.StrictMode>
        <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-light" rootEl={outerHost}>
          <TabulaProvider themePack={ALT_PACK} theme="atelier-dark" rootEl={innerHost}>
            <InnerProbe />
          </TabulaProvider>
        </TabulaProvider>
      </React.StrictMode>,
    );

    expect(outerHost.getAttribute("data-theme")).toBe("urtext-light");
    expect(innerHost.getAttribute("data-theme")).toBe("atelier-dark");
    expect(innerHost.getAttribute("data-appearance")).toBe("dark");
    expect(innerResolved).toEqual({ urtext: "urtext-light", atelier: "atelier-dark" });
    expect(resolveCanonicalThemeId("atelier-dark")).toBeNull();
    expect(resolveCanonicalThemeId("urtext-light")).toBeNull();

    // Switch nested provider pack & theme cleanly (including overlapping pair override -> restore)
    rerender(
      <React.StrictMode>
        <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-light" rootEl={outerHost}>
          <TabulaProvider themePack={OVERLAPPING_PACK} theme="urtext-night" rootEl={innerHost}>
            <InnerProbe />
          </TabulaProvider>
        </TabulaProvider>
      </React.StrictMode>,
    );

    expect(outerHost.getAttribute("data-theme")).toBe("urtext-light");
    expect(innerHost.getAttribute("data-theme")).toBe("urtext-night");
    expect(innerResolved.urtext).toBe("urtext-light");
    expect(innerResolved.atelier).toBeNull();

    // Switch back to inheriting parent pack only
    rerender(
      <React.StrictMode>
        <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-light" rootEl={outerHost}>
          <TabulaProvider theme="urtext-dark" rootEl={innerHost}>
            <InnerProbe />
          </TabulaProvider>
        </TabulaProvider>
      </React.StrictMode>,
    );

    expect(innerHost.getAttribute("data-theme")).toBe("urtext-dark");
    expect(resolveCanonicalThemeId("urtext-night")).toBeNull();

    unmount();
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
  });

  it("does not leak SSR renderToString themePack into the global registry", () => {
    const basePairedCount = getRegisteredPairedThemes().length;
    const html = renderToString(
      <TabulaProvider themePack={CUSTOM_PACK} theme="urtext-dark">
        <div>ssr studio</div>
      </TabulaProvider>,
    );

    expect(html).toContain('data-theme="urtext-dark"');
    expect(html).toContain('data-appearance="dark"');
    expect(html).toContain('class="dark"');
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
    expect(getRegisteredPairedThemes().length).toBe(basePairedCount);
  });

  it("includes built-in and context-scoped custom packs in PairedThemeMenuItems when themes prop is omitted", () => {
    render(
      <TabulaProvider themePack={CUSTOM_PACK} theme="washi">
        <DropdownMenu open>
          <DropdownMenuTrigger>Theme</DropdownMenuTrigger>
          <DropdownMenuContent>
            <PairedThemeMenuItems
              value="urtext"
              onValueChange={() => {}}
              optionTestIdPrefix="menu-theme-"
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </TabulaProvider>,
    );

    expect(screen.getByText("Washi & Sumi")).toBeTruthy();
    const urtextOption = screen.getByTestId("menu-theme-urtext");
    expect(urtextOption).toBeTruthy();
    const swatch = urtextOption.querySelector('[data-swatch="true"]') as HTMLElement | null;
    expect(swatch).toBeTruthy();
    expect(swatch?.style.backgroundColor || swatch?.getAttribute("style")).toContain(
      "var(--swatch-urtext)",
    );
  });

  it("supports explicit custom themes prop in PairedThemeMenuItems", () => {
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

  it("threads optional themePacks through quick-theme storage helpers without global leakage", () => {
    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    const key = "tabula.test.quick_theme";

    // Without themePacks, scoped custom ids are ignored
    saveStoredQuickTheme("urtext-dark", { storage: memoryStorage, storageKey: key });
    expect(store.get(key)).toBeUndefined();

    // With themePacks via options object, save + load resolve cleanly
    saveStoredQuickTheme("urtext-dark", {
      storage: memoryStorage,
      storageKey: key,
      themePacks: [CUSTOM_PACK],
    });
    expect(store.get(key)).toBe("urtext-dark");
    expect(loadStoredQuickTheme({ storage: memoryStorage, storageKey: key })).toBeNull();
    expect(
      loadStoredQuickTheme({
        storage: memoryStorage,
        storageKey: key,
        themePacks: [CUSTOM_PACK],
      }),
    ).toBe("urtext-dark");
    expect(loadStoredQuickTheme(memoryStorage, [CUSTOM_PACK])).toBeNull(); // default key unset
    expect(
      loadStoredQuickTheme(
        { getItem: (k) => (k === "tabula.quick_theme.v1" ? "urtext-light" : null) },
        [CUSTOM_PACK],
      ),
    ).toBe("urtext-light");

    const seen: Array<string | null> = [];
    const unsubscribe = subscribeQuickThemeStorage(
      (next) => seen.push(next),
      key,
      [CUSTOM_PACK],
    );
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: "urtext-dark" }));
    unsubscribe();
    expect(seen).toEqual(["urtext-dark"]);
  });

  it("allows UiGalleryPage to select and toggle a context-scoped custom theme pack", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TabulaProvider themePack={CUSTOM_PACK}>
        <UiGalleryPage />
      </TabulaProvider>,
    );

    await user.click(screen.getByTestId("global-theme-selector"));
    await user.click(await screen.findByTestId("global-theme-option-urtext"));

    const galleryRoot = container.querySelector(
      '[data-testid="tabula-gallery-root"]',
    ) as HTMLElement;
    expect(galleryRoot.getAttribute("data-theme")).toBe("urtext-light");
    expect(galleryRoot.getAttribute("data-appearance")).toBe("light");
    expect(screen.getByTestId("global-theme-selector").getAttribute("aria-label")).toBe(
      "Color theme: Urtext",
    );

    await user.click(screen.getByRole("button", { name: "Switch to Dark Mode" }));
    expect(galleryRoot.getAttribute("data-theme")).toBe("urtext-dark");
    expect(galleryRoot.getAttribute("data-appearance")).toBe("dark");
    expect(resolveCanonicalThemeId("urtext-dark")).toBeNull();
  });
});
