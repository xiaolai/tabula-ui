import { useEffect, useState } from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";

export type ToastTone = "default" | "success" | "warning" | "destructive";

export interface ToastActionSpec {
  label: string;
  onClick: () => void;
}

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
  action?: ToastActionSpec;
}

export interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
  open: boolean;
}

type Listener = (items: readonly ToastItem[]) => void;

let nextToastId = 1;
let toastStore: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  const snapshot = [...toastStore];
  for (const listener of listeners) listener(snapshot);
}

export function toast(input: ToastInput): string {
  const id = `tb-toast-${nextToastId++}`;
  const item: ToastItem = {
    ...input,
    id,
    tone: input.tone ?? "default",
    open: true,
  };
  toastStore = [...toastStore.slice(-4), item];
  emit();
  return id;
}

export function dismissToast(id?: string): void {
  if (!id) {
    toastStore = [];
  } else {
    toastStore = toastStore.filter((t) => t.id !== id);
  }
  emit();
}

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />;
  if (tone === "warning") return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />;
  if (tone === "destructive") return <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />;
  return <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />;
}

export function Toaster() {
  const [items, setItems] = useState<readonly ToastItem[]>(() => [...toastStore]);

  useEffect(() => {
    const listener: Listener = (next) => setItems(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={4500}>
      {items.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          open={item.open}
          duration={item.durationMs ?? 4500}
          onOpenChange={(open) => {
            if (!open) dismissToast(item.id);
          }}
          data-toast-tone={item.tone}
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-[var(--radius-surface)] border border-border bg-card p-3.5 text-card-foreground shadow-[var(--shadow-modal)]",
            item.tone === "destructive" && "border-destructive/30",
            item.tone === "success" && "border-ok/25",
            item.tone === "warning" && "border-warn/30",
          )}
        >
          <ToastToneIcon tone={item.tone} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastPrimitive.Title className="text-compact font-semibold text-foreground">
              {item.title}
            </ToastPrimitive.Title>
            {item.description ? (
              <ToastPrimitive.Description className="text-xs text-muted-foreground">
                {item.description}
              </ToastPrimitive.Description>
            ) : null}
          </div>
          {item.action ? (
            <ToastPrimitive.Action asChild altText={item.action.label}>
              <button
                type="button"
                data-slot="toast-action"
                onClick={item.action.onClick}
                className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-full bg-[var(--btn-tonal-bg)] px-3 text-xs font-medium text-[var(--btn-tonal-fg)] transition-colors hover:bg-[var(--btn-tonal-hover)]"
              >
                {item.action.label}
              </button>
            </ToastPrimitive.Action>
          ) : null}
          <ToastPrimitive.Close
            data-slot="toast-close"
            aria-label="Close notification"
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-[background-color,color] hover:bg-[var(--btn-ghost-hover)] hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(var(--layout-mobile-tabbar-h)+env(safe-area-inset-bottom,0rem)+var(--space-3))] end-4 z-[var(--z-toast)] flex w-[calc(100vw-var(--space-8))] max-w-sm flex-col gap-2 sm:bottom-4"
      />
    </ToastPrimitive.Provider>
  );
}
