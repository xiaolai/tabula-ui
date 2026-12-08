export const IME_SAFARI_GRACE_MS = 50;
export const COMPOSER_MIN_ROWS = 1;
export const COMPOSER_MAX_ROWS = 8;
export const SMART_SCROLL_THRESHOLD_PX = 120;

export interface ImeGuardInput {
  isComposing: boolean;
  composing: boolean;
  keyCode: number;
  now: number;
  compositionEndAt: number;
}

/**
 * UX-004 CJK IME Enter guard:
 * Blocks Enter while composing, when keyCode === 229, or within 50ms of compositionend (Safari bug).
 */
export function shouldIgnoreEnterForIme(input: ImeGuardInput): boolean {
  if (input.isComposing || input.composing || input.keyCode === 229) {
    return true;
  }
  return input.compositionEndAt > 0 && input.now - input.compositionEndAt < IME_SAFARI_GRACE_MS;
}

export interface EnterPolicyInput {
  key: string;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  enterAction: "auto" | "send" | "newline";
  isCoarsePointer: boolean;
  imeBlocked: boolean;
}

/**
 * UX-004 pointer-aware Enter policy:
 * - Never sends if IME-blocked or key !== "Enter".
 * - Cmd/Ctrl+Enter ALWAYS sends.
 * - Shift+Enter ALWAYS inserts newline.
 * - enterAction === "auto": (pointer: fine) sends; (pointer: coarse) inserts newline.
 */
export function shouldSendOnEnter(input: EnterPolicyInput): boolean {
  if (input.key !== "Enter" || input.imeBlocked) return false;
  if (input.metaKey || input.ctrlKey) return true;
  if (input.shiftKey) return false;
  if (input.enterAction === "send") return true;
  if (input.enterAction === "newline") return false;
  return !input.isCoarsePointer;
}

export function isCoarsePointerDevice(win: Pick<Window, "matchMedia"> | undefined = globalThis.window): boolean {
  try {
    return Boolean(win?.matchMedia?.("(pointer: coarse)")?.matches);
  } catch {
    return false;
  }
}

export function formatPastedImageName(now: Date = new Date(), mimeType = "image/png"): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
  const ext =
    mimeType === "image/jpeg"
      ? "jpg"
      : mimeType === "image/webp"
        ? "webp"
        : mimeType === "image/gif"
          ? "gif"
          : "png";
  return `pasted-${stamp}.${ext}`;
}

export interface ClipboardLike {
  getData(format: string): string;
  files: ArrayLike<File>;
}

/**
 * UX-004 clipboard image paste guard:
 * ONLY extracts clipboardData.files when BOTH text/plain AND text/html are empty,
 * so spreadsheet/Word/rich-text copies are NEVER hijacked as bitmap attachments.
 */
export function extractClipboardImages(
  clipboardData: ClipboardLike | null | undefined,
  now: Date = new Date(),
): Array<{ name: string; file: File }> {
  if (!clipboardData) return [];
  const plain = (clipboardData.getData("text/plain") ?? "").trim();
  const html = (clipboardData.getData("text/html") ?? "").trim();
  if (plain.length > 0 || html.length > 0) {
    return [];
  }
  const results: Array<{ name: string; file: File }> = [];
  for (let i = 0; i < clipboardData.files.length; i += 1) {
    const file = clipboardData.files[i];
    if (!file || !file.type.startsWith("image/")) continue;
    const rawName = (file.name ?? "").trim();
    const isGeneric = !rawName || rawName === "image.png" || rawName === "blob";
    const name = isGeneric ? formatPastedImageName(now, file.type) : rawName;
    results.push({ name, file });
  }
  return results;
}

export function computeComposerRows(text: string): number {
  const lines = text.split("\n").length;
  return Math.max(COMPOSER_MIN_ROWS, Math.min(COMPOSER_MAX_ROWS, lines));
}

export function isNearBottom(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
  thresholdPx = SMART_SCROLL_THRESHOLD_PX,
): boolean {
  return scrollHeight - (scrollTop + clientHeight) <= thresholdPx;
}
