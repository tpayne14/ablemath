import { FIELD } from "../../../ui/base/styles";

export function DateField({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  return (
    <label className="flex w-full max-w-md flex-col gap-1">
      <span className="text-(length:--mc-text-sm) leading-tight font-medium text-fg">{label}</span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full min-h-(--mc-size-target) px-2 ${FIELD}`}
      />
    </label>
  );
}
