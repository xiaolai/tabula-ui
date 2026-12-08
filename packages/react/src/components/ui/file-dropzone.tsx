import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  FileCode2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  RotateCw,
  Upload,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { useFormField } from "./form-field.tsx";
import { IconButton } from "./icon-button.tsx";

export interface AttachmentChipItem {
  id: string;
  name: string;
  sizeLabel?: string;
  kind?: "image" | "code" | "file";
  previewUrl?: string;
  status?: "uploading" | "ready" | "failed" | "error";
  progress?: number;
  error?: string | null;
  errorText?: string;
  canRetry?: boolean;
}

export type FileChipItem = AttachmentChipItem;

export interface AttachmentChipProps {
  item: AttachmentChipItem;
  disabled?: boolean;
  onRetry?: (id: string) => void;
  onRemove?: (id: string) => void;
  testId?: string;
  className?: string;
}

export type FileChipProps = AttachmentChipProps;

export function AttachmentChip({
  item,
  disabled = false,
  onRetry,
  onRemove,
  testId = "file-chip",
  className,
}: AttachmentChipProps) {
  const messages = useTabulaMessages();
  const isError = item.status === "failed" || item.status === "error";
  const isUploading = item.status === "uploading";
  const Icon =
    item.kind === "image"
      ? ImageIcon
      : item.kind === "code"
        ? FileCode2
        : item.kind === "file"
          ? FileText
          : Paperclip;
  const errMsg = item.error ?? item.errorText ?? "Failed";
  const showRetry = isError && Boolean(onRetry) && item.canRetry !== false;

  return (
    <span
      data-slot="chip"
      data-testid={testId}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 ps-2 pe-1 text-xs font-medium transition-colors",
        isError
          ? "border-destructive/30 bg-danger-soft text-danger-fg"
          : "border-border bg-surface-subtle text-foreground",
        className,
      )}
    >
      {item.previewUrl ? (
        <img
          src={item.previewUrl}
          alt={item.name}
          className="size-5 shrink-0 rounded-full border border-border object-cover"
        />
      ) : isUploading ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
      ) : (
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="max-w-44 truncate">
        {item.name}
        {item.sizeLabel ? ` · ${item.sizeLabel}` : ""}
        {isUploading
          ? item.progress !== undefined
            ? ` (${item.progress}%)`
            : " (Uploading...)"
          : isError
            ? ` (${errMsg})`
            : ""}
      </span>
      {showRetry && onRetry ? (
        <IconButton
          size="xs"
          variant="destructive"
          disabled={disabled}
          ariaLabel={`Retry ${item.name}`}
          title={`Retry ${item.name}`}
          onClick={() => {
            if (!disabled) onRetry(item.id);
          }}
        >
          <RotateCw aria-hidden="true" />
        </IconButton>
      ) : null}
      {onRemove ? (
        <IconButton
          size="xs"
          disabled={disabled}
          ariaLabel={messages.removeItem(item.name)}
          title={messages.removeItem(item.name)}
          onClick={() => {
            if (!disabled) onRemove(item.id);
          }}
        >
          <X aria-hidden="true" />
        </IconButton>
      ) : null}
    </span>
  );
}

export const FileChip = AttachmentChip;

export interface FileDropzoneProps {
  id?: string;
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxBytesLabel?: string;
  promptLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  files?: readonly FileChipItem[];
  onRetryFile?: (id: string) => void;
  onRemoveFile?: (id: string) => void;
  className?: string;
}

export function matchesAcceptPattern(file: File, accept: string): boolean {
  const tokens = accept
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const fileType = (file.type ?? "").toLowerCase();
  const fileName = (file.name ?? "").toLowerCase();

  for (const token of tokens) {
    if (token === "*" || token === "*/*") return true;
    if (token.startsWith(".")) {
      if (fileName.endsWith(token)) return true;
    } else if (token.endsWith("/*")) {
      const prefix = token.slice(0, -1); // e.g. "image/"
      if (fileType.startsWith(prefix)) return true;
    } else if (fileType === token) {
      return true;
    }
  }
  return false;
}

export function FileDropzone({
  id,
  onFilesSelected,
  accept,
  multiple = true,
  maxFiles,
  maxBytesLabel,
  promptLabel,
  disabled = false,
  invalid,
  files = [],
  onRetryFile,
  onRemoveFile,
  className,
}: FileDropzoneProps) {
  const messages = useTabulaMessages();
  const field = useFormField();
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resolvedInvalid = invalid ?? field?.invalid ?? false;

  const emitFiles = (list: FileList | null) => {
    if (disabled || !list || list.length === 0) return;
    let arr = Array.from(list);
    // P1-23: Enforce `accept` MIME/extension filtering and `multiple={false}` single-file cap on drop & picker
    if (accept && accept.trim()) {
      arr = arr.filter((file) => matchesAcceptPattern(file, accept));
    }
    if (arr.length === 0) return;
    const cap = !multiple ? 1 : maxFiles;
    onFilesSelected(cap !== undefined ? arr.slice(0, cap) : arr);
  };

  const handleDrop = (ev: DragEvent<HTMLButtonElement>) => {
    ev.preventDefault();
    setDragging(false);
    if (disabled) return;
    emitFiles(ev.dataTransfer?.files ?? null);
  };

  const handleInputChange = (ev: ChangeEvent<HTMLInputElement>) => {
    emitFiles(ev.target.files);
    ev.target.value = "";
  };

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        hidden
        onChange={handleInputChange}
        aria-label={messages.browseFiles}
      />
      <button
        id={id ?? field?.id}
        type="button"
        data-slot="file-dropzone"
        disabled={disabled}
        aria-invalid={resolvedInvalid || undefined}
        aria-describedby={field?.describedBy}
        aria-required={field?.required || undefined}
        onClick={() => inputRef.current?.click()}
        onDragOver={(ev) => {
          ev.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "tb-motion-interactive flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-composer)] border border-dashed p-6 text-center disabled:cursor-not-allowed disabled:opacity-45",
          resolvedInvalid
            ? "border-destructive bg-danger-soft/30"
            : dragging
              ? "border-primary bg-[var(--btn-tonal-bg)]"
              : "border-border-strong bg-surface-subtle/50 hover:border-primary/50 hover:bg-surface-subtle",
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-card text-primary shadow-[var(--shadow-card)]">
          <Upload className="size-4" aria-hidden="true" />
        </span>
        <span className="text-sm font-medium text-foreground">
          {promptLabel ?? messages.dropFilesPrompt}
        </span>
        <span className="text-xs text-muted-foreground">
          {accept ? `Allowed: ${accept}` : "Documents, code, or images"}
          {maxBytesLabel ? ` · up to ${maxBytesLabel}` : ""}
        </span>
      </button>

      {files.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Queued files">
          {files.map((item) => (
            <AttachmentChip
              key={item.id}
              item={item}
              disabled={disabled}
              {...(onRetryFile
                ? {
                    onRetry: (fileId: string) => {
                      if (!disabled) onRetryFile(fileId);
                    },
                  }
                : {})}
              {...(onRemoveFile
                ? {
                    onRemove: (fileId: string) => {
                      if (!disabled) onRemoveFile(fileId);
                    },
                  }
                : {})}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
