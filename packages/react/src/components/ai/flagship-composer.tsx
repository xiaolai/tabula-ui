import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { CirclePlus, CircleSlash } from "lucide-react";
import {
  isCoarsePointerDevice,
  shouldIgnoreEnterForIme,
  shouldSendOnEnter,
} from "../../lib/composer.ts";
import { useTabula } from "../../provider/TabulaProvider.tsx";
import type { DropdownOption } from "../Dropdown.tsx";
import { Alert } from "../ui/alert.tsx";
import { matchesAcceptPattern, type AttachmentChipItem } from "../ui/file-dropzone.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Attachments } from "./attachments.tsx";
import { ComposerOptionMenu } from "./composer-option-menu.tsx";
import {
  PromptInput,
  PromptInputModelSelect,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToolbar,
  PromptInputTools,
} from "./prompt-input.tsx";

export interface ComposerPromptHelper {
  id: string;
  label: string;
  description: string;
  prompt: string;
}

export interface FlagshipComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  isSteering?: boolean;
  sending?: boolean;
  disabled?: boolean;
  canSend?: boolean;
  rows?: number;
  /** Enter key policy; defaults to `TabulaProvider.displayProfile?.composer?.enterAction ?? "auto"`. */
  enterAction?: "auto" | "send" | "newline";
  files?: readonly AttachmentChipItem[];
  onAttachFiles?: (files: File[]) => void;
  onRetryFile?: (id: string) => void;
  onRemoveFile?: (id: string) => void;
  accept?: string;
  promptHelpers?: readonly ComposerPromptHelper[];
  modelLabel?: string;
  modelValue?: string;
  modelOptions?: readonly DropdownOption[];
  onSelectModel?: (value: string) => void;
  warning?: string | null;
  notice?: string | null;
  warningTestId?: string;
  noticeTestId?: string;
  testId?: string;
  chipTestId?: string;
  onCompositionStart?: (ev: CompositionEvent<HTMLTextAreaElement>) => void;
  onCompositionEnd?: (ev: CompositionEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: (ev: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (ev: ClipboardEvent<HTMLTextAreaElement>) => void;
  className?: string;
}

/**
 * Canonical Flagship Composer shell:
 * - Calm neutral resting hairline border on focus (zero focus border highlight)
 * - Zero internal horizontal divider lines
 * - Uniform quiet neutral bottom-left circular icons (CirclePlus attach, CircleSlash helpers)
 * - Right rail: Model selector + subtle vertical divider + equal-diameter 32px Send/Steer CTA
 * - Send/Steer only — ZERO user-facing Stop button inside Composer (FT41 parity)
 */
export function FlagshipComposer({
  value,
  onChange,
  onSubmit,
  placeholder,
  isSteering = false,
  sending = false,
  disabled = false,
  canSend: canSendProp,
  rows: rowsProp,
  enterAction,
  files = [],
  onAttachFiles,
  onRetryFile,
  onRemoveFile,
  accept,
  promptHelpers,
  modelLabel,
  modelValue,
  modelOptions,
  onSelectModel,
  warning,
  notice,
  warningTestId,
  noticeTestId,
  testId,
  chipTestId = "attachment-chip",
  onCompositionStart,
  onCompositionEnd,
  onKeyDown,
  onPaste,
  className,
}: FlagshipComposerProps) {
  const tabula = useTabula();
  const resolvedEnterAction = enterAction ?? tabula.displayProfile?.composer?.enterAction ?? "auto";
  const [dragging, setDragging] = useState(false);
  const [openMenu, setOpenMenu] = useState<"helpers" | "model" | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const compositionEndAtRef = useRef(0);

  const hasUploading = files.some((f) => f.status === "uploading");
  const hasFailed = files.some((f) => f.status === "failed" || f.status === "error");
  // Wave D: Enforce disabled/sending/attachment safety guards EVEN when consumer passes canSend={true}
  const canSend =
    !disabled &&
    !sending &&
    !hasUploading &&
    !hasFailed &&
    (canSendProp !== undefined ? canSendProp : value.trim().length > 0);

  const rows = rowsProp ?? Math.min(8, Math.max(1, value.split("\n").length));

  const handleCompositionStart = (ev: CompositionEvent<HTMLTextAreaElement>) => {
    composingRef.current = true;
    onCompositionStart?.(ev);
  };

  const handleCompositionEnd = (ev: CompositionEvent<HTMLTextAreaElement>) => {
    composingRef.current = false;
    compositionEndAtRef.current = Date.now();
    onCompositionEnd?.(ev);
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    // Wave H: Run IME guard BEFORE consumer onKeyDown so composing/post-composition Enter never submits or leaks,
    // and continue Enter send policy after consumer onKeyDown unless ev.defaultPrevented.
    const imeBlocked = shouldIgnoreEnterForIme({
      isComposing: Boolean(ev.nativeEvent.isComposing),
      composing: composingRef.current,
      keyCode: ev.keyCode,
      now: Date.now(),
      compositionEndAt: compositionEndAtRef.current,
    });
    if (imeBlocked && (ev.key === "Enter" || ev.keyCode === 229)) {
      return;
    }
    onKeyDown?.(ev);
    if (ev.defaultPrevented || sending) return;
    if (
      shouldSendOnEnter({
        key: ev.key,
        shiftKey: ev.shiftKey,
        metaKey: ev.metaKey,
        ctrlKey: ev.ctrlKey,
        enterAction: resolvedEnterAction,
        isCoarsePointer: isCoarsePointerDevice(),
        imeBlocked,
      }) &&
      canSend
    ) {
      ev.preventDefault();
      onSubmit();
    }
  };

  const handleDrop = (ev: DragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragging(false);
    if (disabled || !onAttachFiles) return;
    const dropped = Array.from(ev.dataTransfer?.files ?? []);
    const accepted = accept ? dropped.filter((f) => matchesAcceptPattern(f, accept)) : dropped;
    if (accepted.length > 0) onAttachFiles(accepted);
  };

  const handleFileChange = (ev: ChangeEvent<HTMLInputElement>) => {
    if (disabled || !onAttachFiles) return;
    const picked = Array.from(ev.target.files ?? []);
    const accepted = accept ? picked.filter((f) => matchesAcceptPattern(f, accept)) : picked;
    if (accepted.length > 0) onAttachFiles(accepted);
    ev.target.value = "";
  };

  // Wave N P1-4: Close any open popover menus whenever `disabled` becomes true
  useEffect(() => {
    if (disabled) setOpenMenu(null);
  }, [disabled]);

  const insertHelperPrompt = (prompt: string) => {
    if (disabled) return;
    const trimmed = value.trim();
    onChange(trimmed ? `${value}\n${prompt}` : prompt);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const hasModelSelect = Boolean(modelOptions && modelOptions.length > 0 && onSelectModel);

  return (
    <PromptInput
      {...(testId ? { "data-testid": testId } : {})}
      dragging={dragging}
      className={className}
      onDragOver={(ev) => {
        ev.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {files.length > 0 ? (
        <Attachments
          items={files}
          chipTestId={chipTestId}
          {...(!disabled && onRetryFile ? { onRetry: onRetryFile } : {})}
          {...(!disabled && onRemoveFile ? { onRemove: onRemoveFile } : {})}
        />
      ) : null}

      {warning ? (
        <div {...(warningTestId ? { "data-testid": warningTestId } : {})}>
          <Alert tone="warning">{warning}</Alert>
        </div>
      ) : null}
      {notice ? (
        <div {...(noticeTestId ? { "data-testid": noticeTestId } : {})}>
          <Alert tone="info">{notice}</Alert>
        </div>
      ) : null}

      <PromptInputTextarea
        ref={textareaRef}
        rows={rows}
        value={value}
        disabled={disabled}
        onChange={(ev) => {
          if (disabled) return;
          onChange(ev.target.value);
        }}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onKeyDown={handleKeyDown}
        onPaste={disabled ? undefined : onPaste}
        placeholder={placeholder ?? (isSteering ? "Steer the running reply…" : "Message your Agent…")}
        aria-label="Message composer"
      />

      <PromptInputToolbar>
        <PromptInputTools>
          {onAttachFiles ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={accept}
                disabled={disabled}
                hidden
                onChange={handleFileChange}
                aria-label="Attach files"
              />
              <IconButton
                ariaLabel="Attach files"
                tooltip="Attach files"
                size="sm"
                disabled={disabled}
                className="[&_svg]:size-4"
                onClick={() => fileInputRef.current?.click()}
              >
                <CirclePlus strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            </>
          ) : null}
          {promptHelpers && promptHelpers.length > 0 ? (
            <ComposerOptionMenu
              open={!disabled && openMenu === "helpers"}
              onOpenChange={(next) => {
                if (disabled) {
                  setOpenMenu(null);
                  return;
                }
                setOpenMenu(next ? "helpers" : null);
              }}
              title="Quick Prompts"
              align="start"
              anchorToComposer
              items={promptHelpers.map((h) => ({
                value: h.id,
                label: h.label,
                description: h.description,
              }))}
              onSelect={(id) => {
                if (disabled) return;
                const chosen = promptHelpers.find((h) => h.id === id);
                if (chosen) insertHelperPrompt(chosen.prompt);
              }}
              renderTrigger={(triggerProps) => (
                <IconButton
                  {...triggerProps}
                  disabled={disabled}
                  ariaLabel="Quick prompt starters"
                  tooltip="Quick prompts"
                  size="sm"
                  className="[&_svg]:size-4"
                  data-testid="composer-prompt-helpers"
                >
                  <CircleSlash strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
              )}
            />
          ) : null}
        </PromptInputTools>

        <div className="flex items-center gap-1.5">
          {hasModelSelect ? (
            <>
              <PromptInputModelSelect
                label={modelLabel ?? "Model"}
                value={modelValue ?? ""}
                options={modelOptions!}
                onSelect={(next) => {
                  if (disabled) return;
                  onSelectModel!(next);
                }}
                disabled={disabled}
                ariaLabel="Select LLM profile"
                open={!disabled && openMenu === "model"}
                onOpenChange={(next) => {
                  if (disabled) {
                    setOpenMenu(null);
                    return;
                  }
                  setOpenMenu(next ? "model" : null);
                }}
                anchorToComposer
              />
              <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
            </>
          ) : null}

          <PromptInputSubmit
            disabled={!canSend}
            sending={sending}
            isSteering={isSteering}
            onClick={onSubmit}
          />
        </div>
      </PromptInputToolbar>
    </PromptInput>
  );
}
