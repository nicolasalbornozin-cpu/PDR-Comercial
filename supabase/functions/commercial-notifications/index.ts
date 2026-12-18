import { createClient } from 'npm:@supabase/supabase-js@2.112.3';
import webPush from 'npm:web-push@3.6.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const expoAddress = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{16,128}\]$/;
const webKey = /^[A-Za-z0-9_-]+$/;
const defaultTitle = 'Hay actualizaciones nuevas';
const genericTitle = 'Nuevo aviso de PDR Comercial';
const pushBody = 'Abre la campana para leer el aviso.';

type Device = {
  id: string;
  channel: 'web' | 'expo';
  address: string;
  keys: { p256dh: string; auth: string } | null;
  updated_at: string;
};
type PushResult = 'accepted' | 'expired' | 'failed';

function webAddressAllowed(address: string) {
  try {
    const url = new URL(address);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false;
    return ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(url.hostname)
      || url.hostname.endsWith('.push.apple.com')
      || url.hostname.endsWith('.notify.windows.com');
  } catch {
    return false;
  }
}

async function sendWeb(device: Device, payload: string, publicKey: string, privateKey: string): Promise<PushResult> {
  if (!publicKey || !privateKey || !device.keys || !webAddressAllowed(device.address)) return 'failed';
  try {
    const request = webPush.generateRequestDetails({ endpoint: device.address, keys: device.keys }, payload, {
      TTL: 86400,
      urgency: 'normal',
      vapidDetails: { subject: 'https://pdr-comercial.expo.app', publicKey, privateKey },
    });
    const response = await fetch(request.endpoint, {
      method: 'POST', headers: request.headers, body: new Uint8Array(request.body),
      redirect: 'error', signal: AbortSignal.timeout(6500),
    });
    await response.body?.cancel();
    if (response.ok) return 'accepted';
    return response.status === 404 || response.status === 410 ? 'expired' : 'failed';
  } catch {
    return 'failed';
  }
}

async function sendExpo(devices: Device[], title: string): Promise<PushResult[]> {
  try {
    const token = Deno.env.get('EXPO_PUSH_ACCESS_TOKEN');
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(devices.map(device => ({
        to: device.address, title, body: pushBody, channelId: 'avisos', ttl: 86400, data: { screen: 'notifications' },
      }))),
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    const result = await response.json();
    return devices.map((_, index) => {
      const ticket = result.data?.[index];
      if (response.ok && ticket?.status === 'ok') return 'accepted';
      return ticket?.details?.error === 'DeviceNotRegistered' ? 'expired' : 'failed';
    });
  } catch {
    return devices.map(() => 'failed');
  }
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Método no permitido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const publicKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!url || !publicKey || !serviceKey || !token) return jsonResponse({ error: 'Sesión no válida.' }, 401);
  const auth = { persistSession: false, autoRefreshToken: false };
  const caller = createClient(url, publicKey, { auth, global: { headers: { Authorization: 'Bearer ' + token } } });
  const service = createClient(url, serviceKey, { auth });
  const { data: { user }, error: authError } = await caller.auth.getUser(token);
  if (authError || !user) return jsonResponse({ error: 'Sesión no válida.' }, 401);

  let input: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 8000) return jsonResponse({ error: 'El aviso es demasiado largo.' }, 413);
    input = JSON.parse(raw);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error();
  } catch {
    return jsonResponse({ error: 'Solicitud inválida.' }, 400);
  }

  const deviceId = typeof input.deviceId === 'string' && uuid.test(input.deviceId) ? input.deviceId : null;
  if (input.action === 'unregister' && deviceId) {
    const { error } = await service.from('notification_devices').delete().eq('id', deviceId).eq('user_id', user.id);
    return error ? jsonResponse({ error: 'No se pudo desactivar en este dispositivo.' }, 500) : jsonResponse({ ok: true });
  }

  const { data: access } = await caller.rpc('session_access_allowed');
  if (access !== true) return jsonResponse({ error: 'Acceso no habilitado.' }, 403);
  const vapidPublic = Deno.env.get('PDR_WEB_PUSH_PUBLIC_KEY') ?? '';
  const vapidPrivate = Deno.env.get('PDR_WEB_PUSH_PRIVATE_KEY') ?? '';
  if (input.action === 'vapid') {
    return vapidPublic && vapidPrivate
      ? jsonResponse({ publicKey: vapidPublic })
      : jsonResponse({ error: 'Web Push aún no está configurado.' }, 503);
  }
  if (input.action === 'status' && deviceId) {
    const { data, error } = await service.from('notification_devices').select('id').eq('id', deviceId).eq('user_id', user.id).maybeSingle();
    return error ? jsonResponse({ error: 'No se pudo consultar el dispositivo.' }, 500) : jsonResponse({ enabled: Boolean(data) });
  }
  if (input.action === 'apple-status') {
    const { data, error } = await service.from('notification_devices').select('id').eq('user_id', user.id)
      .eq('channel', 'web').like('address', 'https://%.push.apple.com/%').limit(1);
    return error ? jsonResponse({ error: 'No se pudo consultar el dispositivo.' }, 500) : jsonResponse({ enabled: Boolean(data?.length) });
  }

  if (input.action === 'register' && deviceId) {
    const { channel, address } = input;
    if ((input.accountId !== undefined || input.restore === true) && input.accountId !== user.id) {
      return jsonResponse({ error: 'La sesión del dispositivo cambió.' }, 403);
    }
    const keys = input.keys as Device['keys'];
    let valid = typeof address === 'string' && address.length <= 2048;
    if (valid && typeof address === 'string') {
      valid = channel === 'expo' ? expoAddress.test(address) :
        channel === 'web' && Boolean(vapidPublic && vapidPrivate) && webAddressAllowed(address) &&
        typeof keys?.p256dh === 'string' && keys.p256dh.length === 87 && webKey.test(keys.p256dh) &&
        typeof keys.auth === 'string' && keys.auth.length === 22 && webKey.test(keys.auth);
    }
    if (!valid) return jsonResponse({ error: 'La suscripción del dispositivo no es válida.' }, 400);
    const row = { id: deviceId, user_id: user.id, channel, address, keys: channel === 'web' ? keys : null, updated_at: new Date().toISOString() };
    // Restoring an opted-in browser may not replace a different account's device.
    const { error } = input.restore === true
      ? await service.from('notification_devices').insert(row)
      : await service.from('notification_devices').upsert(row, { onConflict: 'id' });
    return error ? jsonResponse({ error: 'No se pudo registrar el dispositivo.' }, 409) : jsonResponse({ ok: true });
  }

  if (input.action !== 'send') return jsonResponse({ error: 'Acción no válida.' }, 400);
  const { data: profile, error: profileError } = await service.from('profiles')
    .select('role').eq('id', user.id).single();
  if (profileError || profile?.role !== 'admin') return jsonResponse({ error: 'Se requiere un perfil administrador.' }, 403);
  const id = typeof input.requestId === 'string' && uuid.test(input.requestId) ? input.requestId : null;
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  const audience = typeof input.audience === 'string' ? input.audience : '';
  const target = audience === 'all' ? null : typeof input.target === 'string' ? input.target.trim() : null;
  if (!id || !title || title.length > 80 || !body || body.length > 300 ||
      !['all', 'management', 'team', 'person'].includes(audience) || (audience !== 'all' && (!target || target.length > 90))) {
    return jsonResponse({ error: 'Revisa el título, el mensaje y los destinatarios.' }, 400);
  }
  const { data: campaign, error: publicationError } = await service.rpc('publish_commercial_notice', {
    p_id: id, p_sender: user.id, p_audience: audience, p_target: target, p_title: title, p_body: body,
  });
  if (publicationError) {
    const noRecipients = publicationError.message === 'El destinatario seleccionado no tiene acceso vigente.';
    return jsonResponse({ error: noRecipients ? publicationError.message : 'No se pudo guardar el aviso.' }, noRecipients ? 400 : 500);
  }
  if (!campaign.created) return jsonResponse({ recipients: campaign.recipients, alreadyPublished: true });

  const devices: Device[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await service.rpc('commercial_notice_devices', { p_campaign: id }).range(offset, offset + 499);
    if (error) return jsonResponse({ recipients: campaign.recipients, pushError: true });
    const batch = (data ?? []) as Device[];
    devices.push(...batch);
    if (batch.length < 500) break;
  }
  const safeTitle = title === defaultTitle ? defaultTitle : genericTitle;
  const payload = JSON.stringify({ title: safeTitle, body: pushBody });
  const web = devices.filter(device => device.channel === 'web');
  const expo = devices.filter(device => device.channel === 'expo');
  let accepted = 0, failed = 0;
  const expired: Device[] = [];
  function record(device: Device, result: PushResult) {
    if (result === 'accepted') accepted++;
    else failed++;
    if (result === 'expired') expired.push(device);
  }
  await Promise.all([
    (async () => {
      for (let index = 0; index < web.length; index += 30) {
        await Promise.all(web.slice(index, index + 30).map(async device => {
          record(device, await sendWeb(device, payload, vapidPublic, vapidPrivate));
        }));
      }
    })(),
    (async () => {
      for (let index = 0; index < expo.length; index += 100) {
        const batch = expo.slice(index, index + 100);
        const results = await sendExpo(batch, safeTitle);
        batch.forEach((device, index) => record(device, results[index]));
      }
    })(),
  ]);
  await Promise.all(expired.map(device => service.from('notification_devices').delete()
    .eq('id', device.id).eq('updated_at', device.updated_at)));
  return jsonResponse({ recipients: campaign.recipients, accepted, failed });
});
