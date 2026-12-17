import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { notificationService } from './notificationService';

const workerPath = '/notification-worker.js';
let native: Promise<typeof import('expo-notifications')> | undefined;

function nativeNotifications() {
  native ??= import('expo-notifications');
  return native;
}

export function supportsDeviceNotifications() {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator
      && 'PushManager' in window && 'Notification' in window;
  }
  return Platform.OS === 'android' && Boolean(requireOptionalNativeModule('ExpoPushTokenManager'));
}

export async function enableDeviceNotifications() {
  if (Platform.OS === 'web') {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw Error('Activa el permiso de notificaciones del sitio para recibir avisos.');
    const [{ publicKey }] = await Promise.all([
      notificationService.publicKey(),
      navigator.serviceWorker.register(workerPath),
    ]);
    const worker = await navigator.serviceWorker.ready;
    const alphabet = publicKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(publicKey.length / 4) * 4, '=');
    const applicationServerKey = Uint8Array.from(atob(alphabet), character => character.charCodeAt(0));
    const subscription = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
    await notificationService.registerDevice({
      channel: 'web', address: subscription.endpoint, keys: subscription.toJSON().keys,
    });
    return;
  }

  const notifications = await nativeNotifications();
  await notifications.setNotificationChannelAsync('avisos', {
    name: 'Avisos de PDR Comercial',
    importance: notifications.AndroidImportance.HIGH,
  });
  const { status } = await notifications.requestPermissionsAsync();
  if (status !== 'granted') throw Error('Activa el permiso de notificaciones de PDR Comercial en Android.');
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  const address = await notifications.getExpoPushTokenAsync({ projectId }).catch(() => {
    throw Error('Esta instalación de Android aún no está configurada para recibir avisos push.');
  });
  await notificationService.registerDevice({ channel: 'expo', address: address.data });
}

export async function disableDeviceNotifications() {
  await notificationService.unregisterDevice();
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const worker = await navigator.serviceWorker.getRegistration();
    const subscription = await worker?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  }
}

export function listenForNotificationTaps(onOpen: () => void) {
  if (Platform.OS !== 'android' || !supportsDeviceNotifications()) return () => {};
  let stopped = false;
  let unsubscribe: (() => void) | undefined;
  void nativeNotifications().then(async notifications => {
    if (stopped) return;
    notifications.setNotificationHandler({
      async handleNotification() {
        return { shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true };
      },
    });
    function open(response: import('expo-notifications').NotificationResponse | null) {
      if (stopped || response?.notification.request.content.data?.screen !== 'notifications') return;
      onOpen();
      void notifications.clearLastNotificationResponseAsync().catch(() => {});
    }
    const subscription = notifications.addNotificationResponseReceivedListener(open);
    unsubscribe = () => subscription.remove();
    open(await notifications.getLastNotificationResponseAsync());
  }).catch(() => {});
  return () => {
    stopped = true;
    unsubscribe?.();
  };
}
