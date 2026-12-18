import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { notificationService } from './notificationService';

const workerPath = '/notification-worker.js';
const webPushPreference = (accountId: string) => 'pdr.push.preference.' + accountId;
type BrowserPush = { worker: ServiceWorkerRegistration; applicationServerKey: Uint8Array<ArrayBuffer> };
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

export async function prepareBrowserPush(): Promise<BrowserPush> {
  const [{ publicKey }] = await Promise.all([
    notificationService.publicKey(),
    navigator.serviceWorker.register(workerPath),
  ]);
  const worker = await navigator.serviceWorker.ready;
  const alphabet = publicKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(publicKey.length / 4) * 4, '=');
  return { worker, applicationServerKey: Uint8Array.from(atob(alphabet), character => character.charCodeAt(0)) };
}

export function browserPushPreference(accountId: string) {
  return AsyncStorage.getItem(webPushPreference(accountId));
}

export function rememberBrowserPush(accountId: string) {
  return AsyncStorage.setItem(webPushPreference(accountId), 'enabled').catch(() => undefined);
}

function registerBrowserSubscription(subscription: PushSubscription, accountId: string, restore = false) {
  return notificationService.registerDevice({
    channel: 'web', accountId, address: subscription.endpoint, keys: subscription.toJSON().keys,
  }, restore);
}

export async function restoreBrowserPush(accountId: string) {
  if (!supportsDeviceNotifications() || Notification.permission !== 'granted') return false;
  const worker = await navigator.serviceWorker.getRegistration();
  const subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return false;
  await registerBrowserSubscription(subscription, accountId, true);
  return true;
}

export async function enableDeviceNotifications(browser?: BrowserPush, accountId?: string) {
  if (Platform.OS === 'web') {
    if (!browser || !accountId) throw Error('Espera a que el navegador prepare los avisos.');
    if (Notification.permission === 'denied') throw Error('Activa el permiso de notificaciones del sitio para recibir avisos.');
    // Safari requires subscribe() to run directly in the gesture handler.
    const subscription = await browser.worker.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: browser.applicationServerKey,
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        throw Error('Permite las notificaciones del sitio para recibir avisos.');
      }
      throw Error('El navegador no pudo activar los avisos. Vuelve a intentarlo.');
    });
    await registerBrowserSubscription(subscription, accountId);
    await rememberBrowserPush(accountId);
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

export async function disableDeviceNotifications(accountId?: string) {
  await notificationService.unregisterDevice();
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    if (accountId) await AsyncStorage.setItem(webPushPreference(accountId), 'disabled').catch(() => undefined);
    const worker = await navigator.serviceWorker.getRegistration();
    const subscription = await worker?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  }
}

export async function suspendDeviceNotifications(accountId?: string) {
  if (Platform.OS === 'web' && accountId && supportsDeviceNotifications()) {
    const enabled = await notificationService.deviceEnabled().catch(() => false);
    if (enabled) await rememberBrowserPush(accountId);
  }
  // The browser keeps permission while signed out, but the server stops delivery.
  await notificationService.unregisterDevice(Platform.OS === 'web');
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
