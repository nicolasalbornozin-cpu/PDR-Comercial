import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UserAvatar } from '@/components/UserAvatar';
import { colors, radii, spacing, typography } from '@/theme';
import { RankingEntry } from '@/types';
import { formatUF } from '@/utils/format';
import { displayPersonName } from '@/utils/personName';

export const RankingRow = memo(function RankingRow({ entry, showEmission = false }: { entry: RankingEntry; showEmission?: boolean }) {
  const name = entry.entityType === 'unit' ? entry.name : entry.entityType === 'team' ? entry.teamName?.trim() || 'Equipo sin nombre asignado' : displayPersonName(entry);
  const currentLabel = entry.entityType === 'unit' ? 'Tu unidad' : entry.entityType === 'team' ? 'Tu equipo' : entry.entityType === 'coordinator' ? 'Tu coordinación' : 'Tú';
  const emissions = [
    { label: 'Emitidas', value: entry.emittedValue },
    { label: 'Sin emitir', value: entry.notEmittedValue },
  ];

  return (
    <View style={[styles.row, entry.isCurrentUser && styles.current]}>
      <View style={styles.main}>
        <View style={[styles.positionBox, entry.position <= 3 && styles.leading]}>
          <Text accessibilityLabel={`Puesto ${entry.position}`} style={[styles.position, entry.position <= 3 && styles.leadingText]}>{entry.position}</Text>
        </View>
        <UserAvatar highlighted={entry.isCurrentUser} name={name} size={32} />
        <View style={styles.content}>
          <Text style={styles.name}>{name}</Text>
          {entry.subtitle ? <Text style={styles.subtitle}>{entry.subtitle}</Text> : null}
          {entry.isCurrentUser ? <Text style={styles.currentLabel}>{currentLabel}</Text> : null}
        </View>
        <View style={styles.total}>
          <Text style={styles.value}>{formatUF(entry.value)}</Text>
          <Text style={styles.subtitle}>UF</Text>
        </View>
      </View>
      {showEmission ? <View style={styles.comparison}>
        {emissions.map(item => (
          <View key={item.label} style={styles.emissionItem}>
            <Text style={styles.subtitle}>{item.label}</Text>
            <Text style={styles.value}>{item.value === undefined ? 'Sin dato' : `${formatUF(item.value)} UF`}</Text>
          </View>
        ))}
      </View> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { minHeight: 70, justifyContent: 'center', backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.md },
  current: { backgroundColor: colors.softGreen, borderBottomColor: colors.softGreen, borderRadius: radii.md },
  main: { alignItems: 'center', flexDirection: 'row', columnGap: spacing.sm, rowGap: spacing.xs, flexWrap: 'wrap' },
  positionBox: { alignItems: 'center', minWidth: 28, paddingHorizontal: spacing.xs, paddingVertical: spacing.xs },
  leading: { backgroundColor: colors.goldSoft, borderRadius: radii.sm },
  position: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  leadingText: { color: colors.goldText },
  content: { flex: 1, minWidth: '25%' },
  name: { color: colors.text, fontFamily: typography.sans, fontSize: 14, fontWeight: '700' },
  subtitle: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12 },
  currentLabel: { color: colors.primary, fontFamily: typography.sans, fontSize: 12, fontWeight: '700' },
  total: { alignItems: 'flex-end', marginLeft: 'auto' },
  value: { color: colors.primaryDark, fontFamily: typography.sans, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  comparison: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  emissionItem: { flexGrow: 1, flexBasis: 100, gap: spacing.xs },
});
