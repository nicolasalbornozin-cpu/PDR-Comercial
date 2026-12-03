import { StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing, typography } from '@/theme';
import type { DashboardData } from '@/types';
import { formatUF } from '@/utils/format';

type SalesByPeriod = Pick<DashboardData,
  'monthlyTotalUfByUser' | 'monthlyEmittedUfByUser' | 'annualTotalUfByUser' | 'annualEmittedUfByUser'>;

function amount(value?: number) {
  return value === undefined ? 'Sin dato' : `${formatUF(value)} UF`;
}

export function SellerSalesSummary({ data, sellerId }: { data: SalesByPeriod; sellerId: string }) {
  const periods = [
    { label: 'Ventas del mes comercial', total: data.monthlyTotalUfByUser[sellerId], issued: data.monthlyEmittedUfByUser[sellerId] },
    { label: 'Ventas del año', total: data.annualTotalUfByUser[sellerId], issued: data.annualEmittedUfByUser[sellerId] },
  ];
  return (
    <View style={styles.summary}>
      {periods.map(({ label, total, issued }) => (
        <View key={label} style={styles.period}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.total}>Total {amount(total)}</Text>
          <Text style={styles.issued}>Emitidas {amount(issued)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  period: { backgroundColor: colors.softGreen, borderRadius: radii.md, flexBasis: 128, flexGrow: 1, gap: 3, padding: spacing.sm },
  label: { color: colors.primary, fontFamily: typography.sans, fontSize: 11, fontWeight: '700' },
  total: { color: colors.primaryDark, fontFamily: typography.sans, fontSize: 13, fontWeight: '800' },
  issued: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12 },
});
