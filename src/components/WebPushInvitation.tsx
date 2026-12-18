import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  browserPushPreference, enableDeviceNotifications, prepareBrowserPush, rememberBrowserPush, restoreBrowserPush, supportsDeviceNotifications,
} from '@/services/deviceNotifications';
import { notificationService } from '@/services/notificationService';
import { colors, radii, spacing, typography } from '@/theme';
import { AppButton } from './Buttons';
import { MascotMessage } from './MascotMessage';

type Invitation = {
  key: string;
  browser?: Awaited<ReturnType<typeof prepareBrowserPush>>;
};

function needsAppleHomeScreen() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone;
  return appleMobile && !standalone;
}

export function WebPushInvitation({ accountId }: { accountId: string }) {
  const [invitation, setInvitation] = useState<Invitation>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function prepare() {
      const installFirst = needsAppleHomeScreen();
      if (!installFirst && (!supportsDeviceNotifications() || Notification.permission === 'denied')) return;
      const key = `pdr.push.${installFirst ? 'install' : 'dismissed'}.${accountId}`;
      const preference = await browserPushPreference(accountId);
      if (installFirst) {
        if (preference || await AsyncStorage.getItem(key) || await notificationService.appleDeviceEnabled()) return;
        if (active) setInvitation({ key });
        return;
      }
      if (preference === 'disabled') return;
      const enabled = await notificationService.deviceEnabled();
      if (!active) return;
      if (enabled) {
        await rememberBrowserPush(accountId);
        return;
      }
      if (preference === 'enabled') {
        await restoreBrowserPush(accountId);
        return;
      }
      if (await AsyncStorage.getItem(key) || !active) return;
      const browser = await prepareBrowserPush();
      if (active) setInvitation({ key, browser });
    }
    void prepare().catch(() => {
      // The bell also offers activation if the browser or connection was unavailable here.
    });
    return () => { active = false; };
  }, [accountId]);

  function dismiss() {
    if (busy || !invitation) return;
    void AsyncStorage.setItem(invitation.key, '1').catch(() => undefined);
    setInvitation(undefined);
  }

  async function activate() {
    if (busy || !invitation?.browser) return;
    setBusy(true);
    setError('');
    try {
      await enableDeviceNotifications(invitation.browser, accountId);
      setInvitation(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No fue posible activar los avisos. Puedes volver a intentarlo desde la campana.');
    } finally {
      setBusy(false);
    }
  }

  if (!invitation) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <ScrollView contentContainerStyle={styles.backdrop} keyboardShouldPersistTaps="handled">
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>Activar notificaciones</Text>
          <MascotMessage>
            {invitation.browser
              ? 'Recibe los avisos de Santa Clara aunque cierres la pestaña. También los encontrarás en la campana.'
              : 'En tu iPhone o iPad, abre la web en Safari, toca Compartir y elige «Agregar a pantalla de inicio». Después abre PDR Comercial desde ese ícono para activar los avisos.'}
          </MascotMessage>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {invitation.browser
            ? <>
                <AppButton label="Activar notificaciones" onPress={() => void activate()} loading={busy} />
                <AppButton label="Ahora no" onPress={dismiss} variant="ghost" disabled={busy} />
              </>
            : <AppButton label="Entendido" onPress={dismiss} />}
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flexGrow: 1, padding: spacing.lg, backgroundColor: 'rgba(7,30,21,0.62)', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 440, padding: spacing.xl, gap: spacing.md, borderRadius: radii.xl, backgroundColor: colors.surface },
  title: { color: colors.primaryDark, fontFamily: typography.serif, fontSize: 24, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
});
