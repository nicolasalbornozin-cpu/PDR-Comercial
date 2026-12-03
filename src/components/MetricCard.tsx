import { Ionicons } from '@expo/vector-icons';
import { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii, shadows, spacing, typography } from '@/theme';

interface MetricCardProps {
  label: string;
  value: string;
  detail?: string;
  wrapValue?: boolean;
  icon: ComponentProps<typeof Ionicons>['name'];
  tone?: 'green' | 'gold' | 'red';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function MetricCard({ label, value, detail, icon, tone = 'green', onPress, wrapValue = false, style }: MetricCardProps) {
  const accent = tone === 'red' ? colors.danger : tone === 'gold' ? colors.gold : colors.secondary;
  const valueColor = tone === 'gold' ? colors.goldText : tone === 'green' ? colors.primary : colors.danger;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${label}: ${value}. ${detail ?? ''}`} disabled={!onPress} onPress={onPress} style={[styles.card, style]}>
      <View style={[styles.icon, { backgroundColor: `${accent}16` }]}>
        <Ionicons color={accent} name={icon} size={18} />
      </View>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, wrapValue && styles.wrappedValue, { color: valueColor }]}>{value}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { ...shadows.card, backgroundColor: colors.surface, borderRadius: radii.lg, flex: 1, minWidth: 0, padding: spacing.md, gap: spacing.xs },
  icon: { alignItems: 'center', borderRadius: radii.sm, height: 34, justifyContent: 'center', marginBottom: spacing.xs, width: 34 },
  label: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 11, fontWeight: '700' },
  value: { fontFamily: typography.sans, fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  wrappedValue: { fontSize: 16 },
  detail: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12 },
});
