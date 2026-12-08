import { useEffect, useMemo, useState } from "react";
import {
  ALLOWED_OVERRIDE_KEYS,
  DEFAULT_CUSTOM_FG_DARK,
  DEFAULT_CUSTOM_FG_LIGHT,
  DEFAULT_CUSTOM_SEED,
  DEFAULT_DISPLAY_PROFILE,
  MAX_DISPLAY_PROFILE_BYTES,
  applyDisplayProfileToDocument,
  checkAndRemediatePalette,
  derivePaletteFromSeed,
  isValidHexColor,
  loadStoredDisplayProfile,
  resolveEffectiveAppearance,
  saveStoredDisplayProfile,
  subscribeDisplayProfileStorage,
  validateDisplayProfileBrowser,
  validateProfileContrastGate,
  type DisplayProfileV1,
} from "../lib/display-profile.ts";
import { clampEffectiveFontScale, isSinglePaneForced } from "../lib/fonts.ts";
import { useTabula, useTabulaStorageKey } from "../provider/TabulaProvider.tsx";
import { Card } from "./Card.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { Alert } from "./ui/alert.tsx";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { FormField } from "./ui/form-field.tsx";
import { Input } from "./ui/input.tsx";
import { Stack } from "./ui/layout.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select.tsx";
import { Slider } from "./ui/slider.tsx";
import { Textarea } from "./ui/textarea.tsx";

export interface DisplayProfileStudioProps {
  initialProfile?: DisplayProfileV1;
  onChange?: (profile: DisplayProfileV1) => void;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  storageKey?: string;
  rootEl?: HTMLElement | null;
}

function extractFgByMode(profile: DisplayProfileV1): { light: string; dark: string } {
  return {
    light: profile.color?.custom?.light?.["foreground"] ?? DEFAULT_CUSTOM_FG_LIGHT,
    dark: profile.color?.custom?.dark?.["foreground"] ?? DEFAULT_CUSTOM_FG_DARK,
  };
}

/**
 * Local Per-Device Display Profile Studio (`tabula-display-profile.v1`):
 * - Per-mode `customFg` state synced on initialProfile, import, reset, and cross-tab storage events
 * - Live OKLCH 12-step WCAG 2.2 AA contrast validation & auto-remediation
 * - <= 16 KiB JSON import/export with strict schema, depth, and URL rejection
 * - Injected storage, storageKey, and rootEl with safe fallback when localStorage throws
 * - Commits fontScale on `onValueCommit` so root typography stays steady while dragging
 */
export function DisplayProfileStudio({
  initialProfile,
  onChange,
  storage,
  storageKey,
  rootEl,
}: DisplayProfileStudioProps) {
  const tabula = useTabula();
  const resolvedStorage = storage !== undefined ? storage : tabula.storage;
  const resolvedStorageKey = useTabulaStorageKey("display-profile.v1", storageKey);
  const resolvedRootEl = rootEl !== undefined ? rootEl : (tabula.rootEl ?? tabula.scopeEl);

  // P1-21: Initialize deterministically without touching localStorage or DOM during render (SSR/hydration safe).
  const [profile, setProfile] = useState<DisplayProfileV1>(
    () => initialProfile ?? DEFAULT_DISPLAY_PROFILE,
  );
  const [seedHex, setSeedHex] = useState<string>(
    profile.color?.custom?.seed ?? DEFAULT_CUSTOM_SEED,
  );
  const [ground, setGround] = useState<"paper" | "amoled_ink" | "sepia" | "custom">(
    profile.color?.custom?.ground ?? "paper",
  );
  const [customFgByMode, setCustomFgByMode] = useState<{ light: string; dark: string }>(() =>
    extractFgByMode(profile),
  );
  const [draftFontScale, setDraftFontScale] = useState<number>(
    profile.typography?.fontScale ?? 1.0,
  );
  const [importText, setImportText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mode, setMode] = useState<"light" | "dark">(
    profile.color?.appearance === "dark" ? "dark" : "light",
  );

  const syncLocalEditorsFromProfile = (next: DisplayProfileV1) => {
    setSeedHex(next.color?.custom?.seed ?? DEFAULT_CUSTOM_SEED);
    setGround(next.color?.custom?.ground ?? "paper");
    setCustomFgByMode(extractFgByMode(next));
    setDraftFontScale(next.typography?.fontScale ?? 1.0);
  };

  // P1-21 & Wave E P1-17: Hydrate persisted local profile after mount and apply effective profile to document
  useEffect(() => {
    const effective =
      initialProfile ??
      loadStoredDisplayProfile({
        storage: resolvedStorage,
        storageKey: resolvedStorageKey,
      });
    setProfile(effective);
    syncLocalEditorsFromProfile(effective);
    applyDisplayProfileToDocument(effective, resolvedRootEl);
  }, [initialProfile, resolvedStorage, resolvedStorageKey, resolvedRootEl]);

  // Resolve effective DOM/system appearance inside effect so SSR and initial hydration always agree
  useEffect(() => {
    setMode(resolveEffectiveAppearance(profile.color?.appearance, resolvedRootEl));
  }, [profile.color?.appearance, resolvedRootEl]);

  // Cross-tab storage synchronization (P1-06)
  useEffect(() => {
    return subscribeDisplayProfileStorage((updated) => {
      setProfile(updated);
      syncLocalEditorsFromProfile(updated);
      applyDisplayProfileToDocument(updated, resolvedRootEl);
    }, resolvedStorageKey);
  }, [resolvedStorageKey, resolvedRootEl]);

  const activeCustomFg = customFgByMode[mode];

  const contrastReport = useMemo(() => {
    const modeOverrides = mode === "dark" ? profile.color?.custom?.dark : profile.color?.custom?.light;
    const overrides: Record<string, string> = {
      ...modeOverrides,
      ...(isValidHexColor(activeCustomFg) ? { foreground: activeCustomFg } : {}),
    };
    const safeSeed = isValidHexColor(seedHex) ? seedHex : DEFAULT_CUSTOM_SEED;
    const palette = derivePaletteFromSeed(safeSeed, ground, mode, overrides);
    return checkAndRemediatePalette(palette);
  }, [
    seedHex,
    ground,
    mode,
    activeCustomFg,
    profile.color?.custom?.dark,
    profile.color?.custom?.light,
  ]);

  const isCustomColor = profile.color?.source === "custom";
  const effectiveScale = clampEffectiveFontScale(1.0, draftFontScale);
  const singlePaneForced = isSinglePaneForced(effectiveScale);

  const commitProfile = (next: DisplayProfileV1, message: string) => {
    const validation = validateDisplayProfileBrowser(next);
    if (!validation.ok) {
      setErrorMessage(validation.errors.join("; "));
      return;
    }

    const saved = saveStoredDisplayProfile(next, {
      storage: resolvedStorage,
      storageKey: resolvedStorageKey,
    });

    // P1-06: Even when localStorage is unavailable or throws, still apply for the active session.
    setProfile(next);
    setDraftFontScale(next.typography?.fontScale ?? 1.0);
    applyDisplayProfileToDocument(next, resolvedRootEl);
    onChange?.(next);

    if (!saved.ok) {
      setStatusMessage(`${message} (Applied for this session; storage unavailable.)`);
      setErrorMessage(null);
    } else {
      setErrorMessage(null);
      setStatusMessage(message);
    }
  };

  const handleAutoRemediate = () => {
    if (!isValidHexColor(seedHex)) {
      setStatusMessage(null);
      setErrorMessage("Seed color must be a valid 6-digit hex value (e.g. #0071E3).");
      return;
    }
    if (!contrastReport.afterOk) {
      setStatusMessage(null);
      setErrorMessage(
        `Contrast remediation left ${contrastReport.afterFailures.length} failing pair(s). Adjust seed or ground before applying.`,
      );
      return;
    }
    const modeKey = mode === "dark" ? "dark" : "light";
    // Filter remediated palette to schema-allowed opaque 6-digit hex entries
    const safeModeOverrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(contrastReport.palette)) {
      if (ALLOWED_OVERRIDE_KEYS.has(k) && isValidHexColor(v)) {
        safeModeOverrides[k] = v;
      }
    }
    const next: DisplayProfileV1 = {
      ...profile,
      color: {
        ...profile.color,
        source: "custom",
        appearance: mode,
        custom: {
          ...profile.color?.custom,
          seed: seedHex,
          ground,
          [modeKey]: safeModeOverrides,
        },
      },
    };
    const nextFg = safeModeOverrides["foreground"];
    if (nextFg) {
      setCustomFgByMode((prev) => ({ ...prev, [modeKey]: nextFg }));
    }
    commitProfile(
      next,
      `Auto-remediated ${contrastReport.adjusted.length} token(s); WCAG AA contrast verified (0 failures).`,
    );
  };

  const handleImportChange = (raw: string) => {
    const encoder = new TextEncoder();
    if (encoder.encode(raw).length > MAX_DISPLAY_PROFILE_BYTES) {
      setImportText(raw.slice(0, MAX_DISPLAY_PROFILE_BYTES));
      setErrorMessage(`Import input truncated to ${MAX_DISPLAY_PROFILE_BYTES} bytes.`);
      return;
    }
    setImportText(raw);
  };

  const handleImport = () => {
    const validation = validateDisplayProfileBrowser(importText);
    if (!validation.ok || !validation.profile) {
      setErrorMessage(validation.errors.join("; "));
      setStatusMessage(null);
      return;
    }
    const imported = validation.profile;
    const contrastGate = validateProfileContrastGate(imported, resolvedRootEl);
    if (!contrastGate.ok) {
      const detail = contrastGate.failures
        .slice(0, 4)
        .map((f) => `${f.on} on ${f.ground} (${f.ratio.toFixed(2)}:1 < ${f.minRatio}:1)`)
        .join(", ");
      setErrorMessage(`Imported palette failed WCAG AA contrast gate: ${detail}`);
      setStatusMessage(null);
      return;
    }
    syncLocalEditorsFromProfile(imported);
    commitProfile(
      imported,
      `Imported valid Display Profile (${validation.bytes} / ${MAX_DISPLAY_PROFILE_BYTES} bytes).`,
    );
  };

  const handleReset = () => {
    const reset = structuredClone(DEFAULT_DISPLAY_PROFILE);
    syncLocalEditorsFromProfile(reset);
    commitProfile(reset, "Reset local display profile to default.");
  };

  const exportedJson = JSON.stringify(profile, null, 2);

  return (
    <div className="flex flex-col gap-4" data-slot="display-profile-studio" data-testid="display-profile-studio">
      <Card
        title="Display Profile Studio (Local Per-Device)"
        subtitle="Local overrides are saved strictly on this device and validated against WCAG 2.2 AA contrast gates."
        actions={
          <Button size="sm" onClick={handleReset}>
            Reset to Default
          </Button>
        }
      >
        <div className="tb-grid">
          <FormField label="Color Source">
            <Select
              value={profile.color?.source ?? "follow_account"}
              onValueChange={(val) =>
                commitProfile(
                  {
                    ...profile,
                    color: {
                      ...profile.color,
                      source: val as "follow_account" | "platform_dynamic" | "custom",
                    },
                  },
                  "Updated local color source.",
                )
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="follow_account">Follow Account Theme</SelectItem>
                <SelectItem value="platform_dynamic">Platform Dynamic</SelectItem>
                <SelectItem value="custom">Custom Local Palette</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Local Appearance">
            <Select
              value={profile.color?.appearance ?? "account"}
              onValueChange={(val) =>
                commitProfile(
                  {
                    ...profile,
                    color: {
                      ...profile.color,
                      appearance: val as "account" | "system" | "light" | "dark",
                    },
                  },
                  "Updated local appearance override.",
                )
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="account">Follow Account</SelectItem>
                <SelectItem value="system">System</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Ground Preset">
            <Select
              value={ground}
              disabled={!isCustomColor}
              onValueChange={(val) =>
                setGround(val as "paper" | "amoled_ink" | "sepia" | "custom")
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="paper">Paper</SelectItem>
                <SelectItem value="sepia">Sepia</SelectItem>
                <SelectItem value="amoled_ink">AMOLED Ink</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="Seed Color (Hex)"
            error={
              isCustomColor && seedHex && !isValidHexColor(seedHex)
                ? "Enter a 6-digit hex color like #0071E3"
                : null
            }
          >
            <Input
              type="text"
              className="font-mono"
              value={seedHex}
              disabled={!isCustomColor}
              onChange={(ev) => setSeedHex(ev.target.value)}
              spellCheck={false}
            />
          </FormField>

          <FormField
            label={`Foreground Override (${mode})`}
            error={
              isCustomColor && activeCustomFg && !isValidHexColor(activeCustomFg)
                ? "Enter a 6-digit hex color"
                : null
            }
          >
            <Input
              type="text"
              className="font-mono"
              value={activeCustomFg}
              disabled={!isCustomColor}
              onChange={(ev) => {
                const val = ev.target.value;
                setCustomFgByMode((prev) => ({ ...prev, [mode]: val }));
              }}
              spellCheck={false}
            />
          </FormField>

          <Stack gap="1.5">
            <Slider
              label="Font Scale"
              thumbAriaLabel="Font Scale"
              min={0.85}
              max={1.6}
              step={0.05}
              value={[draftFontScale]}
              formatValue={(val) => `${clampEffectiveFontScale(1.0, val).toFixed(2)}x`}
              onValueChange={(vals) => {
                setDraftFontScale(vals[0] ?? 1.0);
              }}
              onValueCommit={(vals) => {
                const nextScale = vals[0] ?? 1.0;
                commitProfile(
                  {
                    ...profile,
                    typography: {
                      ...profile.typography,
                      fontScale: nextScale,
                    },
                  },
                  `Updated font scale to ${nextScale.toFixed(2)}x.`,
                );
              }}
            />
            {singlePaneForced ? (
              <small className="text-xs text-muted-foreground">
                Single-pane layout active at effective scale &gt;= 1.50x.
              </small>
            ) : null}
          </Stack>

          <FormField label="Composer Enter Action">
            <Select
              value={profile.composer?.enterAction ?? "auto"}
              onValueChange={(val) =>
                commitProfile(
                  {
                    ...profile,
                    composer: {
                      ...profile.composer,
                      enterAction: val as "auto" | "send" | "newline",
                    },
                  },
                  "Updated composer Enter behavior.",
                )
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (Fine sends, Touch newline)</SelectItem>
                <SelectItem value="send">Enter Sends</SelectItem>
                <SelectItem value="newline">Enter Inserts Newline</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>
      </Card>

      <Card title="WCAG 2.2 AA Contrast Gate (OKLCH 12-Step)">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3" data-testid="contrast-diagnostics">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                Mode: {mode}
              </Badge>
              <Badge variant="outline">
                Before: {contrastReport.beforeFailures.length} failure(s)
              </Badge>
              <Badge variant={contrastReport.afterOk ? "ok" : "destructive"}>
                After OKLCH Remediation: {contrastReport.afterFailures.length} failure(s)
              </Badge>
            </div>
            <Button variant="primary" onClick={handleAutoRemediate}>
              Auto-Remediate &amp; Apply
            </Button>
          </div>
          {statusMessage ? (
            <p className="rounded-[var(--radius-control)] bg-surface-subtle px-3 py-2 text-sm text-foreground" role="status">
              {statusMessage}
            </p>
          ) : null}
          {errorMessage ? (
            <Alert tone="destructive" role="alert">
              {errorMessage}
            </Alert>
          ) : null}
        </div>
      </Card>

      <Card
        title="Import / Export Profile JSON (<= 16 KiB)"
        actions={<CopyButton value={exportedJson} label="Copy JSON" />}
      >
        <div className="flex flex-col gap-3">
          <pre
            tabIndex={0}
            role="region"
            aria-label="Exported display profile JSON"
            data-slot="code-scroll"
            className="tb-bidi-plaintext m-0 overflow-x-auto rounded-[var(--radius-control)] bg-surface-code p-3 font-mono text-xs text-foreground"
          >
            {exportedJson}
          </pre>
          <FormField label="Import tabula-display-profile.v1.json">
            <Textarea
              className="font-mono text-xs"
              rows={4}
              maxLength={MAX_DISPLAY_PROFILE_BYTES}
              value={importText}
              onChange={(ev) => handleImportChange(ev.target.value)}
              placeholder='{"schema":"tabula-display-profile.v1","density":"compact"}'
            />
          </FormField>
          <div className="flex items-center gap-2">
            <Button onClick={handleImport}>Validate &amp; Import JSON</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
