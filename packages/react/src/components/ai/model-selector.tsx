import { Cpu } from "lucide-react";
import { Combobox, type ComboboxOption } from "../ui/combobox.tsx";

export interface ModelOption {
  id: string;
  name: string;
  provider: string;
  contextWindow?: string;
  badge?: string;
}

export interface ModelSelectorProps {
  models: readonly ModelOption[];
  value: string;
  onValueChange: (id: string) => void;
  className?: string;
}

export function ModelSelector({ models, value, onValueChange, className }: ModelSelectorProps) {
  const active = models.find((m) => m.id === value) ?? models[0];
  const options: ComboboxOption[] = models.map((m) => ({
    value: m.id,
    label: m.name,
    group: m.provider,
    ...(m.badge ? { badge: m.badge } : {}),
    ...(m.contextWindow ? { meta: m.contextWindow } : {}),
  }));

  return (
    <Combobox
      value={value}
      onValueChange={onValueChange}
      options={options}
      placeholder="Select model"
      searchPlaceholder="Search models or providers..."
      emptyText="No matching models"
      ariaLabel={`Model selector: ${active?.name ?? "Choose model"}`}
      leadingIcon={<Cpu className="size-3.5" />}
      triggerShape="pill"
      testId="ai-model-selector"
      {...(className ? { className } : {})}
    />
  );
}
