import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { colors, radii, shadows, spacing, typography } from '@/theme';
import { formatUF } from '@/utils/format';

interface SalesTotalsCarouselProps {
  annualEmitted?: number;
  annualGross?: number;
  monthlyEmitted?: number;
  monthlyGross?: number;
  label: string;
  channel: boolean;
}

function SalesAmount({ label, value }: { label: string; value?: number }) {
  return (
    <View style={styles.amount}>
      <Text style={styles.amountLabel}>{label}</Text>
      <Text style={styles.amountValue} accessibilityLabel={value === undefined ? 'Sin dato' : undefined}>
        {value === undefined ? '—' : formatUF(value, true)}
      </Text>
    </View>
  );
}

export function SalesTotalsCarousel({ annualEmitted, annualGross, monthlyEmitted, monthlyGross, label, channel }: SalesTotalsCarouselProps) {
  const [width, setWidth] = useState(320);
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const reduceMotion = useReducedMotion();
  const pages = [
    { period: 'Acumulado del año', emitted: annualEmitted, gross: annualGross },
    { period: label, emitted: monthlyEmitted, gross: monthlyGross },
  ];

  function selectPage(index: number) {
    setPage(index);
    scroll.current?.scrollTo({ x: index * width, animated: !reduceMotion });
  }

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Text accessibilityRole="header" style={styles.title}>{channel ? 'Ventas Santa Clara' : 'Ventas'}</Text>
          <Text style={styles.description}>Unidad de fomento (UF)</Text>
        </View>
        <View style={styles.switcher}>
          {['Año', 'Mes'].map((title, index) => (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityLabel={index ? 'Ver ventas mensuales' : 'Ver ventas anuales'}
              accessibilityState={{ selected: page === index }}
              onPress={() => selectPage(index)}
              style={[styles.periodButton, page === index && styles.periodSelected]}
            >
              <Text style={[styles.periodText, page === index && styles.periodTextSelected]}>{title}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View
        style={styles.viewport}
        onLayout={event => {
          const nextWidth = event.nativeEvent.layout.width;
          if (nextWidth > 0 && nextWidth !== width) {
            setWidth(nextWidth);
            scroll.current?.scrollTo({ x: page * nextWidth, animated: false });
          }
        }}
      >
        <ScrollView
          ref={scroll}
          style={styles.scroller}
          horizontal
          pagingEnabled
          directionalLockEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={event => setPage(Math.max(0, Math.min(1, Math.round(event.nativeEvent.contentOffset.x / width))))}
        >
          {pages.map((item, index) => (
            <View
              key={index}
              accessibilityElementsHidden={page !== index}
              aria-hidden={page !== index}
              importantForAccessibility={page === index ? 'auto' : 'no-hide-descendants'}
              style={[styles.slide, { width }]}
            >
              <Text style={styles.period}>{item.period}</Text>
              <View style={styles.amounts}>
                <SalesAmount label="UF brutas" value={item.gross} />
                <View style={styles.divider} />
                <SalesAmount label="UF emitidas" value={item.emitted} />
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      <View style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel="Anterior: ventas anuales" accessibilityState={{ disabled: page === 0 }} disabled={page === 0} onPress={() => selectPage(0)} style={[styles.arrow, page === 0 && styles.disabled]}>
          <Ionicons name="chevron-back" size={18} color={colors.surface} />
        </Pressable>
        <Text style={styles.description}>Desliza para cambiar de período</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Siguiente: ventas mensuales" accessibilityState={{ disabled: page === 1 }} disabled={page === 1} onPress={() => selectPage(1)} style={[styles.arrow, page === 1 && styles.disabled]}>
          <Ionicons name="chevron-forward" size={18} color={colors.surface} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...shadows.card, minWidth: 0, backgroundColor: colors.primaryDark, borderRadius: radii.xl, padding: spacing.xl, gap: spacing.md },
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.md },
  headingText: { flexGrow: 1, flexShrink: 1, gap: spacing.xs },
  title: { fontFamily: typography.serif, fontSize: 24, color: colors.surface, fontWeight: '600' },
  description: { fontFamily: typography.sans, fontSize: 12, color: colors.softGreen, flexShrink: 1 },
  switcher: { flexDirection: 'row', padding: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.primary },
  periodButton: { minWidth: 50, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, paddingHorizontal: spacing.sm },
  periodSelected: { backgroundColor: colors.goldOnDark },
  periodText: { fontFamily: typography.sans, color: colors.surface, fontSize: 13, fontWeight: '700' },
  periodTextSelected: { color: colors.primaryDark },
  viewport: { minWidth: 0, width: '100%', overflow: 'hidden' },
  scroller: { flexGrow: 0, width: '100%' },
  slide: { gap: spacing.md, paddingTop: spacing.xs },
  period: { color: colors.goldOnDark, fontFamily: typography.sans, fontSize: 14, fontWeight: '700' },
  amounts: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md },
  amount: { flex: 1, minWidth: 0, gap: spacing.xs },
  amountLabel: { color: colors.softGreen, fontFamily: typography.sans, fontSize: 13 },
  amountValue: { fontFamily: typography.sans, fontVariant: ['tabular-nums'], fontSize: 24, fontWeight: '700', color: colors.surface },
  divider: { width: 1, backgroundColor: colors.secondary },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  arrow: { minWidth: 44, minHeight: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  disabled: { opacity: 0.34 },
});
