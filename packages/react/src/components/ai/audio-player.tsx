import * as React from "react";
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Slider } from "../ui/slider.tsx";
import { Surface } from "../ui/surface.tsx";

const DEFAULT_BARS = [
  24, 46, 68, 38, 82, 94, 56, 42, 86, 74, 50, 32, 70, 96, 62, 44, 78, 54, 36, 66, 84, 48, 60, 34,
  42, 76, 88, 52, 64, 38, 72, 44,
] as const;

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
const CHIME_FREQS = [261.63, 329.63, 392.0, 493.88, 523.25, 392.0, 329.63, 293.66] as const;

export interface AudioPlayerProps {
  title?: string;
  subtitle?: string;
  src?: string;
  durationSec?: number;
  initialTimeSec?: number;
  bars?: readonly number[];
  className?: string;
}

function fmtSec(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function AudioPlayer({
  title = "Voice Summary",
  subtitle,
  src,
  durationSec = 54,
  initialTimeSec = 0,
  bars = DEFAULT_BARS,
  className,
}: AudioPlayerProps) {
  const [playing, setPlaying] = React.useState(false);
  const [currentSec, setCurrentSec] = React.useState(() => Math.min(durationSec, Math.max(0, initialTimeSec)));
  const [duration, setDuration] = React.useState(durationSec);
  const [speedIdx, setSpeedIdx] = React.useState(1); // 1x
  const [volume, setVolume] = React.useState(80);
  const [muted, setMuted] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");

  const audioRef = React.useRef<HTMLAudioElement>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const scrubRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const noteIdxRef = React.useRef(0);
  const initialSeekAppliedSrcRef = React.useRef<string | null>(null);

  const speed = SPEEDS[speedIdx] ?? 1;
  const effectiveVolume = muted ? 0 : volume / 100;
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentSec / duration)) : 0;

  const applyInitialSeek = React.useCallback(
    (el: HTMLAudioElement) => {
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
    setDuration(durationSec);
  }, [durationSec]);

  React.useEffect(() => {
    if (!src) {
      initialSeekAppliedSrcRef.current = null;
      return;
    }
    const el = audioRef.current;
    if (el && el.readyState >= 1) {
      applyInitialSeek(el);
    }
  }, [src, applyInitialSeek]);

  React.useEffect(() => {
    const el = audioRef.current;
    if (!el || !src) return;
    el.playbackRate = speed;
    el.volume = effectiveVolume;
    el.muted = muted;
  }, [src, speed, effectiveVolume, muted]);

  const playSynthPulse = React.useCallback(
    (vol: number) => {
      if (src || vol <= 0 || typeof window === "undefined") return;
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtor();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const now = ctx.currentTime;
        const freq = CHIME_FREQS[noteIdxRef.current % CHIME_FREQS.length] ?? 329.63;
        noteIdxRef.current += 1;

        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1100, now);

        const peak = Math.min(0.08, vol * 0.08);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch {
        // Safe fallback in restricted/headless environments
      }
    },
    [src],
  );

  React.useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Offline timer + subtle WebAudio synth pulses when src is omitted
  React.useEffect(() => {
    if (!playing || src) return;
    let tickCount = 0;
    playSynthPulse(effectiveVolume);
    const id = setInterval(() => {
      tickCount += 1;
      if (tickCount % 3 === 0) playSynthPulse(effectiveVolume);
      setCurrentSec((prev) => {
        const next = prev + 0.25 * speed;
        if (next >= duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(id);
  }, [playing, src, speed, duration, effectiveVolume, playSynthPulse]);

  const seekTo = React.useCallback(
    (nextSec: number, announce = true) => {
      const clamped = Math.min(duration, Math.max(0, nextSec));
      setCurrentSec(clamped);
      if (audioRef.current && src) {
        audioRef.current.currentTime = clamped;
      }
      if (announce) {
        setAnnouncement(`Seeked to ${fmtSec(clamped)} of ${fmtSec(duration)}`);
      }
    },
    [duration, src],
  );

  const togglePlay = () => {
    const next = !playing;
    setPlaying(next);
    setAnnouncement(next ? "Playing audio" : "Paused audio");
    if (audioRef.current && src) {
      if (next) void audioRef.current.play().catch(() => setPlaying(false));
      else audioRef.current.pause();
    }
  };

  const seekFromPointer = (clientX: number) => {
    const el = scrubRef.current;
    const rect = el?.getBoundingClientRect();
    if (!el || !rect || rect.width <= 0 || !Number.isFinite(clientX)) return;
    const isRtl =
      typeof getComputedStyle === "function" && getComputedStyle(el).direction === "rtl";
    const offset = isRtl ? rect.right - clientX : clientX - rect.left;
    const ratio = Math.min(1, Math.max(0, offset / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <Surface
      tone="card"
      className={cn(
        "flex min-w-0 flex-col gap-3 p-3.5 text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-audio-player"
      data-playing={playing ? "true" : "false"}
    >
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
      {src ? (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={(ev) => {
            applyInitialSeek(ev.currentTarget);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(ev) => setCurrentSec(ev.currentTarget.currentTime)}
          onEnded={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      ) : null}

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
          <Volume2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{title}</span>
          {subtitle ? <span className="hidden truncate text-muted-foreground sm:inline">· {subtitle}</span> : null}
        </span>
        <span className="shrink-0 font-mono text-micro text-muted-foreground tb-tabular">
          {fmtSec(currentSec)} / {fmtSec(duration)}
        </span>
      </div>

      {/* Full-width clickable & pointer-draggable waveform scrubber */}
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
        onPointerDown={(ev) => {
          draggingRef.current = true;
          ev.currentTarget.setPointerCapture?.(ev.pointerId);
          seekFromPointer(ev.clientX);
        }}
        onPointerMove={(ev) => {
          if (draggingRef.current) seekFromPointer(ev.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onKeyDown={(ev) => {
          const el = scrubRef.current;
          const isRtl =
            el !== null &&
            typeof getComputedStyle === "function" &&
            getComputedStyle(el).direction === "rtl";
          const hStep = isRtl ? -5 : 5;
          if (ev.key === "ArrowRight") {
            ev.preventDefault();
            seekTo(currentSec + hStep);
          } else if (ev.key === "ArrowLeft") {
            ev.preventDefault();
            seekTo(currentSec - hStep);
          } else if (ev.key === "PageUp") {
            ev.preventDefault();
            seekTo(currentSec + 10);
          } else if (ev.key === "PageDown") {
            ev.preventDefault();
            seekTo(currentSec - 10);
          } else if (ev.key === "Home") {
            ev.preventDefault();
            seekTo(0);
          } else if (ev.key === "End") {
            ev.preventDefault();
            seekTo(duration);
          } else if (ev.key === " ") {
            ev.preventDefault();
            togglePlay();
          }
        }}
        className="flex h-10 w-full min-w-0 cursor-pointer select-none items-center gap-1 rounded-[var(--radius-control)] bg-surface-subtle/60 px-2.5 py-1.5"
      >
        {bars.map((height, idx) => {
          const frac = (idx + 1) / bars.length;
          const active = frac <= progress;
          const barStyle = { "--bar-h": `${Math.max(20, height)}%` } as React.CSSProperties;
          return (
            <span
              key={idx}
              aria-hidden="true"
              style={barStyle}
              className={cn(
                "tb-audio-bar block min-w-0 flex-1 rounded-full transition-colors",
                active ? "bg-primary" : "bg-muted-foreground/30",
              )}
            />
          );
        })}
      </div>

      {/* Responsive transport controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <IconButton
            size="sm"
            ariaLabel="Skip back 15 seconds"
            tooltip="-15s"
            onClick={() => seekTo(currentSec - 15)}
          >
            <RotateCcw aria-hidden="true" />
          </IconButton>
          <IconButton
            size="lg"
            variant="filled"
            ariaLabel={playing ? "Pause audio" : "Play audio"}
            tooltip={playing ? "Pause" : "Play"}
            onClick={togglePlay}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Skip forward 15 seconds"
            tooltip="+15s"
            onClick={() => seekTo(currentSec + 15)}
          >
            <RotateCw aria-hidden="true" />
          </IconButton>
        </div>

        <div className="flex items-center gap-2">
          <IconButton
            size="sm"
            ariaLabel={muted || volume === 0 ? "Unmute audio" : "Mute audio"}
            tooltip={muted || volume === 0 ? "Unmute" : "Mute"}
            active={muted || volume === 0}
            onClick={() => setMuted((m) => !m)}
          >
            {muted || volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </IconButton>
          <div className="hidden w-20 sm:flex">
            <Slider
              aria-label="Audio volume"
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
          <Button
            size="sm"
            variant="secondary"
            className="h-7 shrink-0 px-2.5 font-mono text-micro tb-tabular"
            aria-label={`Playback speed ${speed}x`}
            onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
          >
            {speed}x
          </Button>
        </div>
      </div>
    </Surface>
  );
}
