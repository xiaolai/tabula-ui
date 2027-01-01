import {
  getRegisteredPairedThemes,
  type PairedThemeId,
  type PairedThemeMeta,
} from "../lib/theme.ts";
import { useThemePacks } from "../provider/TabulaProvider.tsx";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu.tsx";

export interface PairedThemeMenuItemsProps {
  value: PairedThemeId;
  onValueChange: (theme: PairedThemeId) => void;
  themes?: readonly PairedThemeMeta[];
  label?: string;
  optionTestIdPrefix?: string;
}

export function PairedThemeMenuItems({
  value,
  onValueChange,
  themes,
  label = "Palette · This browser",
  optionTestIdPrefix,
}: PairedThemeMenuItemsProps) {
  const themePacks = useThemePacks();
  const resolvedThemes = themes ?? getRegisteredPairedThemes(themePacks);
  return (
    <>
      <DropdownMenuLabel className="tb-group-label">
        {label}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(val) => onValueChange(val as PairedThemeId)}
      >
        {resolvedThemes.map((theme) => (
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
