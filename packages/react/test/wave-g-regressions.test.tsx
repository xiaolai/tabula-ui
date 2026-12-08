import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToString } from "react-dom/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Button,
  Combobox,
  Switch,
  TabulaProvider,
} from "../src/index.ts";
import {
  ApprovalCard,
  StackTrace,
  WebPreview,
} from "../src/ai.ts";
import { AudioPlayer, VideoPlayer } from "../src/media.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Wave G Slice A — Final 10 React/CSS P1 Regression Suite", () => {
  it("#1 WebPreview: strips bidi overrides on url/title/console logs, adds tb-bidi-plaintext, and sets role='region'", async () => {
    const user = userEvent.setup();
    const rlo = "\u202E";
    render(
      <WebPreview
        url={`https://example.com/${rlo}gpj.exe`}
        title={`Preview ${rlo}Frame`}
        logs={[{ id: "l1", level: "warn", message: `Log ${rlo}payload` }]}
      >
        <div>Body</div>
      </WebPreview>,
    );

    const frame = screen.getByRole("region", { name: "Preview Frame" });
    expect(frame).toBeInTheDocument();

    // Open console
    await user.click(screen.getByRole("button", { name: /Console \(1\)/i }));

    const text = document.body.textContent ?? "";
    expect(text).not.toContain(rlo);
    expect(text).toContain("https://example.com/gpj.exe");
    expect(text).toContain("Log payload");
  });

  it("#2 TabulaProvider: snapshots and restores prior dir/data-theme/data-appearance/data-density/--tb-density-pad on unmount and rootEl change", async () => {
    const hostA = document.createElement("div");
    hostA.setAttribute("dir", "rtl");
    hostA.setAttribute("data-theme", "nord-dark");
    hostA.setAttribute("data-appearance", "dark");
    hostA.classList.add("dark");
    hostA.setAttribute("data-density", "compact");
    hostA.style.setProperty("--tb-density-pad", "0.5rem");

    const hostB = document.createElement("div");
    document.body.append(hostA, hostB);

    try {
      const { rerender, unmount } = render(
        <TabulaProvider dir="ltr" theme="washi" density="comfortable" rootEl={hostA}>
          <div>child</div>
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(hostA.getAttribute("dir")).toBe("ltr");
        expect(hostA.getAttribute("data-theme")).toBe("washi");
        expect(hostA.getAttribute("data-appearance")).toBe("light");
        expect(hostA.getAttribute("data-density")).toBe("comfortable");
        expect(hostA.style.getPropertyValue("--tb-density-pad")).toBe("1rem");
      });

      // Switch rootEl from hostA -> hostB: hostA must be restored to its exact prior snapshot
      rerender(
        <TabulaProvider dir="ltr" theme="washi" density="comfortable" rootEl={hostB}>
          <div>child</div>
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(hostA.getAttribute("dir")).toBe("rtl");
        expect(hostA.getAttribute("data-theme")).toBe("nord-dark");
        expect(hostA.getAttribute("data-appearance")).toBe("dark");
        expect(hostA.classList.contains("dark")).toBe(true);
        expect(hostA.getAttribute("data-density")).toBe("compact");
        expect(hostA.style.getPropertyValue("--tb-density-pad")).toBe("0.5rem");

        expect(hostB.getAttribute("dir")).toBe("ltr");
        expect(hostB.getAttribute("data-theme")).toBe("washi");
      });

      // Unmount: hostB had no prior attributes, so all provider-owned attributes must be removed
      unmount();
      expect(hostB.hasAttribute("dir")).toBe(false);
      expect(hostB.hasAttribute("data-theme")).toBe(false);
      expect(hostB.hasAttribute("data-appearance")).toBe(false);
      expect(hostB.hasAttribute("data-density")).toBe(false);
      expect(hostB.style.getPropertyValue("--tb-density-pad")).toBe("");
    } finally {
      hostA.remove();
      hostB.remove();
    }
  });

  it("#3 ApprovalCard: avoids wall-clock Date.now() during SSR while hydrating live countdown on mount", async () => {
    const futureIso = new Date(Date.now() + 5 * 60_000).toISOString();
    const ssrHtml = renderToString(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-ssr-1",
            actionName: "shell.exec",
            status: "pending",
            args: { cmd: "ls" },
            expiresAt: futureIso,
          }}
          onDecide={vi.fn()}
        />
      </TabulaProvider>,
    );
    // SSR renders deterministic output without wall-clock countdown drift
    expect(ssrHtml).not.toContain('data-testid="approval-expires-countdown"');

    // Client mount hydrates countdown & enables Allow
    render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-ssr-1",
            actionName: "shell.exec",
            status: "pending",
            args: { cmd: "ls" },
            expiresAt: futureIso,
          }}
          onDecide={vi.fn()}
        />
      </TabulaProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("approval-expires-countdown")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Allow" })).toBeEnabled();
    });
  });

  it("#4, #5, #6 Coarse-pointer CSS: radio-group !important gap beats gap-2, switch/label rows & menu-item/select-item meet >= 44px", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    const coarseIdx = css.indexOf("@media (pointer: coarse)");
    expect(coarseIdx).toBeGreaterThan(-1);
    const coarseBlock = css.slice(coarseIdx, css.indexOf("@media (hover: none)"));

    expect(coarseBlock).toMatch(/\[data-slot="radio-group"\]\s*\{\s*gap:\s*1\.75rem !important;/);
    expect(coarseBlock).toContain('label:has([data-slot="switch"])');
    expect(coarseBlock).toContain(".tb-switch-field");
    expect(coarseBlock).toContain('[data-slot="menu-item"]');
    expect(coarseBlock).toContain('[data-slot="select-item"]');
    expect(coarseBlock).toContain('[role="option"]');

    const { container } = render(<Switch label="Enable telemetry" />);
    expect(container.querySelector(".tb-switch-field")).not.toBeNull();
  });

  it("#7 Button asChild: preserves type='button' / explicit type on native slotted <button> while omitting type on <a>", () => {
    render(
      <form>
        <Button asChild>
          <button>Default Slotted</button>
        </Button>
        <Button asChild type="reset">
          <button>Reset Slotted</button>
        </Button>
        <Button asChild>
          <button type="submit">Submit Slotted</button>
        </Button>
        <Button asChild>
          <a href="https://example.com">Link Slotted</a>
        </Button>
      </form>,
    );

    expect(screen.getByRole("button", { name: "Default Slotted" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Reset Slotted" })).toHaveAttribute("type", "reset");
    expect(screen.getByRole("button", { name: "Submit Slotted" })).toHaveAttribute("type", "submit");
    expect(screen.getByRole("link", { name: "Link Slotted" })).not.toHaveAttribute("type");
  });

  it("#8 Combobox ARIA popup: trigger aria-controls points to named dialog while search input aria-controls points to listbox", async () => {
    const user = userEvent.setup();
    render(
      <TabulaProvider>
        <Combobox
          value="a"
          onValueChange={vi.fn()}
          ariaLabel="Pick region"
          options={[
            { value: "a", label: "US West" },
            { value: "b", label: "EU Central" },
          ]}
        />
      </TabulaProvider>,
    );

    const trigger = screen.getByRole("button", { name: /Pick region/i });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(trigger);

    const dialog = await screen.findByRole("dialog", { name: "Pick region" });
    expect(dialog.id).toBeTruthy();
    expect(trigger).toHaveAttribute("aria-controls", dialog.id);

    const searchInput = screen.getByRole("combobox");
    const listbox = screen.getByRole("listbox");
    expect(listbox.id).toBeTruthy();
    expect(searchInput).toHaveAttribute("aria-controls", listbox.id);
    expect(dialog.id).not.toBe(listbox.id);
  });

  it("#9 AudioPlayer & VideoPlayer: seek native <audio>/<video> element to initialTimeSec on loadedmetadata", () => {
    const { container } = render(
      <TabulaProvider>
        <AudioPlayer src="https://example.com/clip.mp3" durationSec={60} initialTimeSec={18} />
        <VideoPlayer src="https://example.com/clip.mp4" durationSec={120} initialTimeSec={42} />
      </TabulaProvider>,
    );

    const audio = container.querySelector("audio") as HTMLAudioElement;
    const video = container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(audio, "duration", { configurable: true, value: 60 });
    Object.defineProperty(video, "duration", { configurable: true, value: 120 });

    fireEvent.loadedMetadata(audio);
    fireEvent.loadedMetadata(video);

    expect(audio.currentTime).toBe(18);
    expect(video.currentTime).toBe(42);
  });

  it("#10 StackTrace: revealed internal frames use full-opacity text-muted-foreground (no /75 opacity)", async () => {
    const user = userEvent.setup();
    render(
      <TabulaProvider>
        <StackTrace
          errorType="TypeError"
          message="boom"
          frames={[
            { id: "f1", fn: "appFn", file: "src/app.ts", line: 10 },
            { id: "f2", fn: "internalTick", file: "node:internal/process", line: 42, internal: true },
          ]}
        />
      </TabulaProvider>,
    );

    await user.click(screen.getByRole("button", { name: /show .* internal/i }));
    const internalFrameText = screen.getByText("internalTick");
    const row = internalFrameText.closest("li")!;
    expect(row.className).toContain("text-muted-foreground");
    expect(row.className).not.toContain("text-muted-foreground/75");
  });
});
