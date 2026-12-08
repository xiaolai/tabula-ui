import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "../lib/utils.ts";
import { useTabulaMessages } from "../provider/TabulaProvider.tsx";
import { Button } from "./ui/button.tsx";
import { IconButton } from "./ui/icon-button.tsx";

export const COPY_CONFIRM_MS = 1800;

export interface CopyButtonProps {
  value: string | (() => string);
  label?: string;
  copiedLabel?: string;
  iconOnly?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onCopied?: (value: string) => void;
  className?: string;
}

/**
 * Accessible copy-to-clipboard button with 1.8s checkmark confirmation and i18n messages.
 */
export function CopyButton({
  value,
  label,
  copiedLabel,
  iconOnly = true,
  disabled = false,
  ariaLabel,
  onCopied,
  className,
}: CopyButtonProps) {
  const messages = useTabulaMessages();
  const resolvedLabel = label ?? messages.copy;
  const resolvedCopied = copiedLabel ?? messages.copied;
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copySeqRef = useRef(0);

  useEffect(() => {
    copySeqRef.current += 1;
    setCopied(false);
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, [value]);

  useEffect(() => {
    return () => {
      copySeqRef.current += 1;
      if (timerRef.current !== undefined) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (disabled) return;
    const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== "function") {
      return;
    }
    const seq = ++copySeqRef.current;
    try {
      const resolvedValue = typeof value === "function" ? value() : value;
      await clipboard.writeText(resolvedValue);
      if (copySeqRef.current !== seq) return;
      setCopied(true);
      onCopied?.(resolvedValue);
      if (timerRef.current !== undefined) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (copySeqRef.current === seq) setCopied(false);
      }, COPY_CONFIRM_MS);
    } catch {
      // Do not leave `copied` stuck true if a subsequent clipboard write fails.
      if (copySeqRef.current === seq) {
        if (timerRef.current !== undefined) {
          clearTimeout(timerRef.current);
          timerRef.current = undefined;
        }
        setCopied(false);
      }
    }
  };

  const resolvedAria = ariaLabel ?? (copied ? resolvedCopied : resolvedLabel);

  if (iconOnly) {
    return (
      <IconButton
        size="sm"
        disabled={disabled}
        ariaLabel={resolvedAria}
        title={copied ? resolvedCopied : resolvedLabel}
        data-copied={copied ? "true" : "false"}
        {...(className ? { className } : {})}
        onClick={() => void handleCopy()}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </IconButton>
    );
  }

  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={disabled}
      onClick={() => void handleCopy()}
      aria-label={resolvedAria}
      title={copied ? resolvedCopied : resolvedLabel}
      data-copied={copied ? "true" : "false"}
      className={cn("h-7 px-2.5 text-xs", className)}
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden="true" />
      ) : (
        <Copy className="size-3.5" aria-hidden="true" />
      )}
      <span>{copied ? resolvedCopied : resolvedLabel}</span>
    </Button>
  );
}
