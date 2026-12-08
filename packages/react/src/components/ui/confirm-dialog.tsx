import * as React from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { AlertTriangle } from "lucide-react";
import { shouldIgnoreEnterForIme } from "../../lib/composer.ts";
import { cn } from "../../lib/utils.ts";
import {
  usePortalAnchor,
  usePortalContainer,
  useTabulaMessages,
} from "../../provider/TabulaProvider.tsx";
import { Alert } from "./alert.tsx";
import { Button } from "./button.tsx";
import { Input } from "./input.tsx";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmPhrase?: string;
  confirmPhrasePrompt?: (phrase: string) => React.ReactNode;
  confirmDisabled?: boolean;
  destructive?: boolean;
  busy?: boolean;
  portalContainer?: HTMLElement | null;
  children?: React.ReactNode;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  confirmPhrase,
  confirmPhrasePrompt,
  confirmDisabled = false,
  destructive = true,
  busy = false,
  portalContainer,
  children,
  onConfirm,
}: ConfirmDialogProps) {
  const messages = useTabulaMessages();
  const [anchorRef, anchorMarker] = usePortalAnchor();
  const container = usePortalContainer(portalContainer, anchorRef.current);

  const [typed, setTyped] = React.useState("");
  const [internalBusy, setInternalBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const phraseInputId = React.useId();
  const composingRef = React.useRef(false);
  const compositionEndAtRef = React.useRef(0);
  const sessionEpochRef = React.useRef(0);
  const submittingRef = React.useRef(false);

  // P1-02 & Wave K: Advance session epoch & reset state whenever controlled `open` transitions to false
  // so stale in-flight async confirmations from a closed dialog can never unlock or set errors on a reopened one.
  React.useEffect(() => {
    if (!open) {
      sessionEpochRef.current += 1;
      submittingRef.current = false;
      setTyped("");
      setErrorMsg(null);
      setInternalBusy(false);
    }
  }, [open]);

  const isBusy = busy || internalBusy;
  const phraseMismatch = Boolean(confirmPhrase && typed.trim() !== confirmPhrase);
  const resolvedConfirmLabel = confirmLabel ?? messages.confirm;
  const resolvedCancelLabel = cancelLabel ?? messages.cancel;

  const handleOpenChange = (next: boolean) => {
    // P1-02: Block dismiss while busy so a running destructive action cannot be silently orphaned.
    if (!next && isBusy) return;
    if (!next) {
      setTyped("");
      setErrorMsg(null);
    }
    onOpenChange(next);
  };

  const executeConfirm = React.useCallback(async () => {
    if (submittingRef.current || isBusy || phraseMismatch || confirmDisabled) return;
    const epoch = sessionEpochRef.current;
    submittingRef.current = true;
    setErrorMsg(null);
    setInternalBusy(true);
    try {
      await onConfirm();
    } catch (err) {
      if (sessionEpochRef.current === epoch) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (sessionEpochRef.current === epoch) {
        submittingRef.current = false;
        setInternalBusy(false);
      }
    }
  }, [isBusy, phraseMismatch, confirmDisabled, onConfirm]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      shouldIgnoreEnterForIme({
        isComposing: false,
        composing: composingRef.current,
        keyCode: 0,
        now: Date.now(),
        compositionEndAt: compositionEndAtRef.current,
      })
    ) {
      return;
    }
    void executeConfirm();
  };

  return (
    <>
      {anchorMarker}
      <AlertDialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        <AlertDialogPrimitive.Portal container={container}>
          <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-overlay backdrop-blur-[var(--blur-overlay)]" />
          <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 pointer-events-none">
            <AlertDialogPrimitive.Content
              data-slot="confirm-dialog"
              onEscapeKeyDown={(event) => {
                if (isBusy) event.preventDefault();
              }}
              className={cn(
                "pointer-events-auto grid max-h-[var(--layout-overlay-max-h)] w-[min(28rem,100%)] gap-4 overflow-y-auto rounded-[var(--radius-surface)] border border-border bg-card p-6 text-card-foreground shadow-[var(--shadow-modal)]",
              )}
            >
              <form onSubmit={handleSubmit} className="grid gap-4">
                <div className="flex items-start gap-3">
                  {destructive ? (
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-destructive"
                    >
                      <AlertTriangle className="size-5" />
                    </span>
                  ) : null}
                  <div className="flex min-w-0 flex-col gap-1.5 text-start">
                    <AlertDialogPrimitive.Title className="m-0 text-base font-semibold tracking-[var(--tracking-tight)] text-foreground">
                      {title}
                    </AlertDialogPrimitive.Title>
                    <AlertDialogPrimitive.Description className="m-0 text-sm text-muted-foreground">
                      {description}
                    </AlertDialogPrimitive.Description>
                  </div>
                </div>

                {confirmPhrase ? (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={phraseInputId} className="text-xs text-muted-foreground">
                      {confirmPhrasePrompt
                        ? confirmPhrasePrompt(confirmPhrase)
                        : messages.typePhraseToConfirm(confirmPhrase)}
                    </label>
                    <Input
                      id={phraseInputId}
                      type="text"
                      value={typed}
                      onCompositionStart={() => {
                        composingRef.current = true;
                      }}
                      onCompositionEnd={() => {
                        composingRef.current = false;
                        compositionEndAtRef.current = Date.now();
                      }}
                      onKeyDown={(ev) => {
                        if (
                          ev.key === "Enter" &&
                          shouldIgnoreEnterForIme({
                            isComposing: Boolean(ev.nativeEvent.isComposing),
                            composing: composingRef.current,
                            keyCode: ev.keyCode,
                            now: Date.now(),
                            compositionEndAt: compositionEndAtRef.current,
                          })
                        ) {
                          ev.preventDefault();
                        }
                      }}
                      onChange={(ev) => setTyped(ev.target.value)}
                      placeholder={confirmPhrase}
                      spellCheck={false}
                      autoComplete="off"
                      disabled={isBusy}
                    />
                  </div>
                ) : null}

                {children}

                {errorMsg ? (
                  <Alert tone="danger" role="alert">
                    {errorMsg}
                  </Alert>
                ) : null}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <AlertDialogPrimitive.Cancel asChild>
                    <Button variant="secondary" disabled={isBusy}>
                      {resolvedCancelLabel}
                    </Button>
                  </AlertDialogPrimitive.Cancel>
                  <Button
                    type="submit"
                    variant={destructive ? "danger-solid" : "primary"}
                    loading={isBusy}
                    disabled={isBusy || phraseMismatch || confirmDisabled}
                  >
                    {resolvedConfirmLabel}
                  </Button>
                </div>
              </form>
            </AlertDialogPrimitive.Content>
          </div>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </>
  );
}
