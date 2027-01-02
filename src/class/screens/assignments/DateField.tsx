import { Field } from "../../../ui/base";

/** A day, or none, with a line under its name where something has to be known about it. */
export function DateField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange(value: string): void;
}) {
  return (
    <Field
      label={label}
      hint={hint}
      type="date"
      value={value}
      containerClassName="w-full max-w-md"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
