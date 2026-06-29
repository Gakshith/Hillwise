import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/use-theme';
import { pageWindow } from '@/lib/page-window';

export function Pagination({
  current,
  total,
  pageSize,
  pageCount,
  onChange,
}: {
  current: number;
  total: number;
  pageSize: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  const colors = useTheme();
  const from = total === 0 ? 0 : current * pageSize + 1;
  const to = Math.min(total, (current + 1) * pageSize);
  return (
    <View>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {from}-{to} of {total}+
      </Text>
      <View style={styles.row}>
        <Pressable disabled={current === 0} onPress={() => onChange(current - 1)} style={styles.arrow}>
          <Ionicons name="arrow-back" size={18} color={current === 0 ? colors.textSecondary : colors.text} />
        </Pressable>
        {pageWindow(current, pageCount).map((tok, i) =>
          tok === 'ellipsis' ? (
            <Text key={`e${i}`} style={[styles.pill, { color: colors.textSecondary }]}>
              …
            </Text>
          ) : (
            <Pressable
              key={tok}
              onPress={() => onChange(tok - 1)}
              style={[styles.pill, tok - 1 === current && { backgroundColor: colors.accent }]}>
              <Text style={{ color: tok - 1 === current ? '#fff' : colors.text }}>{tok}</Text>
            </Pressable>
          ),
        )}
        <Pressable
          disabled={current >= pageCount - 1}
          onPress={() => onChange(current + 1)}
          style={styles.arrow}>
          <Ionicons
            name="arrow-forward"
            size={18}
            color={current >= pageCount - 1 ? colors.textSecondary : colors.text}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  pill: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
