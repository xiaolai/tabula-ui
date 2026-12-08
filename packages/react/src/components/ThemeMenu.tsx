import { PAIRED_THEMES, type PairedThemeId } from "../lib/theme.ts";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu.tsx";

export interface PairedThemeMenuItemsProps {
  value: PairedThemeId;
  onValueChange: (theme: PairedThemeId) => void;
  label?: string;
  optionTestIdPrefix?: string;
}

export function PairedThemeMenuItems({
  value,
  onValueChange,
  label = "Palette · This browser",
  optionTestIdPrefix,
}: PairedThemeMenuItemsProps) {
  return (
    <>
      <DropdownMenuLabel className="tb-group-label">
        {label}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(val) => onValueChange(val as PairedThemeId)}
      >
        {PAIRED_THEMES.map((theme) => (
          <DropdownMenuRadioItem
            key={theme.id}
            value={theme.id}
            {...(optionTestIdPrefix ? { "data-testid": `${optionTestIdPrefix}${theme.id}` } : {})}
            className="gap-2"
          >
            <span
              data-swatch="true"
              className="inline-block size-2.5 shrink-0 rounded-full border border-border-strong"
              style={{ backgroundColor: theme.swatchVar }}
              aria-hidden="true"
            />
            <span className="truncate">{theme.label}</span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
