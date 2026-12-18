import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { supabase } from '@/services/supabase';

export const defaultNoticeTitle = 'Hay actualizaciones nuevas';
export const defaultNoticeBody = 'Revisa las novedades en PDR Comercial.';
const deviceKey = 'pdr-notification-device';

export type Notice = { id: number; title: string; body: string; created_at: string; read_at: string | null };
export type NoticeAudience = 'all' | 'management' | 'team' | 'person';
export type NoticeTarget = { id: string; name: string; detail?: string };
export type NoticeTargets = Record<Exclude<NoticeAudience, 'all'>, NoticeTarget[]>;
type SendResult = {
  recipients: number; accepted?: number; failed?: number; alreadyPublished?: boolean; pushError?: boolean;
};

async function call<T>(body: Record<string, unknown>) {
  if (!supabase) throw Error('Inicia sesión para usar los avisos.');
  const { data, error } = await supabase.functions.invoke<T>('commercial-notifications', {
    body, timeout: body.action === 'send' ? 85000 : 6500,
  });
  if (error) {
    const detail = await error.context?.json?.().catch(() => null);
    throw Error(detail?.error || 'No fue posible conectar con el servicio de avisos.');
  }
  return data as T;
}

async function registerDevice(selection: Record<string, unknown>, restore = false) {
  let deviceId = await AsyncStorage.getItem(deviceKey);
  if (!deviceId) {
    deviceId = randomUUID();
    await AsyncStorage.setItem(deviceKey, deviceId);
  }
  await call({ action: 'register', deviceId, ...selection, restore });
}

export const notificationService = {
  async list() {
    if (!supabase) return [];
    const { data, error } = await supabase.from('notifications')
      .select('id,title,body,created_at,read_at').order('id', { ascending: false }).limit(100);
    if (error) throw error;
    return (data ?? []) as Notice[];
  },
  async hasUnread() {
    if (!supabase) return false;
    const { data, error } = await supabase.from('notifications').select('id').is('read_at', null).limit(1);
    if (error) throw error;
    return Boolean(data?.length);
  },
  async markRead(id?: number) {
    if (!supabase) return;
    const query = supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    const { error } = await (id === undefined ? query : query.eq('id', id));
    if (error) throw error;
  },
  async targets() {
    if (!supabase) throw Error('Inicia sesión para enviar avisos.');
    const { data, error } = await supabase.rpc('notification_targets');
    if (error || !data) throw Error('No se pudieron cargar los destinatarios.');
    return data as NoticeTargets;
  },
  send(input: { requestId: string; title: string; body: string; audience: NoticeAudience; target: string }) {
    return call<SendResult>({ action: 'send', ...input });
  },
  publicKey: () => call<{ publicKey: string }>({ action: 'vapid' }),
  registerDevice,
  async appleDeviceEnabled() {
    return (await call<{ enabled: boolean }>({ action: 'apple-status' })).enabled;
  },
  async deviceEnabled() {
    const deviceId = await AsyncStorage.getItem(deviceKey);
    return deviceId ? (await call<{ enabled: boolean }>({ action: 'status', deviceId })).enabled : false;
  },
  async unregisterDevice(keepDeviceId = false) {
    const deviceId = await AsyncStorage.getItem(deviceKey);
    if (deviceId && supabase) {
      await call({ action: 'unregister', deviceId });
      if (!keepDeviceId) await AsyncStorage.removeItem(deviceKey);
    }
  },
};
