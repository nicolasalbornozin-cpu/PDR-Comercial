import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/Buttons';
import { DetailHeader } from '@/components/DetailHeader';
import { MascotMessage } from '@/components/MascotMessage';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAuth } from '@/hooks/useAuth';
import { disableDeviceNotifications, enableDeviceNotifications, prepareBrowserPush, supportsDeviceNotifications } from '@/services/deviceNotifications';
import { notificationService, type Notice } from '@/services/notificationService';
import { colors, radii, shadows, spacing, typography } from '@/theme';

const stamp = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago' });

export default function NotificationsScreen() {
  const { authenticatedUser } = useAuth();
  return <NoticeInbox key={authenticatedUser?.id} accountId={authenticatedUser?.id} />;
}

function NoticeInbox({ accountId }: { accountId?: string }) {
  const [notices, setNotices] = useState<Notice[]>();
  const [loadError, setLoadError] = useState('');
  const [pushError, setPushError] = useState('');
  const [pushEnabled, setPushEnabled] = useState(false);
  const [browserPush, setBrowserPush] = useState<Awaited<ReturnType<typeof prepareBrowserPush>>>();
  const [preparing, setPreparing] = useState(false);
  const [retryPush, setRetryPush] = useState(0);
  const [saving, setSaving] = useState(false);
  const supported = supportsDeviceNotifications();
  const unread = notices?.some(notice => !notice.read_at);

  const refresh = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const items = await notificationService.list();
      if (isCurrent()) { setNotices(items); setLoadError(''); }
    } catch {
      if (isCurrent()) setLoadError('No se pudieron cargar los avisos.');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let live = true;
    const load = () => void refresh(() => live);
    load();
    if (supported) {
      void notificationService.deviceEnabled().then(value => { if (live) setPushEnabled(value); }).catch(() => {});
      if (Platform.OS === 'web') {
        setPreparing(true);
        setPushError('');
        void prepareBrowserPush()
          .then(value => { if (live) setBrowserPush(value); })
          .catch(() => { if (live) setPushError('No se pudo preparar la recepción de avisos en este navegador.'); })
          .finally(() => { if (live) setPreparing(false); });
      }
    }
    const timer = setInterval(() => { if (AppState.currentState === 'active') load(); }, 30000);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') load(); });
    return () => { live = false; clearInterval(timer); foreground.remove(); };
  }, [refresh, retryPush, supported]));

  async function togglePush() {
    if (saving) return;
    setSaving(true);
    setPushError('');
    try {
      if (pushEnabled) await disableDeviceNotifications(accountId);
      else await enableDeviceNotifications(browserPush, accountId);
      setPushEnabled(!pushEnabled);
    } catch (error) {
      setPushError(error instanceof Error ? error.message : 'No fue posible guardar el permiso.');
    } finally {
      setSaving(false);
    }
  }

  async function markRead(id?: number) {
    try {
      await notificationService.markRead(id);
      const readAt = new Date().toISOString();
      setNotices(items => items?.map(notice => (id === undefined || notice.id === id) && !notice.read_at
        ? { ...notice, read_at: readAt } : notice));
    } catch {
      setLoadError('No se pudo marcar el aviso como leído.');
    }
  }

  return (
    <ScreenContainer contentContainerStyle={styles.page} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.mobileFrame}>
        <View style={styles.header}>
          <DetailHeader title="Notificaciones" />
          <View style={styles.titleRow}>
            <View>
              <Text style={styles.title}>Notificaciones</Text>
              {notices?.length ? <Text style={styles.subtitle}>{unread ? 'Tienes avisos sin leer' : 'Estás al día'}</Text> : null}
            </View>
            {unread ? <Pressable accessibilityRole="button" onPress={() => void markRead()} style={styles.readAll}>
              <Text style={styles.readAllText}>Marcar leídas</Text>
            </Pressable> : null}
          </View>
        </View>

        <View style={styles.list}>
          {supported ? (
            <AppButton label={pushEnabled ? 'Desactivar avisos en este dispositivo' : 'Activar avisos en este dispositivo'}
              icon={pushEnabled ? 'notifications-off-outline' : 'notifications-outline'} variant="secondary"
              loading={saving || preparing} onPress={() => {
                if (Platform.OS === 'web' && !browserPush && !pushEnabled) setRetryPush(value => value + 1);
                else void togglePush();
              }} />
          ) : <Text style={styles.subtitle}>{Platform.OS === 'web'
            ? 'Puedes leer los avisos aquí. En iPhone, agrega PDR Comercial a la pantalla de inicio para activarlos fuera de la web.'
            : 'Puedes leer los avisos aquí. La recepción con la app cerrada requiere una APK con avisos push.'}</Text>}
          {pushError ? <MascotMessage>{pushError}</MascotMessage> : null}
          {loadError ? <><MascotMessage>{loadError}</MascotMessage>
            <AppButton label="Reintentar" variant="secondary" onPress={() => void refresh()} /></> : null}
          {!notices && !loadError ? <ActivityIndicator color={colors.primary} /> : null}
          {notices?.length === 0 && !loadError ? <Text style={styles.subtitle}>Todavía no tienes avisos.</Text> : null}
          {notices?.map(notice => (
              <Pressable key={notice.id} accessibilityRole="button" onPress={() => void markRead(notice.id)}
                style={[styles.card, !notice.read_at && styles.unread]}>
                <View style={styles.icon}><Ionicons color={colors.secondary} name="notifications-outline" size={21} /></View>
                <View style={styles.content}>
                  <Text style={styles.cardTitle}>{notice.title}</Text>
                  <Text style={styles.description}>{notice.body}</Text>
                  <Text style={styles.date}>{stamp.format(new Date(notice.created_at))}</Text>
                </View>
                {!notice.read_at ? <View style={styles.dot} /> : null}
              </Pressable>
          ))}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', backgroundColor: colors.background, paddingBottom: 34 },
  mobileFrame: { maxWidth: 620, width: '100%' },
  header: { paddingHorizontal: spacing.xl, paddingTop: 2 },
  titleRow: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xl },
  title: { color: colors.primary, fontFamily: typography.serif, fontSize: 31, fontWeight: '600' },
  subtitle: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12, marginTop: 4 },
  readAll: { paddingBottom: 2, paddingLeft: 12, paddingTop: 12 },
  readAllText: { color: colors.primary, fontFamily: typography.sans, fontSize: 11, fontWeight: '800' },
  list: { gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.xxl },
  card: { ...shadows.card, alignItems: 'center', backgroundColor: colors.surface, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.md, minHeight: 96, padding: spacing.lg },
  unread: { backgroundColor: colors.softGreen, borderColor: '#D6E7DB' },
  icon: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: 15, height: 46, justifyContent: 'center', width: 46 },
  content: { flex: 1 },
  cardTitle: { color: colors.text, fontFamily: typography.sans, fontSize: 13, fontWeight: '800' },
  description: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 11, marginTop: 4 },
  date: { color: colors.goldText, fontFamily: typography.sans, fontSize: 9, fontWeight: '800', marginTop: 7 },
  dot: { backgroundColor: colors.gold, borderRadius: 5, height: 9, width: 9 },
});
