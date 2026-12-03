import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ImageBackground, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { GoalCard } from '@/components/GoalCard';
import { RecentAchievements } from '@/components/RecentAchievements';
import { MetricCard } from '@/components/MetricCard';
import {SalesTotalsCarousel} from '@/components/SalesTotalsCarousel';
import {useCommercialRefresh} from '@/hooks/useCommercialRefresh';
import { ProgressBar } from '@/components/ProgressBar';
import { ScreenContainer } from '@/components/ScreenContainer';
import { images } from '@/data/assets';
import { useAuth } from '@/hooks/useAuth';
import { snapshotService } from '@/services/snapshotService';
import { colors, radii, shadows, spacing, typography } from '@/theme';
import { DashboardData, MetricSnapshot, roleLabels, VisibleProfile } from '@/types';
import { hasGoalLevel, hasQualifiedSenior, latestGoal, isBirthdayToday, productivityTone } from '@/utils/commercialRules';
import { goalStatusLabel } from '@/utils/goalProgress';
import { formatUF } from '@/utils/format';
import { displayPersonName } from '@/utils/personName';
import { hasPilotRestrictions } from '@/utils/pilotNavigation';
import { daysWithoutSaleLabel, hasZeroCommercialSales, scopeDebt, teamDaysWithoutSale } from '@/utils/teamOverview';

function sumMetric(workers: VisibleProfile[], latest: DashboardData['latestByUser'], key: keyof MetricSnapshot): number {
  return workers.reduce((total, worker) => total + Number(latest[worker.id]?.[key] ?? 0), 0);
}

function averageMetric(workers: VisibleProfile[], latest: DashboardData['latestByUser'], key: keyof MetricSnapshot): number {
  const values = workers.map((worker) => latest[worker.id]?.[key]).filter((value): value is number => typeof value === 'number');
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

const saucePercentage = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function SauceRisk({ risk }: { risk?: number }) {
  const high = risk !== undefined && risk > 30;
  return (
    <View style={styles.secondaryMetric}>
      <View style={[styles.secondaryIcon, high && styles.dangerBackground]}>
        <Ionicons name="shield-checkmark-outline" color={high ? colors.danger : colors.goldText} size={20}/>
      </View>
      <View style={styles.flex}>
        <Text style={styles.secondaryLabel}>Riesgo Sauce</Text>
        <Text style={[styles.secondaryValue, high && styles.dangerText]}>{risk === undefined ? 'Sin dato' : `${saucePercentage.format(risk)}%`}</Text>
      </View>
    </View>
  );
}

function ScopeCard({ title, subtitle, sellers, data, monthlyTarget, onPress,scopeId }: { title: string; subtitle: string; sellers: VisibleProfile[]; data: DashboardData; monthlyTarget: number; onPress: () => void;scopeId?:string }) {
  const totals=scopeId?data.salesTotalsByScope?.[scopeId]:undefined;
  const annual = totals?.annualGross??sellers.reduce((total, seller) => total + Number(data.annualTotalUfByUser[seller.id] ?? 0), 0);
  const monthly = totals?.monthlyGross??sellers.reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0);
  const debt = scopeDebt(sellers, data, scopeId);
  const mora = debt ?? 0;
  const hasMora = debt !== undefined;
  const hasProductivity = sellers.some(w=>data.latestByUser[w.id]?.productivity !== undefined);
  const productivity = averageMetric(sellers, data.latestByUser, 'productivity');
  const teamDays = teamDaysWithoutSale(sellers,data);
  const sauce = scopeId ? data.latestByUser[scopeId]?.sauceRisk : undefined;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Ver equipo de ${title}`} onPress={onPress} style={styles.scopeCard}>
      <View style={styles.scopeHeading}>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.workerName}>{title}</Text>
          <Text style={styles.workerMeta}>{subtitle}</Text>
        </View>
        <Text style={styles.workerUf}>{formatUF(annual)} UF</Text>
      </View>
      <View style={styles.scopeStats}>
        <Text style={styles.scopeStat}>Mes <Text style={styles.scopeStrong}>{formatUF(monthly)} UF</Text></Text>
        <Text style={[styles.scopeStat, { color: hasMora ? mora > 0 ? colors.danger : colors.success : colors.textMuted }]}>Mora total <Text style={styles.scopeStrong}>{hasMora ? `${mora} contratos` : '—'}</Text></Text>
        <Text style={[styles.scopeStat, hasProductivity && productivity < 1 && styles.dangerText]}>Prod. <Text style={styles.scopeStrong}>{hasProductivity ? productivity.toFixed(2) : '—'}</Text></Text>
        <Text style={styles.scopeStat}>Equipo sin vender <Text style={styles.scopeStrong}>{teamDays === null ? 'Sin fecha' : `${teamDays} días`}</Text></Text>
        {sauce !== undefined ? <Text style={[styles.scopeStat, sauce > 30 && styles.dangerText]}>Riesgo Sauce <Text style={styles.scopeStrong}>{saucePercentage.format(sauce)}%</Text></Text> : null}
      </View>
      <ProgressBar color={colors.secondary} height={7} progress={monthlyTarget ? monthly / monthlyTarget : 0} />
      <Text style={styles.progressCaption}>{monthlyTarget ? `${Math.round((monthly / monthlyTarget) * 100)}% del mejor resultado visible` : 'Sin ventas emitidas este mes'}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { isPreviewing, user } = useAuth();
  if (user?.role === 'audiovisual') return <Redirect href="/(tabs)/news" />;
  if (user && hasPilotRestrictions(user, isPreviewing)) return <Redirect href="/(tabs)/ranking" />;
  return <HomeDashboard />;
}

function HomeDashboard() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const metricLayout = (width < 560 || fontScale > 1.25) ? styles.metricCompact : undefined;
  const { isPreviewing, user } = useAuth();
  const revision=useCommercialRefresh();
  const [loaded, setLoaded] = useState<{userId:string;data:DashboardData}|null>(null);
  const data = loaded?.userId === user?.id ? loaded?.data ?? null : null;
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    snapshotService.getDashboard(user, { preview: isPreviewing })
      .then((result) => { if (active) { setLoaded({userId:user.id,data:result}); setError(''); } })
      .catch(() => { if (active) setError('Error al comunicar con el servidor'); });
    return () => { active = false; };
  }, [isPreviewing, user,revision]);

  const sellers = useMemo(
    () => data?.profiles.filter((profile) => profile.role === 'seller' && profile.active && profile.employmentStatus === 'active') ?? [],
    [data],
  );
  const coordinators = useMemo(
    () => data?.profiles.filter((profile) => profile.role === 'coordinator' && profile.active && profile.employmentStatus === 'active') ?? [],
    [data],
  );
  const salesManagers = useMemo(
    () => data?.profiles.filter((profile) => profile.role === 'sales_manager' && profile.active && profile.employmentStatus === 'active') ?? [],
    [data],
  );
  const sellerRows = useMemo(
    () => [...sellers].sort((left, right) => Number(data?.annualEmittedUfByUser[right.id] ?? 0) - Number(data?.annualEmittedUfByUser[left.id] ?? 0)),
    [data, sellers],
  );
  const ownMetric = user && data ? data.latestByUser[user.id] : undefined;
  const isSeller = user?.role === 'seller';
  const isManager = user?.role === 'sales_manager';
  const isCommercialManager = user?.role === 'commercial_manager' || user?.role === 'sales_director';
  const firstName = user ? displayPersonName(user) : '';
  const totalAnnualUf = isSeller
    ? Number(data?.annualEmittedUfByUser[user?.id ?? ''] ?? 0)
    : sellerRows.reduce((total, seller) => total + Number(data?.annualEmittedUfByUser[seller.id] ?? 0), 0);
  const totalMonthlyUf = isSeller
    ? Number(data?.monthlyEmittedUfByUser[user?.id ?? ''] ?? 0)
    : sellerRows.reduce((total, seller) => total + Number(data?.monthlyEmittedUfByUser[seller.id] ?? 0), 0);
  const totalAnnualGrossUf = isSeller ? Number(data?.annualTotalUfByUser[user?.id ?? ''] ?? 0)
    : sellerRows.reduce((total,seller)=>total+Number(data?.annualTotalUfByUser[seller.id]??0),0);
  const totalMonthlyGrossUf = isSeller ? Number(data?.monthlyTotalUfByUser[user?.id ?? ''] ?? 0)
    : sellerRows.reduce((total,seller)=>total+Number(data?.monthlyTotalUfByUser[seller.id]??0),0);
  const teamDays = data ? teamDaysWithoutSale(sellerRows,data) : null;
  const debt = data ? scopeDebt(sellerRows, data, user?.role === 'coordinator' || isManager || isSeller ? user?.id : undefined) : undefined;
  const moraContracts = debt ?? 0;
  const productivity = ownMetric?.productivity ?? averageMetric(sellerRows, data?.latestByUser ?? {}, 'productivity');
  const cancellations = isSeller ? Number(ownMetric?.annualCancellationUf ?? 0) : sumMetric(sellerRows, data?.latestByUser ?? {}, 'annualCancellationUf');
  const hasMora = debt !== undefined;
  const hasProductivity = ownMetric?.productivity !== undefined || (!isSeller && sellerRows.some(w=>data?.latestByUser[w.id]?.productivity !== undefined));
  const noSaleCount = sellerRows.filter(seller => hasZeroCommercialSales(data?.latestByUser[seller.id])).length;
  const sauceRisk = ownMetric?.sauceRisk;
  const zeroDetail = user?.role==='coordinator' ? 'Ver ejecutivos' : isManager ? 'Ver coordinadores' : 'Ver jefes de venta';
  const categoryCount = data ? sellerRows.filter(seller => hasGoalLevel(latestGoal(data, seller.id, 'category')?.category)).length : 0;
  const seniorCount = data ? sellerRows.filter(seller => hasQualifiedSenior(latestGoal(data,seller.id,'senior'))).length : 0;
  const birthdayProfiles = data?.profiles.filter((profile) => isBirthdayToday(profile.birthDate)) ?? [];
  const bestMonthlyUf = Math.max(...sellerRows.map((seller) => Number(data?.monthlyEmittedUfByUser[seller.id] ?? 0)), 0);
  const rankingPosition = ownMetric?.rankingPosition;
  const seniorUf = Number(ownMetric?.eligibleTotalUf ?? ownMetric?.quarterTotalUf ?? 0);
  const seniorTarget = ownMetric?.seniorTargetUf;

  return (
    <ScreenContainer contentContainerStyle={styles.page} edges={['top', 'left', 'right']}>
      <View style={styles.mobileFrame}>
        <ImageBackground source={images.park} style={styles.hero}>
          <LinearGradient colors={['rgba(248,247,243,0.34)', colors.background]} locations={[0.25, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.heroContent}>
            <AppHeader />
            <View style={styles.greeting}>
              <Text style={styles.hello}>Hola, {firstName}</Text>
              <Text style={styles.team}>{user ? roleLabels[user.role] : 'Panel comercial'}</Text>
            </View>
          </View>
        </ImageBackground>

        <View style={styles.content}>
          <View style={styles.panelAccent} />
          <View style={styles.titleRow}>
            <View style={styles.titleIdentity}>
              <View style={styles.titleIcon}><Ionicons color={colors.secondary} name="leaf-outline" size={24} /></View>
              <View style={styles.flex}>
              <Text style={styles.screenTitle}>{isSeller ? 'Mi avance' : user?.role === 'coordinator' ? 'Mi equipo' : isManager ? 'Mis coordinadores' : isCommercialManager ? 'Canal Santa Clara' : 'Vista general'}</Text>
              <Text style={styles.period}>{data?.periodLabel ?? 'Cargando última actualización…'}</Text>
              </View>
            </View>
            {user?.role === 'admin' ? (
              <Pressable onPress={() => router.push('/(tabs)/admin')} style={styles.adminShortcut}>
                <Ionicons color={colors.primary} name="settings-outline" size={20} />
              </Pressable>
            ) : null}
          </View>

          {birthdayProfiles.length ? (
            <View style={styles.birthdayCard}>
              <Ionicons color={colors.goldText} name="gift-outline" size={23} />
              <Text style={styles.birthdayText}>{birthdayProfiles.some((profile) => profile.id === user?.id) ? `¡Feliz cumpleaños, ${firstName}!` : `¡Feliz cumpleaños, ${birthdayProfiles.map((profile) => displayPersonName(profile)).join(', ')}!`}</Text>
            </View>
          ) : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {!data && !error ? <ActivityIndicator color={colors.gold} style={styles.loader} /> : null}

          <SalesTotalsCarousel
            annualEmitted={data ? data.scopeSalesTotals?.annualEmitted ?? totalAnnualUf : undefined}
            annualGross={data ? data.scopeSalesTotals?.annualGross ?? totalAnnualGrossUf : undefined}
            monthlyEmitted={data ? data.scopeSalesTotals?.monthlyEmitted ?? totalMonthlyUf : undefined}
            monthlyGross={data ? data.scopeSalesTotals?.monthlyGross ?? totalMonthlyGrossUf : undefined}
            label={data?.periodLabel ?? 'Mes comercial'}
            channel={isCommercialManager || user?.role === 'admin'}
          />
          {!isSeller?<Text style={styles.period}>Los totales de ventas incluyen CURSO; estas personas no tienen acceso.</Text>:null}

          <View style={styles.metricsRow}>
            <MetricCard style={metricLayout} onPress={!isSeller ? () => router.push({pathname:'/team',params:{kind:'debt'}}) : undefined} detail={hasMora ? isSeller ? 'contratos en mora' : isCommercialManager ? 'total · ver jefes de venta' : isManager ? 'total · ver coordinadores' : 'total · ver vendedores' : 'sin mora cargada'} icon="alert-circle-outline" label="MORA" tone={hasMora && moraContracts > 0 ? 'red' : 'green'} value={hasMora ? `${moraContracts}` : '—'} />
            <MetricCard style={metricLayout} onPress={!isSeller ? () => router.push({pathname:'/team',params:{kind:'productivity'}}) : undefined} detail={hasProductivity ? (isSeller ? undefined : 'ver productividad del equipo') : 'sin datos cargados'} icon="briefcase-outline" label="PRODUCTIVIDAD" tone={hasProductivity?productivityTone(productivity):'gold'} value={hasProductivity?productivity.toFixed(2):'—'} />
            {!isManager && (
              <MetricCard style={metricLayout} detail={isSeller ? 'posición anual' : 'personas visibles'} icon="trophy-outline" label={isSeller ? 'RANKING' : 'EQUIPO'} tone="gold" value={isSeller ? rankingPosition !== undefined ? `#${rankingPosition}` : '—' : `${sellerRows.length}`} />
            )}
            <MetricCard style={metricLayout} onPress={data&&!isSeller?()=>router.push({pathname:'/team',params:{kind:'days'}}):undefined} detail={isSeller?'Desde tu última venta válida':'Ver días por ejecutivo'} icon="calendar-outline" label="DÍAS SIN VENDER" wrapValue={isSeller} value={isSeller?daysWithoutSaleLabel(ownMetric):teamDays===null?'Sin fecha':`${teamDays} días`} />
          </View>

          <View style={styles.secondaryMetrics}>
            <View style={styles.secondaryMetric}>
              <View style={[styles.secondaryIcon, { backgroundColor: cancellations ? '#FBECE9' : colors.softGreen }]}><Ionicons color={cancellations ? colors.danger : colors.success} name="close-circle-outline" size={19} /></View>
              <View><Text style={styles.secondaryLabel}>Anulaciones del año</Text><Text style={[styles.secondaryValue, cancellations ? styles.dangerText : styles.successText]}>{data?`${formatUF(cancellations)} UF`:'Cargando…'}</Text></View>
            </View>
            <View style={styles.secondaryDivider} />
            {isSeller ? (
              <SauceRisk risk={sauceRisk} />
            ) : (
              <Pressable accessibilityRole="button" disabled={!data} onPress={() => router.push({pathname:'/team',params:{kind:'zero'}})} style={styles.secondaryMetric}>
                <View style={styles.secondaryIcon}><Ionicons color={colors.primary} name="calendar-outline" size={19} /></View>
                <View style={styles.flex}><Text style={styles.secondaryLabel}>Cero ventas</Text><Text style={styles.secondaryValue}>{data?`${noSaleCount} ejecutivos`:'Cargando…'}</Text><Text style={styles.secondaryLabel}>{zeroDetail}</Text></View>
                <Ionicons color={colors.goldText} name="chevron-forward" size={16} />
              </Pressable>
            )}
          </View>

          {user?.role === 'coordinator' ? <View style={styles.secondaryMetrics}><SauceRisk risk={sauceRisk} /></View> : null}

          {user?.role === 'coordinator' ? <View style={styles.metricsRow}>
            <MetricCard label="CATEGORIZADOS" icon="star-outline" value={`${categoryCount}`} detail="Ver estado de cada ejecutivo" onPress={() => router.push({pathname:'/team',params:{kind:'category'}})} />
            <MetricCard label="SENIORS" icon="diamond-outline" value={`${seniorCount}`} detail="Ver estado de cada ejecutivo" onPress={() => router.push({pathname:'/team',params:{kind:'senior'}})} />
          </View> : null}

          {isSeller ? (
            <View style={styles.goalsSection}>
              <View style={styles.sectionHeading}>
                <View style={styles.sectionTitleRow}><View style={styles.sectionIcon}><Ionicons color={colors.secondary} name="locate-outline" size={20} /></View><Text style={styles.sectionTitle}>Mis metas</Text></View>
                <Pressable onPress={() => router.push('/goals')}><Text style={styles.detailLink}>Ver detalle  ›</Text></Pressable>
              </View>
              <Pressable onPress={() => router.push({ pathname: '/goals', params: { focus: 'senior' } })} style={({ pressed }) => pressed && styles.pressed}>
                <GoalCard icon="diamond-outline" status={goalStatusLabel(ownMetric, 'senior')} badge={`${ownMetric?.seniorSmadCount ?? '—'} SMAD`} insight={ownMetric?.seniorRemaining ?? 'Toca para ver UF brutas y emitidas'} progress={seniorTarget ? seniorUf / seniorTarget : 0} title={ownMetric?.seniorLabel ?? 'Senior'} value={ownMetric?.eligibleTotalUf !== undefined ? `${formatUF(seniorUf)} UF` : 'Sin carga vigente'} />
              </Pressable>
              <Pressable onPress={() => router.push({ pathname: '/goals', params: { focus: 'category' } })} style={({ pressed }) => pressed && styles.pressed}>
                <GoalCard status={goalStatusLabel(ownMetric, 'category')} icon="star" insight={ownMetric?.categoryRemaining??'Toca para ver ambos períodos'} progress={ownMetric?.categoryTargetUf ? (ownMetric.categoryUf??0)/ownMetric.categoryTargetUf : 0} title={ownMetric?.categoryLabel??'Catego'} tone="green" value={ownMetric?.categoryUf!==undefined?`${formatUF(ownMetric.categoryUf)} UF brutas`:'Sin datos'} />
              </Pressable>
            </View>
          ) : null}

          {!isSeller && data ? (
            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>{isCommercialManager ? 'Detalle por jefe de venta' : isManager ? 'Detalle por coordinador' : 'Detalle de vendedores'}</Text>
                <Text style={styles.sectionCount}>{isCommercialManager ? salesManagers.length : isManager ? coordinators.length : sellerRows.length} visibles</Text>
              </View>
              {isCommercialManager ? (
                <View style={styles.unitList}>
                  {salesManagers.map((manager) => {
                    const managerSellers = sellerRows.filter((seller) => seller.salesManagerId === manager.id);
                    const managerCoordinators = coordinators.filter((coordinator) => coordinator.salesManagerId === manager.id);
                    const managerMonthly = data.salesTotalsByScope?.[manager.id]?.monthlyGross??managerSellers.reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0);
                    const bestManagement = Math.max(...salesManagers.map((item) => data.salesTotalsByScope?.[item.id]?.monthlyGross??sellerRows.filter((seller) => seller.salesManagerId === item.id).reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0)), managerMonthly);
                    return (
                      <View key={manager.id} style={styles.unitCard}>
                        <ScopeCard scopeId={manager.id} onPress={() => router.push({pathname:'/team',params:{kind:'productivity',scope:manager.id}})} data={data} monthlyTarget={bestManagement} sellers={managerSellers} subtitle={`${managerCoordinators.length} coordinadores · ${managerSellers.length} vendedores habilitados`} title={displayPersonName(manager)} />
                        <View style={styles.unitTeams}>
                          {managerCoordinators.map((coordinator) => {
                            const coordinatedSellers = managerSellers.filter((seller) => seller.supervisorId === coordinator.id);
                            return (
                              <Pressable accessibilityRole="button" onPress={() => router.push({pathname:'/team',params:{kind:'productivity',scope:coordinator.id}})} key={coordinator.id} style={styles.unitTeamRow}>
                                <View style={styles.flex}>
                                  <Text numberOfLines={1} style={styles.workerName}>{displayPersonName(coordinator)}</Text>
                                  <Text style={styles.workerMeta}>{coordinatedSellers.length} vendedores · Mora {scopeDebt(coordinatedSellers, data, coordinator.id) ?? 0} contratos</Text>
                                </View>
                                <Text style={styles.workerUf}>{formatUF(data.salesTotalsByScope?.[coordinator.id]?.monthlyGross??coordinatedSellers.reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0))} UF mes</Text>
                              </Pressable>
                            );
                          })}
                          {!managerCoordinators.length ? <Text style={styles.empty}>Sin coordinadores activos asignados.</Text> : null}
                        </View>
                      </View>
                    );
                  })}
                  {!salesManagers.length ? <Text style={styles.empty}>Aún no hay jefaturas activas asignadas.</Text> : null}
                </View>
              ) : isManager ? (
                <View style={styles.workerList}>
                  {coordinators.map((coordinator) => {
                    const coordinatedSellers = sellerRows.filter((seller) => seller.supervisorId === coordinator.id);
                    const coordinatorMonthly = data.salesTotalsByScope?.[coordinator.id]?.monthlyGross??coordinatedSellers.reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0);
                    const bestCoordination = Math.max(...coordinators.map((item) => data.salesTotalsByScope?.[item.id]?.monthlyGross??sellerRows.filter((seller) => seller.supervisorId === item.id).reduce((total, seller) => total + Number(data.monthlyTotalUfByUser[seller.id] ?? 0), 0)), coordinatorMonthly);
                    return <ScopeCard scopeId={coordinator.id} onPress={() => router.push({pathname:'/team',params:{kind:'productivity',scope:coordinator.id}})} data={data} key={coordinator.id} monthlyTarget={bestCoordination} sellers={coordinatedSellers} subtitle={`${coordinatedSellers.length} vendedores habilitados`} title={displayPersonName(coordinator)} />;
                  })}
                  {!coordinators.length ? <Text style={styles.empty}>Aún no hay coordinadores asignados.</Text> : null}
                </View>
              ) : (
                <View style={styles.workerList}>
                  {sellerRows.map((seller, index) => {
                    const metric = data.latestByUser[seller.id];
                    const mora = Number(metric?.debtSalesCount ?? 0);
                    const sellerProductivity = Number(metric?.productivity ?? 0);
                    return (
                      <View key={seller.id} style={[styles.workerRow, index < sellerRows.length - 1 && styles.workerBorder]}>
                        <View style={styles.position}><Text style={styles.positionText}>{index + 1}</Text></View>
                        <View style={styles.workerMain}>
                          <Text numberOfLines={1} style={styles.workerName}>{displayPersonName(seller)}</Text>
                          <Text style={styles.workerMeta}>Mes {formatUF(data.monthlyEmittedUfByUser[seller.id] ?? 0)} UF · {daysWithoutSaleLabel(metric)}</Text>
                          <Text style={styles.workerMeta}>Anul. {metric?.cancellationUf === undefined ? '—' : `${formatUF(metric.cancellationUf)} UF`} · Mora <Text style={{ color: metric?.debtSalesCount === undefined ? colors.textMuted : mora > 0 ? colors.danger : colors.success }}>{metric?.debtSalesCount === undefined ? '—' : `${mora} contratos`}</Text> · Prod. <Text style={metric?.productivity === undefined ? styles.workerMeta : sellerProductivity < 1 ? styles.dangerText : styles.successText}>{metric?.productivity === undefined ? '—' : sellerProductivity.toFixed(2)}</Text></Text>
                          <View style={styles.workerProgress}><ProgressBar color={mora > 0 ? colors.danger : colors.secondary} height={5} progress={bestMonthlyUf ? Number(data.monthlyEmittedUfByUser[seller.id] ?? 0) / bestMonthlyUf : 0} /></View>
                        </View>
                        <Text style={styles.workerUf}>{formatUF(data.annualEmittedUfByUser[seller.id] ?? 0)} UF</Text>
                      </View>
                    );
                  })}
                  {!sellerRows.length ? <Text style={styles.empty}>Aún no hay vendedores asignados o datos emitidos publicados.</Text> : null}
                </View>
              )}
            </View>
          ) : null}

          <View style={styles.privacyNote}>
            <Ionicons color={colors.secondary} name="shield-checkmark-outline" size={21} />
            <Text style={styles.privacyText}>Ranking por ventas totales del Excel cargado. Puedes comparar emitidas y sin emitir en mensual y anual. Producción, Catego y Senior conservan los resultados de sus hojas cargadas.{isSeller ? '\n\nLas cifras son referenciales y no garantizan el premio. Si encuentras alguna diferencia, comunícate con tu coordinador.' : null}</Text>
          </View>
          <RecentAchievements data={data} />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingBottom: 30 },
  mobileFrame: { maxWidth: 700, width: '100%' },
  hero: { height: 225, overflow: 'hidden' },
  heroContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  greeting: { marginTop: 35 },
  hello: { color: colors.primary, fontFamily: typography.serif, fontSize: 34, fontWeight: '600' },
  team: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12, fontWeight: '700', marginTop: 3 },
  content: { ...shadows.floating, backgroundColor: colors.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, gap: spacing.lg, marginTop: -35, overflow: 'hidden', paddingBottom: spacing.xxl, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  panelAccent: { backgroundColor: colors.gold, borderRadius: radii.pill, height: 3, left: spacing.xl, position: 'absolute', top: 0, width: 52 },
  flex: { flex: 1 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  titleIdentity: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: spacing.md },
  titleIcon: { alignItems: 'center', backgroundColor: colors.softGreen, borderRadius: radii.pill, height: 48, justifyContent: 'center', width: 48 },
  screenTitle: { color: colors.primary, fontFamily: typography.serif, fontSize: 27, fontWeight: '600' },
  period: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 10, marginTop: 3 },
  adminShortcut: { alignItems: 'center', backgroundColor: colors.softGreen, borderRadius: radii.pill, height: 44, justifyContent: 'center', width: 44 },
  loader: { paddingVertical: spacing.xxl },
  error: { backgroundColor: '#FBECE9', borderRadius: radii.md, color: colors.danger, fontFamily: typography.sans, fontSize: 12, lineHeight: 18, padding: spacing.md },
  birthdayCard: { ...shadows.card, alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: radii.lg, flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  birthdayText: { color: colors.goldText, flex: 1, fontFamily: typography.serif, fontSize: 18, fontWeight: '600' },
  salesCard: { ...shadows.floating, backgroundColor: colors.primary, borderRadius: radii.xl, minHeight: 158, overflow: 'hidden', padding: spacing.xl },
  leaf: { bottom: -34, position: 'absolute', right: -13 },
  salesLabel: { color: 'rgba(255,255,255,0.67)', fontFamily: typography.sans, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  salesValue: { color: colors.surface, fontFamily: typography.serif, fontSize: 40, fontWeight: '600', marginTop: spacing.md },
  salesSplit: { flexDirection: 'row',gap:spacing.md,marginTop:spacing.lg },
  salesHalf: { flex:1,minWidth:0 },
  salesDivider: { width:1,backgroundColor:'rgba(255,255,255,0.2)' },
  salesUnit: { color: colors.goldOnDark, fontFamily: typography.sans, fontSize: 15, fontWeight: '800' },
  updated: { color: 'rgba(255,255,255,0.57)', fontFamily: typography.sans, fontSize: 9, marginTop: spacing.sm },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metricCompact: { flexBasis: '44%' },
  secondaryMetrics: { ...shadows.card, alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', minHeight: 76,paddingVertical:spacing.md, paddingHorizontal: spacing.md },
  secondaryMetric: { alignItems: 'center', flex: 1,minWidth:0, flexDirection: 'row', gap: spacing.sm },
  secondaryIcon: { alignItems: 'center',flexShrink:0, borderRadius: 12, height: 38, justifyContent: 'center', width: 38 },
  dangerBackground: { backgroundColor: '#FBECE9' },
  secondaryLabel: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 9 },
  secondaryValue: { color: colors.primary, fontFamily: typography.sans, fontSize: 12, fontWeight: '800', marginTop: 2 },
  secondaryDivider: { backgroundColor: colors.border, height: 42, marginHorizontal: spacing.sm, width: 1 },
  goalsSection: { gap: spacing.md },
  goalPair: { flexDirection: 'row', gap: spacing.md },
  sectionTitleRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  sectionIcon: { alignItems: 'center', backgroundColor: colors.softGreen, borderRadius: radii.pill, height: 38, justifyContent: 'center', width: 38 },
  detailLink: { color: colors.goldText, fontFamily: typography.sans, fontSize: 11, fontWeight: '700' },
  detailGrid: { flexDirection: 'row', gap: spacing.md },
  detailCard: { ...shadows.card, backgroundColor: colors.surface, borderRadius: radii.lg, flex: 1, minHeight: 116, padding: spacing.lg },
  detailLabel: { color: colors.goldText, fontFamily: typography.sans, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  detailValue: { color: colors.primary, fontFamily: typography.serif, fontSize: 19, fontWeight: '600', marginTop: spacing.sm },
  detailHint: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 9, marginTop: spacing.sm },
  section: { gap: spacing.md },
  sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontFamily: typography.serif, fontSize: 21, fontWeight: '600' },
  sectionCount: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 10 },
  workerList: { ...shadows.card, backgroundColor: colors.surface, borderRadius: radii.lg, overflow: 'hidden', paddingHorizontal: spacing.md },
  unitList: { gap: spacing.lg },
  unitCard: { ...shadows.card, backgroundColor: colors.surface, borderRadius: radii.lg, overflow: 'hidden', paddingHorizontal: spacing.lg },
  unitTeams: { borderTopColor: colors.border, borderTopWidth: 1, paddingBottom: spacing.md },
  unitTeamRow: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', gap: spacing.md, minHeight: 62, paddingVertical: spacing.md },
  workerRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, minHeight: 82, paddingVertical: spacing.md },
  workerBorder: { borderBottomColor: colors.border, borderBottomWidth: 1 },
  position: { alignItems: 'center', backgroundColor: colors.softGreen, borderRadius: radii.pill, height: 32, justifyContent: 'center', width: 32 },
  positionText: { color: colors.primary, fontFamily: typography.sans, fontSize: 11, fontWeight: '900' },
  workerMain: { flex: 1 },
  workerName: { color: colors.text, fontFamily: typography.sans, fontSize: 12, fontWeight: '800' },
  workerMeta: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 9, marginTop: 4 },
  workerUf: { color: colors.primary, fontFamily: typography.sans, fontSize: 11, fontWeight: '900' },
  scopeCard: { borderBottomColor: colors.border, borderBottomWidth: 1, gap: spacing.sm, paddingVertical: spacing.lg },
  scopeHeading: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  scopeStats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  scopeStat: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 9 },
  scopeStrong: { fontWeight: '900' },
  progressCaption: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 8 },
  workerProgress: { marginTop: spacing.sm },
  dangerText: { color: colors.danger },
  successText: { color: colors.success },
  pressed: { opacity: 0.8, transform: [{ scale: 0.992 }] },
  empty: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12, lineHeight: 18, padding: spacing.xl, textAlign: 'center' },
  privacyNote: { alignItems: 'flex-start', backgroundColor: colors.softGreen, borderRadius: radii.lg, flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  privacyText: { color: colors.textMuted, flex: 1, fontFamily: typography.sans, fontSize: 10, lineHeight: 16 },
});
