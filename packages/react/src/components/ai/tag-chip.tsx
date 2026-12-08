import { Hash } from "lucide-react";
import { FilterChip } from "../ui/chip.tsx";

export interface TagChipProps {
  tag: string;
  count?: number;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

export function TagChip({ tag, count, selected = false, onClick, className }: TagChipProps) {
  const clean = tag.startsWith("#") ? tag.slice(1) : tag;
  return (
    <FilterChip
      size="sm"
      selected={selected}
      showCheck={false}
      leadingIcon={<Hash className="size-3 opacity-75" aria-hidden="true" />}
      {...(count !== undefined ? { count } : {})}
      onClick={onClick}
      className={className}
    >
      {clean}
    </FilterChip>
  );
}
