// DateField / TimeField: web override. react-native-web runs in the browser, so a
// raw DOM <input type="date"|"time"> is allowed here and gives a much better picker
// UX than a text box. Styled to roughly match TextField (same height/radius/theme).

import { useTheme } from '@/hooks/use-theme';
import { Spacing } from '@/constants/theme';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function fieldStyle(colors: ReturnType<typeof useTheme>): React.CSSProperties {
  return {
    height: 50,
    borderRadius: 12,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.three,
    fontSize: 16,
    backgroundColor: colors.backgroundElement,
    color: colors.text,
    border: 'none',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  };
}

function labelStyle(colors: ReturnType<typeof useTheme>): React.CSSProperties {
  return {
    fontSize: 13,
    fontWeight: 500,
    color: colors.textSecondary,
    marginBottom: Spacing.two,
    display: 'block',
  };
}

export function DateField({ label, value, onChange }: FieldProps) {
  const colors = useTheme();
  return (
    <div style={{ marginBottom: Spacing.two }}>
      <label style={labelStyle(colors)}>{label}</label>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle(colors)}
      />
    </div>
  );
}

export function TimeField({ label, value, onChange }: FieldProps) {
  const colors = useTheme();
  return (
    <div style={{ marginBottom: Spacing.two }}>
      <label style={labelStyle(colors)}>{label}</label>
      <input
        type="time"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle(colors)}
      />
    </div>
  );
}
