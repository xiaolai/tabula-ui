import { cn } from "../../lib/utils.ts";
import { AttachmentChip, type AttachmentChipItem } from "../ui/file-dropzone.tsx";

export type AttachmentItem = AttachmentChipItem;

export interface AttachmentsProps {
  items: readonly AttachmentItem[];
  onRemove?: (id: string) => void;
  onRetry?: (id: string) => void;
  chipTestId?: string;
  className?: string;
}

export function Attachments({
  items,
  onRemove,
  onRetry,
  chipTestId = "attachment-chip",
  className,
}: AttachmentsProps) {
  if (items.length === 0) return null;

  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      role="list"
      aria-label="Attached files"
      data-testid="ai-attachments"
    >
      {items.map((item) => (
        <span key={item.id} role="listitem" className="inline-flex max-w-full">
          <AttachmentChip
            item={item}
            testId={chipTestId}
            {...(onRetry ? { onRetry } : {})}
            {...(onRemove ? { onRemove } : {})}
          />
        </span>
      ))}
    </div>
  );
}
