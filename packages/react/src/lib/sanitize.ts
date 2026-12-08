/**
 * Security & text hygiene helpers (P1-12, P1-15):
 * - Bidi override/isolate stripping (Trojan Source defense)
 * - Line count truncation for code/terminal/trace buffers
 * - Bounded safe JSON preview (cycle/BigInt/size proof)
 * - SSRF-safe link href validator (blocks localhost, single-label, loopback, RFC1918, link-local, ULA)
 */

/** Bidi control characters that can spoof command or code display order. */
const BIDI_CONTROL_RE = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const BIDI_CONTROL_TEST_RE = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;

export function stripBidiOverrides(text: string): string {
  if (!text) return "";
  if (!BIDI_CONTROL_TEST_RE.test(text)) return text;
  return text.replace(BIDI_CONTROL_RE, "");
}

export const DEFAULT_MAX_LINES = 2000;

export interface TruncatedLinesResult {
  lines: string[];
  truncated: boolean;
  omittedCount: number;
  totalLines: number;
}

export function truncateLines(
  input: string | readonly string[],
  maxLines: number = DEFAULT_MAX_LINES,
): TruncatedLinesResult {
  const safeMax =
    typeof maxLines === "number" && Number.isFinite(maxLines)
      ? Math.max(1, Math.floor(maxLines))
      : DEFAULT_MAX_LINES;
  const rawLines = typeof input === "string" ? input.split(/\r?\n/) : Array.from(input);
  const totalLines = rawLines.length;
  if (totalLines <= safeMax) {
    return {
      lines: rawLines.map(stripBidiOverrides),
      truncated: false,
      omittedCount: 0,
      totalLines,
    };
  }
  return {
    lines: rawLines.slice(0, safeMax).map(stripBidiOverrides),
    truncated: true,
    omittedCount: totalLines - safeMax,
    totalLines,
  };
}

export interface SafeJsonPreviewResult {
  text: string;
  truncated: boolean;
  bidiStripped: boolean;
  error: boolean;
}

const MAX_JSON_PREVIEW_DEPTH = 16;
const MAX_JSON_PREVIEW_NODES = 2_000;

/**
 * Bounded, incremental JSON preview serializer (Wave H & M):
 * Enforces character (`maxChars`), node-count (`2,000`), and depth (`16`) budgets
 * DURING traversal — never runs unbounded `JSON.stringify` on giant objects.
 * Marks `truncated: true` whenever char/node caps, `"[Circular]"`, or `"[Max depth]"` omit nested data,
 * and marks `bidiStripped: true` whenever hidden bidi control characters were stripped from keys/values.
 */
export function safeJsonPreview(value: unknown, maxChars = 16_384): SafeJsonPreviewResult {
  const safeMaxChars =
    typeof maxChars === "number" && Number.isFinite(maxChars)
      ? Math.max(32, Math.floor(maxChars))
      : 16_384;

  const chunks: string[] = [];
  let charCount = 0;
  let nodeCount = 0;
  let budgetExceeded = false;
  let structurallyOmitted = false;
  let bidiStripped = false;
  const ancestors = new Set<object>();

  const sanitizeText = (raw: string): string => {
    if (BIDI_CONTROL_TEST_RE.test(raw)) {
      bidiStripped = true;
      return raw.replace(BIDI_CONTROL_RE, "");
    }
    return raw;
  };

  const emit = (part: string): boolean => {
    if (budgetExceeded) return false;
    const remaining = safeMaxChars - charCount;
    if (part.length > remaining) {
      if (remaining > 0) {
        chunks.push(part.slice(0, remaining));
        charCount = safeMaxChars;
      }
      budgetExceeded = true;
      return false;
    }
    chunks.push(part);
    charCount += part.length;
    return true;
  };

  const emitJsonString = (raw: string): boolean => {
    // Detect bidi controls across full string before slicing, then bound single huge strings BEFORE JSON.stringify allocates
    if (BIDI_CONTROL_TEST_RE.test(raw)) {
      bidiStripped = true;
    }
    const sliceLimit = Math.max(64, safeMaxChars - charCount + 16);
    const overSlice = raw.length > sliceLimit;
    const boundedRaw = overSlice ? raw.slice(0, sliceLimit) : raw;
    const encoded = JSON.stringify(sanitizeText(boundedRaw));
    if (!emit(encoded)) return false;
    if (overSlice) {
      budgetExceeded = true;
      return false;
    }
    return true;
  };

  const writeValue = (val: unknown, depth: number): boolean => {
    if (budgetExceeded) return false;
    nodeCount += 1;
    if (nodeCount > MAX_JSON_PREVIEW_NODES) {
      budgetExceeded = true;
      return false;
    }

    if (val === null) return emit("null");
    const t = typeof val;
    if (t === "string") return emitJsonString(val as string);
    if (t === "number") {
      const n = val as number;
      if (!Number.isFinite(n)) {
        structurallyOmitted = true;
        return emit("null");
      }
      return emit(String(n));
    }
    if (t === "boolean") return emit(val ? "true" : "false");
    if (t === "bigint") return emit(JSON.stringify(`${(val as bigint).toString()}n`));
    if (t === "undefined" || t === "function" || t === "symbol") {
      structurallyOmitted = true;
      return emit(depth === 0 ? sanitizeText(String(val)) : "null");
    }

    const obj = val as object;
    if (ancestors.has(obj)) {
      structurallyOmitted = true;
      return emit('"[Circular]"');
    }
    if (depth >= MAX_JSON_PREVIEW_DEPTH) {
      structurallyOmitted = true;
      return emit('"[Max depth]"');
    }

    if (obj instanceof Date) {
      // Wave O P0-1: Flag any extra own properties, symbols, subclass prototype, or overridden `toJSON`
      // on a Date instance BEFORE returning the ISO string so attached payload fields never hide silently.
      const hasCustomDateToJson =
        Object.prototype.hasOwnProperty.call(obj, "toJSON") ||
        obj.toJSON !== Date.prototype.toJSON;
      if (
        Object.getOwnPropertyNames(obj).length > 0 ||
        Object.getOwnPropertySymbols(obj).length > 0 ||
        hasCustomDateToJson ||
        Object.getPrototypeOf(obj) !== Date.prototype
      ) {
        structurallyOmitted = true;
      }
      if (Number.isNaN(obj.getTime())) {
        structurallyOmitted = true;
        return emit("null");
      }
      if (hasCustomDateToJson) {
        return emit('"[Custom toJSON]"');
      }
      return emit(JSON.stringify(obj.toISOString()));
    }

    // Wave N P0-1: Reject/flag non-plain JS objects (Map, Set, RegExp, Error, binary buffers/TypedArrays,
    // custom class instances, subclassed arrays) so populated non-JSON containers never silently preview as `{}`.
    const isArray = Array.isArray(obj);
    const proto = Object.getPrototypeOf(obj);
    const isPlainArray = isArray && proto === Array.prototype;
    const isPlainRecord = !isArray && (proto === null || proto === Object.prototype);
    if (
      obj instanceof Map ||
      obj instanceof Set ||
      obj instanceof WeakMap ||
      obj instanceof WeakSet ||
      obj instanceof RegExp ||
      obj instanceof Error ||
      obj instanceof ArrayBuffer ||
      ArrayBuffer.isView(obj) ||
      (!isPlainArray && !isPlainRecord)
    ) {
      structurallyOmitted = true;
      const typeTag =
        typeof (obj as { constructor?: { name?: unknown } }).constructor?.name === "string" &&
        (obj as { constructor: { name: string } }).constructor.name
          ? (obj as { constructor: { name: string } }).constructor.name
          : "Object";
      return emit(JSON.stringify(`[${sanitizeText(typeTag)}]`));
    }

    // Detect hidden own symbol properties or custom `toJSON` methods on plain objects (Wave N P0-1)
    if (Object.getOwnPropertySymbols(obj).length > 0) {
      structurallyOmitted = true;
    }
    const maybeToJson = (obj as { toJSON?: unknown }).toJSON;
    if (typeof maybeToJson === "function") {
      structurallyOmitted = true;
      return emit('"[Custom toJSON]"');
    }

    ancestors.add(obj);
    const pad = "  ".repeat(depth);
    const childPad = "  ".repeat(depth + 1);

    try {
      if (isPlainArray) {
        // Wave O P0-1: Flag extra named/non-index own properties attached to arrays (e.g. `arr.hidden = 1`)
        // BEFORE empty-array fast return so hidden array properties fail closed.
        const ownNames = Object.getOwnPropertyNames(obj);
        for (let idx = 0; idx < ownNames.length; idx += 1) {
          const name = ownNames[idx]!;
          if (name === "length") continue;
          const num = Number(name);
          if (!Number.isInteger(num) || num < 0 || num >= obj.length || String(num) !== name) {
            structurallyOmitted = true;
            break;
          }
        }
        if (obj.length === 0) return emit("[]");
        if (!emit("[\n")) return false;
        for (let i = 0; i < obj.length; i += 1) {
          if (i > 0 && !emit(",\n")) return false;
          if (!emit(childPad)) return false;
          const desc = Object.getOwnPropertyDescriptor(obj, i);
          if (desc && (typeof desc.get === "function" || typeof desc.set === "function")) {
            structurallyOmitted = true;
          }
          const item = obj[i];
          if (item === undefined || typeof item === "function" || typeof item === "symbol") {
            structurallyOmitted = true;
            if (!emit("null")) return false;
          } else if (!writeValue(item, depth + 1)) {
            return false;
          }
        }
        return emit(`\n${pad}]`);
      }

      const keys = Object.keys(obj);
      if (Object.getOwnPropertyNames(obj).length > keys.length) {
        structurallyOmitted = true;
      }
      const record = obj as Record<string, unknown>;
      let emittedAny = false;
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i]!;
        const desc = Object.getOwnPropertyDescriptor(obj, k);
        if (desc && (typeof desc.get === "function" || typeof desc.set === "function")) {
          structurallyOmitted = true;
        }
        const v = record[k];
        if (v === undefined || typeof v === "function" || typeof v === "symbol") {
          structurallyOmitted = true;
          continue;
        }
        if (!emittedAny) {
          if (!emit("{\n")) return false;
          emittedAny = true;
        } else if (!emit(",\n")) {
          return false;
        }
        if (!emit(childPad)) return false;
        if (!emitJsonString(k)) return false;
        if (!emit(": ")) return false;
        if (!writeValue(v, depth + 1)) return false;
      }
      if (!emittedAny) return emit("{}");
      return emit(`\n${pad}}`);
    } finally {
      ancestors.delete(obj);
    }
  };

  try {
    writeValue(value, 0);
    const text = chunks.join("");
    if (budgetExceeded) {
      return {
        text: `${text.slice(0, safeMaxChars)}\n… [truncated]`,
        truncated: true,
        bidiStripped,
        error: false,
      };
    }
    return { text, truncated: structurallyOmitted, bidiStripped, error: false };
  } catch {
    return { text: "[Unserializable payload]", truncated: false, bidiStripped, error: true };
  }
}

function parseIpv4(hostname: string): [number, number, number, number] | null {
  const parts = hostname.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function isPrivateOrLocalIpv4(octets: [number, number, number, number]): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // unspecified /8
  if (a === 10) return true; // RFC1918 Class A /8
  if (a === 100 && b >= 64 && b <= 127) return true; // RFC6598 CGNAT /10
  if (a === 127) return true; // loopback /8
  if (a === 169 && b === 254) return true; // link-local / cloud metadata /16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 Class B /12
  if (a === 192 && b === 0 && octets[2] === 2) return true; // TEST-NET-1 192.0.2.0/24
  if (a === 192 && b === 168) return true; // RFC1918 Class C /16
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark /15
  if (a === 198 && b === 51 && octets[2] === 100) return true; // TEST-NET-2 198.51.100.0/24
  if (a === 203 && b === 0 && octets[2] === 113) return true; // TEST-NET-3 203.0.113.0/24
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function expandIpv6ToWords(rawHost: string): number[] | null {
  const host = rawHost.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host.includes(":")) return null;
  // Strip zone index if present (e.g. fe80::1%en0)
  const noZone = host.split("%")[0] ?? host;
  // Handle trailing dotted-quad IPv4 suffix (e.g. ::ffff:127.0.0.1 or ::127.0.0.1)
  let working = noZone;
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const v4 = parseIpv4(working.slice(lastColon + 1));
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = working.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const words: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    words.push(parseInt(g, 16));
  }
  return words;
}

function wordsToIpv4(hi: number, lo: number): [number, number, number, number] {
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
}

function isPrivateOrLocalIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host.includes(":")) return false;
  const words = expandIpv6ToWords(host);
  if (!words) return true; // Fail closed on malformed IPv6 literal
  const [w0, w1, w2, w3, w4, w5, w6, w7] = words as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  // Unspecified :: and loopback ::1
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) {
    if (w6 === 0 && (w7 === 0 || w7 === 1)) return true;
    // IPv4-compatible IPv6 ::/96 (e.g. [::7f00:1] / [::127.0.0.1])
    return isPrivateOrLocalIpv4(wordsToIpv4(w6, w7));
  }
  // IPv4-mapped IPv6 ::ffff:0:0/96
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0xffff) {
    return isPrivateOrLocalIpv4(wordsToIpv4(w6, w7));
  }
  // IPv4-translated IPv6 ::ffff:0:0:0/96 (RFC 2765)
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0xffff && w5 === 0) {
    return isPrivateOrLocalIpv4(wordsToIpv4(w6, w7));
  }
  // NAT64 well-known prefix 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (w0 === 0x0064 && w1 === 0xff9b) {
    if (w2 === 0x0001) return true;
    if (w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) {
      return isPrivateOrLocalIpv4(wordsToIpv4(w6, w7));
    }
  }
  // 6to4 2002::/16 (embeds IPv4 in words 1 & 2)
  if (w0 === 0x2002) {
    return isPrivateOrLocalIpv4(wordsToIpv4(w1, w2));
  }
  // Teredo 2001:0000::/32 and Documentation 2001:db8::/32
  if (w0 === 0x2001 && (w1 === 0x0000 || w1 === 0x0db8)) return true;
  // Link-local fe80::/10, Site-local fec0::/10, ULA fc00::/7, Multicast ff00::/8
  if ((w0 & 0xffc0) === 0xfe80) return true;
  if ((w0 & 0xffc0) === 0xfec0) return true;
  if ((w0 & 0xfe00) === 0xfc00) return true;
  if ((w0 & 0xff00) === 0xff00) return true;
  return false;
}

function isBlockedHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  // IPv6 bracketed literal
  if (host.startsWith("[") || host.includes(":")) {
    return isPrivateOrLocalIpv6(host);
  }
  // IPv4 literal (WHATWG URL already normalizes octal/hex/decimal IPs into dotted-quad)
  const v4 = parseIpv4(host);
  if (v4) {
    return isPrivateOrLocalIpv4(v4);
  }
  // Single-label hostname (e.g., http://intranet/ or http://metadata/)
  if (!host.includes(".")) {
    return true;
  }
  return false;
}

/**
 * Validates and normalizes an external link href (P1-12).
 * Returns the canonical `parsed.href` when safe, or `null` when rejected.
 *
 * Allows:
 * - `mailto:` (with non-empty address)
 * - `http:` and `https:` pointing to public multi-label domains or public IP literals
 *
 * Blocks:
 * - `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, `ftp:`
 * - `localhost`, `*.localhost`, `*.local`, `*.internal`, single-label hosts
 * - Loopback (IPv4/IPv6), RFC1918 private ranges,
 *   link-local / metadata, IPv6 ULA (`fc00::/7`), RFC6598 CGNAT,
 *   unspecified addresses, and IPv4-mapped IPv6 equivalents.
 */
/**
 * Fragment-only anchor allowlist (Wave I):
 * - Permits Unicode letters, digits, combining marks (CJK, RTL, accented slugs),
 *   common anchor punctuation (`.`, `_`, `:`, `-`), and valid `%HH` percent-escapes.
 * - Rejects bidi override/isolate controls, whitespace, and HTML/script delimiters.
 */
const SAFE_FRAGMENT_RE = /^#(?:[\p{L}\p{N}\p{M}._:-]|%[0-9A-Fa-f]{2})+$/u;

function sanitizeFragmentHref(trimmed: string): string | null {
  if (!trimmed.startsWith("#")) return null;
  if (BIDI_CONTROL_TEST_RE.test(trimmed)) return null;
  return SAFE_FRAGMENT_RE.test(trimmed) ? trimmed : null;
}

export function isSafeLinkHref(raw: string, urlBase?: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Reject control characters anywhere in raw URL
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  // Reject bare relative URLs when no explicit urlBase is provided (unless fragment-only #anchor)
  if (trimmed.startsWith("#")) {
    return sanitizeFragmentHref(trimmed);
  }

  try {
    const parsed = urlBase ? new URL(trimmed, urlBase) : new URL(trimmed);
    if (parsed.protocol === "mailto:") {
      return parsed.pathname.includes("@") ? parsed.href : null;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (isBlockedHostname(parsed.hostname)) {
      return null;
    }
    // Strip embedded userinfo credentials (user:pass@) to prevent phishing/credential leakage
    parsed.username = "";
    parsed.password = "";
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Validates navigation hrefs (e.g. Breadcrumbs) where same-origin relative paths
 * (`/docs/tokens`, `./section`, `../parent`, `#anchor`) are legitimate, while
 * `javascript:`, `data:`, `vbscript:`, `file:`, protocol-relative `//`, and
 * unsafe external URLs are strictly blocked.
 */
export function isSafeNavigationHref(raw: string, urlBase?: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  // Reject backslashes anywhere (browsers normalize /\evil.com and \/evil.com to protocol-relative URLs)
  if (trimmed.includes("\\")) return null;
  if (trimmed.startsWith("#")) {
    return sanitizeFragmentHref(trimmed);
  }
  // Protocol-relative URLs (//host/...) must pass full external URL validation
  if (trimmed.startsWith("//")) {
    return isSafeLinkHref(`https:${trimmed}`);
  }
  // Same-origin relative path (/foo, ./foo, ../foo): verify WHATWG URL parser preserves sentinel origin
  if (/^(\/|\.\.?\/)/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed, "https://tabula.invalid");
      if (parsed.origin !== "https://tabula.invalid") return null;
      return trimmed;
    } catch {
      return null;
    }
  }
  // Any string with a scheme or bare host goes through full isSafeLinkHref validation
  return isSafeLinkHref(trimmed, urlBase);
}
