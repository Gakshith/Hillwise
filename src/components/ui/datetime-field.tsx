// DateField / TimeField: native (default) platform implementation. Dependency-free
// labelled text entry — the user types the date/time as text. The web override
// (datetime-field.web.tsx) renders real <input type="date"/"time"> elements instead.

import { TextField } from '@/components/ui/text-field';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

export function DateField({ label, value, onChange }: FieldProps) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChange}
      placeholder="YYYY-MM-DD"
      autoCapitalize="none"
    />
  );
}

export function TimeField({ label, value, onChange }: FieldProps) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChange}
      placeholder="HH:MM"
      autoCapitalize="none"
    />
  );
}
