import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Span } from '@/lib/parse';
import { colors, radius } from '@/theme';

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'outline';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const variant = props.variant ?? 'primary';
  const disabled = props.disabled || props.loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: disabled ? colors.disabled : colors.accent },
        variant === 'outline' && styles.outline,
        variant === 'ghost' && styles.ghost,
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        props.style,
      ]}
    >
      {props.loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#FFFFFF' : colors.accent} />
      ) : (
        <Text style={[styles.buttonText, variant !== 'primary' && { color: variant === 'outline' ? colors.ink : colors.accent }]}>
          {props.label}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip(props: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        props.onPress();
      }}
      style={[styles.chip, props.selected ? styles.chipOn : styles.chipOff]}
    >
      <Text style={[styles.chipText, { color: props.selected ? '#FFFFFF' : colors.ink }]}>{props.label}</Text>
    </Pressable>
  );
}

export function Label(props: { children: string }) {
  return <Text style={styles.label}>{props.children}</Text>;
}

export function Card(props: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, props.style]}>{props.children}</View>;
}

/** The original message with dates, times and places highlighted, so the user sees why we read it that way. */
export function HighlightedText(props: { text: string; spans: Span[] }) {
  const parts: React.ReactNode[] = [];
  let i = 0;
  props.spans.forEach((s, n) => {
    if (s.start < i) return;
    if (s.start > i) parts.push(props.text.slice(i, s.start));
    const style = s.kind === 'place' ? styles.hlPlace : styles.hlValue;
    parts.push(
      <Text key={n} style={style}>
        {props.text.slice(s.start, s.end)}
      </Text>,
    );
    i = s.end;
  });
  parts.push(props.text.slice(i));
  return <Text style={styles.source}>{parts}</Text>;
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  outline: { backgroundColor: colors.card, borderWidth: 1, borderColor: '#D5D8DE' },
  ghost: { backgroundColor: 'transparent', minHeight: 44 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.chip, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent },
  chipOff: { backgroundColor: colors.card, borderWidth: 1, borderColor: '#D5D8DE' },
  chipText: { fontSize: 14, fontWeight: '500' },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.7, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16 },
  source: { fontSize: 17, lineHeight: 28, color: colors.ink },
  hlValue: { backgroundColor: colors.accentSoft, color: colors.accentDark },
  hlPlace: { backgroundColor: colors.warnSoft, color: colors.warnInk },
});
