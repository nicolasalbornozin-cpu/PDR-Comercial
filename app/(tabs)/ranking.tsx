import { SalesReminder } from '@/components/MascotMessage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { RankingRow } from '@/components/RankingRow';
import {PlatformLabelEditor} from '@/components/PlatformLabelEditor';
import {useCommercialRefresh} from '@/hooks/useCommercialRefresh';
import { RankingTabs } from '@/components/RankingTabs';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAuth } from '@/hooks/useAuth';
import { snapshotService } from '@/services/snapshotService';
import { colors, radii, shadows, spacing, typography } from '@/theme';
import { RankingEntry, RankingPeriod } from '@/types';
import { formatUF } from '@/utils/format';

function rankingCopy(role: string | undefined, period: RankingPeriod, mode: 'executives'|'teams') {
  if (mode === 'teams' && period === 'annual') return {
    title:'Ranking por coordinador',
    subtitle:role==='sales_manager'?'Coordinadores de tu jefatura':'Comparación de las coordinaciones comerciales',
    position:role==='seller'||role==='coordinator'?'POSICIÓN DE TU COORDINACIÓN':'MEJOR COORDINACIÓN',
  };
  if (mode === 'teams') return {title:'Ranking de equipos',subtitle:role==='sales_manager'?'Comparación de los equipos de tu jefatura':'Comparación de los equipos comerciales',position:role==='seller'||role==='coordinator'?'POSICIÓN DE TU EQUIPO':'MEJOR EQUIPO'};
  return {title:'Ranking por ejecutivo',subtitle:role==='coordinator'?'Ejecutivos de tu equipo':role==='sales_manager'?'Ejecutivos de tu jefatura':'Comparación de los ejecutivos comerciales',position:role==='seller'?'TU POSICIÓN':'MEJOR EJECUTIVO'};
}

export default function RankingScreen() {
  const [period, setPeriod] = useState<RankingPeriod>('annual');
  const [annualMode,setAnnualMode] = useState<'executives'|'teams'>('executives');
  const [monthlyMode,setMonthlyMode] = useState<'executives'|'teams'>('executives');
  const [monthlySlot,setMonthlySlot] = useState<'current'|'previous'>('current');
  const slot = period === 'annual' ? 'current' : monthlySlot;
  const mode = period === 'annual' ? annualMode : monthlyMode;
  const setMode = period === 'annual' ? setAnnualMode : setMonthlyMode;
  const [loaded, setLoaded] = useState<{userId:string;period:RankingPeriod;slot:typeof slot;mode:typeof mode;entries:RankingEntry[];label:string;salesTotal?:{uf:number;label:string};error?:string}|null>(null);
  const revision=useCommercialRefresh();
  const [showEmission, setShowEmission] = useState(false);
  const [retry, setRetry] = useState(0);
  const { isPreviewing, user } = useAuth();
  const selected = loaded?.userId === user?.id && loaded?.period === period && loaded.slot === slot && loaded.mode === mode ? loaded : null;
  const entries = selected?.entries ?? [];
  const periodLabel = selected?.label ?? '';
  const error = selected?.error;
  const loading = Boolean(user && !selected);
  const emissionLabel = showEmission ? 'Ocultar emitidas vs. sin emitir' : 'Ver emitidas vs. sin emitir';

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      snapshotService.getRanking(user, period, { preview: isPreviewing,rankingMode:mode,rankingSlot:slot }),
      snapshotService.getRankingHeader(user, period, { preview: isPreviewing, rankingSlot: slot, rankingMode: mode }),
    ])
      .then(([result, header]) => {
        if (!active) return;
        setLoaded({ userId: user.id, period, slot, mode, entries: result, label: header.periodLabel, salesTotal: header.salesTotal });
      })
      .catch(() => {
        if (!active) return;
        setLoaded(previous => {
          const sameView = previous?.userId === user.id && previous.period === period && previous.slot === slot && previous.mode === mode;
          return {
            userId: user.id, period, slot, mode,
            entries: sameView ? previous.entries : [],
            label: sameView ? previous.label : '',
            salesTotal: sameView ? previous.salesTotal : undefined,
            error: 'Error al comunicar con el servidor',
          };
        });
      });
    return () => { active = false; };
  }, [isPreviewing, period, mode, slot, user, revision, retry]);

  const copy = rankingCopy(user?.role,period,mode);
  const totalUf = entries.reduce((total, entry) => total + entry.value, 0);
  const currentEntry = entries.find((entry) => entry.isCurrentUser) ?? (user?.role !== 'seller' && user?.role !== 'coordinator' || mode==='executives'&&user?.role==='coordinator' ? entries[0] : undefined);
  const nextEntry = currentEntry
    ? entries.reduce<RankingEntry | undefined>((closer, entry) =>
      entry.position < currentEntry.position && (!closer || entry.position > closer.position) ? entry : closer, undefined)
    : undefined;
  const gap = currentEntry && nextEntry ? Math.max(nextEntry.value - currentEntry.value, 0) : 0;

  return (
    <ScreenContainer scroll={false} edges={['top', 'left', 'right']}>
      <FlatList data={entries} keyExtractor={entry=>entry.userId} extraData={showEmission}
        initialNumToRender={12} maxToRenderPerBatch={12} windowSize={7} contentContainerStyle={styles.page}
        ListFooterComponent={<View style={[styles.mobileFrame, styles.content]}><SalesReminder /></View>}
        ListHeaderComponent={<View style={styles.mobileFrame}>
        <View style={styles.header}>
          <AppHeader />
          <Text accessibilityRole="header" style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>

        <View style={styles.content}>
          <RankingTabs onChange={setPeriod} value={period} />
          {period === 'monthly' ? (
            <View accessibilityRole="tablist" style={styles.modeTabs}>
              {([{id:'current',label:'Vigente'},{id:'previous',label:'Anterior'}] as const).map(tab=><Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:slot===tab.id}} onPress={()=>setMonthlySlot(tab.id)} style={[styles.modeTab,slot===tab.id&&styles.modeSelected]}><Text style={[styles.modeText,slot===tab.id&&styles.modeTextSelected]}>{tab.label}</Text></Pressable>)}
            </View>
          ) : null}
          <View accessibilityRole="tablist" style={styles.modeTabs}>
            {([{id:'executives',label:'Por ejecutivo'},{id:'teams',label:period==='annual'?'Por coordinador':'Por equipo'}] as const).map(tab=>(
              <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:mode===tab.id}} onPress={()=>setMode(tab.id)} style={[styles.modeTab,mode===tab.id&&styles.modeSelected]}>
                <Text style={[styles.modeText,mode===tab.id&&styles.modeTextSelected]}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.periodSummary}>
            <View style={styles.rankingHeading}>
              <Text accessibilityRole="header" style={styles.rankingTitle}>{periodLabel || (period==='annual'?'Ranking anual':'Ranking mensual')}</Text>
              {period==='monthly'&&periodLabel&&selected?<PlatformLabelEditor id={slot==='current'?'monthly_ranking':'monthly_ranking_previous'} label={periodLabel} onSaved={label=>setLoaded(data=>data===selected?{...data,label}:data)}/>:null}
            </View>
            {entries.length > 0 || selected?.salesTotal ? <View style={styles.summaryValues}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{mode==='executives'?'Ejecutivos en ranking':period==='annual'?'Coordinadores en ranking':'Equipos en ranking'}</Text>
                <Text style={styles.summaryValue}>{entries.length}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>{selected?.salesTotal?.label ?? (period === 'monthly' ? 'UF de la lista' : 'UF totales')}</Text>
                <Text style={styles.summaryValue}>{formatUF(selected?.salesTotal?.uf ?? totalUf)}</Text>
              </View>
            </View> : null}
          </View>
          {error ? <View style={styles.error}>
            <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={styles.retry}>
              <Text style={styles.emissionText}>Reintentar</Text>
            </Pressable>
          </View> : null}

          {currentEntry ? (
            <View style={styles.positionCard}>
              <View style={styles.positionContent}>
                <Text style={styles.positionLabel}>{copy.position}</Text>
                <View style={styles.positionMain}>
                  <Text style={styles.positionNumber}>#{currentEntry.position}</Text>
                  <View style={styles.positionLine} />
                  <Text style={styles.positionUF}>{formatUF(currentEntry.value)} <Text style={styles.positionUnit}>UF</Text></Text>
                </View>
                {currentEntry.position === 1 || gap > 0 ? <View style={styles.insightRow}>
                  <Ionicons color={colors.gold} name="arrow-up-circle-outline" size={18} />
                  <Text style={styles.insight}>{currentEntry.position === 1 ? 'Liderando este ranking' : `A ${formatUF(gap)} UF del puesto #${nextEntry?.position}`}</Text>
                </View> : null}
              </View>
            </View>
          ) : null}
          {entries.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel={emissionLabel} accessibilityState={{ expanded: showEmission }} onPress={() => setShowEmission(current => !current)} style={styles.emissionToggle}>
              <Ionicons accessible={false} name="swap-horizontal" size={19} color={colors.primary} />
              <Text style={styles.emissionText}>{emissionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>}
        ListEmptyComponent={loading ? <View style={styles.empty}><ActivityIndicator color={colors.primary} /><Text style={styles.emptyText}>Cargando ranking…</Text></View> : selected && !error ? <View style={styles.empty}><Text style={styles.emptyText}>Aún no hay resultados para este período.</Text></View> : null}
        renderItem={({item:entry})=><View style={styles.rankingRow}><RankingRow entry={entry} showEmission={showEmission}/></View>}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'stretch', paddingBottom: spacing.xxxl },
  mobileFrame: { maxWidth: 620, width: '100%', alignSelf: 'center' },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  title: { color: colors.primaryDark, fontFamily: typography.serif, fontSize: 34, fontWeight: '600', marginTop: spacing.xxl },
  subtitle: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 14, marginTop: spacing.xs },
  content: { gap: spacing.md, marginTop: spacing.xl, marginBottom: spacing.lg, paddingHorizontal: spacing.xl },
  modeTabs: { flexDirection: 'row', gap: spacing.sm },
  modeTab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.surface },
  modeSelected: { backgroundColor: colors.softGreen },
  modeText: { color: colors.textMuted, fontFamily: typography.sans, fontWeight: '700', fontSize: 13, textAlign: 'center' },
  modeTextSelected: { color: colors.primaryDark },
  periodSummary: { gap: spacing.md, paddingTop: spacing.sm },
  rankingHeading: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  rankingTitle: { color: colors.text, fontFamily: typography.serif, fontSize: 24, fontWeight: '600', flex: 1 },
  summaryValues: { flexDirection: 'row', gap: spacing.lg, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  summaryItem: { flex: 1, gap: spacing.xs },
  summaryLabel: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12 },
  summaryValue: { color: colors.primaryDark, fontFamily: typography.sans, fontWeight: '700', fontVariant: ['tabular-nums'], fontSize: 20 },
  positionCard: { ...shadows.card, backgroundColor: colors.primaryDark, borderRadius: radii.lg, padding: spacing.lg },
  positionContent: { gap: spacing.xs },
  positionLabel: { color: colors.softGreen, fontFamily: typography.sans, fontSize: 12, fontWeight: '700' },
  positionMain: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  positionNumber: { color: colors.goldOnDark, fontFamily: typography.serif, fontSize: 35, fontWeight: '600' },
  positionLine: { backgroundColor: colors.secondary, height: 22, width: 1, alignSelf: 'center' },
  positionUF: { color: colors.surface, fontFamily: typography.sans, fontVariant: ['tabular-nums'], fontSize: 21, fontWeight: '700' },
  positionUnit: { color: colors.softGreen, fontSize: 13 },
  insightRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  insight: { color: colors.softGreen, flex: 1, fontFamily: typography.sans, fontSize: 13 },
  emissionToggle: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.softGreen },
  emissionText: { fontFamily: typography.sans, fontSize: 13, color: colors.primaryDark, fontWeight: '700', flexShrink: 1 },
  error: { gap: spacing.xs, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.md, padding: spacing.md },
  errorText: { color: colors.danger, fontFamily: typography.sans, fontSize: 13 },
  retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: spacing.md },
  rankingRow: { maxWidth: 620, width: '100%', alignSelf: 'center', paddingHorizontal: spacing.xl },
  empty: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  emptyText: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 14, textAlign: 'center' },
});
