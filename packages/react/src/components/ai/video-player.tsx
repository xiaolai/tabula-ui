import * as React from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Subtitles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Slider } from "../ui/slider.tsx";
import { Surface } from "../ui/surface.tsx";

const VIDEO_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export interface VideoCaptionCue {
  startSec: number;
  endSec: number;
  text: string;
}

const DEFAULT_CUES: readonly VideoCaptionCue[] = [
  { startSec: 0, endSec: 6, text: "Washi & Sumi adaptive telemetry stream initialized." },
  { startSec: 6, endSec: 12, text: "Zero external media CDN requests — offline canvas generator active." },
  { startSec: 12, endSec: 18, text: "All tokens dynamically synced to active Light & Dark palette." },
  { startSec: 18, endSec: 25, text: "Keyboard shortcuts: Space, ArrowLeft/Right, M, C, and F." },
];

export interface VideoPlayerProps {
  title?: string;
  src?: string;
  poster?: string;
  durationSec?: number;
  initialTimeSec?: number;
  captions?: readonly VideoCaptionCue[];
  className?: string;
}

function fmtSec(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function readTokenColor(name: string, fallback: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function isInteractiveDescendant(target: EventTarget | null, currentTarget: EventTarget | null): boolean {
  if (!target || target === currentTarget) return false;
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  return Boolean(target.closest('button, a, input, select, textarea, [role="slider"], [role="button"]'));
}

export function VideoPlayer({
  title = "Agent Telemetry Recording",
  src,
  poster,
  durationSec = 24,
  initialTimeSec = 0,
  captions,
  className,
}: VideoPlayerProps) {
  const [playing, setPlaying] = React.useState(false);
  const [currentSec, setCurrentSec] = React.useState(() => Math.min(durationSec, Math.max(0, initialTimeSec)));
  const [duration, setDuration] = React.useState(durationSec);
  const [speedIdx, setSpeedIdx] = React.useState(2); // 1x
  const [volume, setVolume] = React.useState(80);
  const [muted, setMuted] = React.useState(false);
  const [ccEnabled, setCcEnabled] = React.useState(true);
  const [hovered, setHovered] = React.useState(false);
  const [touchChromeVisible, setTouchChromeVisible] = React.useState(true);
  const [scrubHoverPct, setScrubHoverPct] = React.useState<number | null>(null);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [pipActive, setPipActive] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");

  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const scrubRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const initialSeekAppliedSrcRef = React.useRef<string | null>(null);

  const applyInitialSeek = React.useCallback(
    (el: HTMLVideoElement) => {
      if (!src || initialSeekAppliedSrcRef.current === src) return;
      initialSeekAppliedSrcRef.current = src;
      const d = el.duration;
      const effectiveDuration = Number.isFinite(d) && d > 0 ? d : durationSec;
      if (Number.isFinite(d) && d > 0) setDuration(d);
      if (initialTimeSec > 0) {
        const clamped = Math.min(effectiveDuration, Math.max(0, initialTimeSec));
        try {
          el.currentTime = clamped;
        } catch {
          // Ignore unseekable streams
        }
        setCurrentSec(clamped);
      }
    },
    [src, durationSec, initialTimeSec],
  );

  React.useEffect(() => {
    if (!src) {
      initialSeekAppliedSrcRef.current = null;
      return;
    }
    const el = videoRef.current;
    if (el && el.readyState >= 1) {
      applyInitialSeek(el);
    }
  }, [src, applyInitialSeek]);

  // Wave F: Only attach offline demo captions when no real video `src` is provided
  const effectiveCaptions = captions ?? (src ? [] : DEFAULT_CUES);
  const speed = VIDEO_SPEEDS[speedIdx] ?? 1;
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentSec / duration)) : 0;
  const activeCue = ccEnabled
    ? effectiveCaptions.find((c) => currentSec >= c.startSec && currentSec < c.endSec) ?? null
    : null;

  // Wave E P1-16: Detect fullscreen & Picture-in-Picture support inside useEffect so SSR
  // and initial client hydration render identical disabled state without permanently stranding PiP.
  const [fullscreenSupported, setFullscreenSupported] = React.useState(false);
  const [pipSupported, setPipSupported] = React.useState(false);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    setFullscreenSupported(
      typeof containerRef.current?.requestFullscreen === "function" &&
        document.fullscreenEnabled !== false,
    );
    setPipSupported(
      Boolean(src) &&
        "pictureInPictureEnabled" in document &&
        Boolean(
          (document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled,
        ),
    );
  }, [src]);

  // Sync fullscreen & PiP state strictly from real browser DOM events
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const syncFullscreen = () => {
      const node = containerRef.current;
      setFullscreen(Boolean(node && document.fullscreenElement === node));
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  React.useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const onEnterPip = () => setPipActive(true);
    const onLeavePip = () => setPipActive(false);
    vid.addEventListener("enterpictureinpicture", onEnterPip);
    vid.addEventListener("leavepictureinpicture", onLeavePip);
    return () => {
      vid.removeEventListener("enterpictureinpicture", onEnterPip);
      vid.removeEventListener("leavepictureinpicture", onLeavePip);
    };
  }, [src]);

  // Draw crisp offline 16:9 canvas frame synced to currentSec & live CSS tokens
  const drawCanvasFrame = React.useCallback((timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bg = readTokenColor("--surface-code", "transparent");
    const card = readTokenColor("--card", "transparent");
    const fg = readTokenColor("--foreground", "currentColor");
    const mutedFg = readTokenColor("--muted-foreground", "currentColor");
    const c1 = readTokenColor("--chart-1", "currentColor");
    const c2 = readTokenColor("--chart-2", "currentColor");
    const c3 = readTokenColor("--chart-3", "currentColor");
    const border = readTokenColor("--border-strong", "currentColor");
    const fontSans = readTokenColor("--font-sans", "sans-serif");
    const fontMono = readTokenColor("--font-mono", "monospace");

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric grid
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.35;
    for (let x = 48; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 48; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Animated telemetry waves synced to playback timeline
    const drawWave = (color: string, amp: number, freq: number, phase: number, baseY: number) => {
      ctx!.beginPath();
      ctx!.strokeStyle = color;
      ctx!.lineWidth = 2.5;
      for (let x = 0; x <= w; x += 8) {
        const y = baseY + Math.sin(x * freq + timeSec * 2.2 + phase) * amp;
        if (x === 0) ctx!.moveTo(x, y);
        else ctx!.lineTo(x, y);
      }
      ctx!.stroke();
    };
    drawWave(c1, 28, 0.012, 0, h * 0.56);
    drawWave(c3, 20, 0.017, 1.8, h * 0.62);
    drawWave(c2, 14, 0.022, 3.2, h * 0.68);

    // Floating telemetry pill card
    ctx.fillStyle = card;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(28, 24, 240, 62);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = border;
    ctx.strokeRect(28, 24, 240, 62);

    ctx.fillStyle = fg;
    ctx.font = `600 14px ${fontSans}`;
    ctx.fillText("TABULA STREAM TELEMETRY", 44, 49);
    ctx.fillStyle = mutedFg;
    ctx.font = `500 12px ${fontMono}`;
    ctx.fillText(`FRAME ${String(Math.floor(timeSec * 30)).padStart(4, "0")} · ${fmtSec(timeSec)}`, 44, 70);
  }, []);

  React.useEffect(() => {
    if (!src) drawCanvasFrame(currentSec);
  }, [src, currentSec, drawCanvasFrame]);

  // Re-draw offline canvas live on global theme / appearance switches
  React.useEffect(() => {
    if (src || typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => drawCanvasFrame(currentSec));
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-appearance"],
    });
    return () => obs.disconnect();
  }, [src, currentSec, drawCanvasFrame]);

  // Drive offline 24s loop via requestAnimationFrame when playing
  React.useEffect(() => {
    if (!playing || src) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      const id = setInterval(() => {
        setCurrentSec((prev) => {
          const next = prev + 0.5 * speed;
          if (next >= duration) {
            setPlaying(false);
            return 0;
          }
          return next;
        });
      }, 500);
      return () => clearInterval(id);
    }

    let rafId = 0;
    let lastTs = performance.now();
    const step = (ts: number) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      setCurrentSec((prev) => {
        const next = prev + dt * speed;
        if (next >= duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, src, speed, duration]);

  React.useEffect(() => {
    const el = videoRef.current;
    if (!el || !src) return;
    el.playbackRate = speed;
    el.volume = muted ? 0 : volume / 100;
    el.muted = muted;
  }, [src, speed, volume, muted]);

  const seekTo = React.useCallback(
    (nextSec: number, announce = true) => {
      const clamped = Math.min(duration, Math.max(0, nextSec));
      setCurrentSec(clamped);
      if (videoRef.current && src) {
        videoRef.current.currentTime = clamped;
      }
      if (announce) {
        setAnnouncement(`Seeked to ${fmtSec(clamped)} of ${fmtSec(duration)}`);
      }
    },
    [duration, src],
  );

  const togglePlay = React.useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (videoRef.current && src) {
        if (next) void videoRef.current.play().catch(() => setPlaying(false));
        else videoRef.current.pause();
      }
      setAnnouncement(next ? "Playing video" : "Paused video");
      return next;
    });
  }, [src]);

  const toggleFullscreen = React.useCallback(() => {
    const node = containerRef.current;
    if (!node || typeof document === "undefined") return;
    if (document.fullscreenElement === node) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else if (typeof node.requestFullscreen === "function" && document.fullscreenEnabled !== false) {
      void node.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const togglePip = React.useCallback(() => {
    const vid = videoRef.current;
    if (!vid || !src || typeof document === "undefined" || !("pictureInPictureEnabled" in document)) return;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture?.().catch(() => undefined);
    } else {
      void vid.requestPictureInPicture?.().catch(() => undefined);
    }
  }, [src]);

  const ratioFromClientX = (clientX: number): number => {
    const el = scrubRef.current;
    const rect = el?.getBoundingClientRect();
    if (!el || !rect || rect.width <= 0 || !Number.isFinite(clientX)) return 0;
    const isRtl =
      typeof getComputedStyle === "function" && getComputedStyle(el).direction === "rtl";
    const offset = isRtl ? rect.right - clientX : clientX - rect.left;
    return Math.min(1, Math.max(0, offset / rect.width));
  };

  const showChrome = !playing || hovered || scrubHoverPct !== null || touchChromeVisible;

  return (
    <Surface
      ref={containerRef}
      tone="code"
      role="region"
      tabIndex={0}
      aria-label={title}
      data-slot="video-player"
      data-testid="ai-video-player"
      data-playing={playing ? "true" : "false"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setScrubHoverPct(null);
      }}
      onKeyDown={(ev) => {
        // Never hijack modifier combos (Ctrl/Cmd+C, etc.) or focused child controls
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (isInteractiveDescendant(ev.target, ev.currentTarget)) return;
        const key = ev.key.toLowerCase();
        if (ev.key === " " || key === "k") {
          ev.preventDefault();
          togglePlay();
        } else if (ev.key === "ArrowLeft" || key === "j") {
          ev.preventDefault();
          seekTo(currentSec - 10);
        } else if (ev.key === "ArrowRight" || key === "l") {
          ev.preventDefault();
          seekTo(currentSec + 10);
        } else if (key === "m") {
          ev.preventDefault();
          setMuted((m) => !m);
        } else if (key === "c") {
          ev.preventDefault();
          setCcEnabled((c) => !c);
        } else if (key === "f") {
          ev.preventDefault();
          toggleFullscreen();
        }
      }}
      className={cn(
        "group relative aspect-video min-h-56 w-full min-w-0 overflow-hidden",
        className,
      )}
    >
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>

      {src ? (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          onClick={() => {
            setTouchChromeVisible(true);
            togglePlay();
          }}
          onLoadedMetadata={(ev) => {
            applyInitialSeek(ev.currentTarget);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(ev) => setCurrentSec(ev.currentTarget.currentTime)}
          onEnded={() => setPlaying(false)}
          onError={() => setPlaying(false)}
          className="size-full cursor-pointer object-cover"
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          onClick={() => {
            setTouchChromeVisible(true);
            togglePlay();
          }}
          className="block size-full cursor-pointer object-cover"
        />
      )}

      {/* Opaque Synchronized Caption Pill */}
      {activeCue ? (
        <div
          className="pointer-events-none absolute inset-x-4 bottom-20 flex justify-center sm:bottom-22"
          data-testid="video-caption-cue"
        >
          <span className="max-w-full rounded-[var(--radius-control)] bg-tooltip-bg px-3 py-1 text-center text-xs font-medium text-tooltip-fg shadow-[var(--shadow-popover)]">
            {activeCue.text}
          </span>
        </div>
      ) : null}

      {/* Minimal SwiftUI / M3 Overlay Chrome (always touch-accessible via .tb-touch-chrome) */}
      <div
        data-contrast-verified="true"
        className={cn(
          "tb-touch-chrome absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-background/95 via-background/75 to-transparent px-3 pb-2.5 pt-8 transition-opacity duration-150",
          showChrome ? "opacity-100" : "opacity-0 group-focus-within:opacity-100",
        )}
      >
        {/* Scrub Track with Keyboard Navigation & Hover Timestamp Preview Pill */}
        <div
          ref={scrubRef}
          data-slot="slider"
          role="slider"
          tabIndex={0}
          aria-label={`Seek ${title}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentSec)}
          aria-valuetext={`${fmtSec(currentSec)} of ${fmtSec(duration)}`}
          onKeyDown={(ev) => {
            const el = scrubRef.current;
            const isRtl =
              el !== null &&
              typeof getComputedStyle === "function" &&
              getComputedStyle(el).direction === "rtl";
            const hStep = isRtl ? -5 : 5;
            if (ev.key === "ArrowLeft") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(currentSec - hStep);
            } else if (ev.key === "ArrowRight") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(currentSec + hStep);
            } else if (ev.key === "PageUp") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(currentSec + 10);
            } else if (ev.key === "PageDown") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(currentSec - 10);
            } else if (ev.key === "Home") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(0);
            } else if (ev.key === "End") {
              ev.preventDefault();
              ev.stopPropagation();
              seekTo(duration);
            } else if (ev.key === " ") {
              ev.preventDefault();
              ev.stopPropagation();
              togglePlay();
            }
          }}
          onPointerDown={(ev) => {
            draggingRef.current = true;
            ev.currentTarget.setPointerCapture?.(ev.pointerId);
            const r = ratioFromClientX(ev.clientX);
            setScrubHoverPct(r * 100);
            seekTo(r * duration);
          }}
          onPointerMove={(ev) => {
            const r = ratioFromClientX(ev.clientX);
            setScrubHoverPct(r * 100);
            if (draggingRef.current) seekTo(r * duration, false);
          }}
          onPointerLeave={() => {
            if (!draggingRef.current) setScrubHoverPct(null);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            setScrubHoverPct(null);
          }}
          className="relative flex h-4 w-full cursor-pointer select-none items-center"
        >
          {scrubHoverPct !== null ? (
            <span
              style={{ "--scrub-hover-pct": `${Math.min(92, Math.max(8, scrubHoverPct))}%` } as React.CSSProperties}
              className="tb-scrub-pill pointer-events-none absolute -top-7 -translate-x-1/2 rtl:translate-x-1/2 rounded-full bg-tooltip-bg px-2 py-0.5 font-mono text-micro font-medium text-tooltip-fg shadow-[var(--shadow-popover)] tb-tabular"
            >
              {fmtSec((scrubHoverPct / 100) * duration)}
            </span>
          ) : null}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>

        {/* Transport & Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <IconButton
              size="sm"
              variant="filled"
              ariaLabel={playing ? "Pause video" : "Play video"}
              tooltip={playing ? "Pause (Space)" : "Play (Space)"}
              onClick={togglePlay}
            >
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel="Skip back 10 seconds"
              tooltip="-10s (←)"
              onClick={() => seekTo(currentSec - 10)}
            >
              <RotateCcw aria-hidden="true" />
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel="Skip forward 10 seconds"
              tooltip="+10s (→)"
              onClick={() => seekTo(currentSec + 10)}
            >
              <RotateCw aria-hidden="true" />
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel={muted || volume === 0 ? "Unmute video" : "Mute video"}
              tooltip={muted || volume === 0 ? "Unmute (M)" : "Mute (M)"}
              active={muted || volume === 0}
              onClick={() => setMuted((m) => !m)}
            >
              {muted || volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
            </IconButton>
            <div className="hidden w-20 sm:flex">
              <Slider
                aria-label="Video volume"
                value={[muted ? 0 : volume]}
                min={0}
                max={100}
                step={5}
                onValueChange={(vals) => {
                  const next = vals[0] ?? 80;
                  setVolume(next);
                  if (next > 0 && muted) setMuted(false);
                }}
              />
            </div>
            <span className="ms-1 font-mono text-micro text-foreground tb-tabular">
              {fmtSec(currentSec)} / {fmtSec(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2 font-mono text-micro tb-tabular"
              aria-label={`Video playback speed ${speed}x`}
              onClick={() => setSpeedIdx((i) => (i + 1) % VIDEO_SPEEDS.length)}
            >
              {speed}x
            </Button>
            <IconButton
              size="sm"
              ariaLabel={ccEnabled ? "Hide captions" : "Show captions"}
              tooltip={ccEnabled ? "Captions On (C)" : "Captions Off (C)"}
              active={ccEnabled}
              onClick={() => setCcEnabled((c) => !c)}
            >
              <Subtitles aria-hidden="true" />
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel="Toggle Picture-in-Picture"
              tooltip="Picture-in-Picture"
              active={pipActive}
              disabled={!pipSupported}
              onClick={togglePip}
            >
              <PictureInPicture2 aria-hidden="true" />
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              tooltip={fullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
              active={fullscreen}
              disabled={!fullscreenSupported}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </IconButton>
          </div>
        </div>
      </div>
    </Surface>
  );
}
