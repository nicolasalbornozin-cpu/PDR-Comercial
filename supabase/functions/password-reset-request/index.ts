import '@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.112.3';

import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { isValidRut, normalizeRut } from '../_shared/rut.ts';

const genericMessage = 'Si el RUT tiene una cuenta activa, la solicitud quedó registrada.';
const validReceipt = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

function privateResponse(body: unknown, status = 200) {
  const response = jsonResponse(body, status);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Método no permitido.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return jsonResponse({ error: 'Servicio no disponible.' }, 503);

  let body: Record<string, unknown> = {};
  try { body = (await request.json()) ?? {}; } catch { /* Keep the public response generic. */ }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (body.action === 'status') {
    if (!validReceipt(body.receipt)) return privateResponse({ approved: false });
    const { data, error } = await admin.from('password_reset_requests')
      .select('approved_at').eq('notice_id', body.receipt).eq('status', 'resolved')
      .gte('approved_at', new Date(Date.now() - 30 * 60 * 1000).toISOString()).maybeSingle();
    if (error) return privateResponse({ error: 'Servicio no disponible.' }, 503);
    return privateResponse({ approved: Boolean(data?.approved_at) });
  }

  const receipt = crypto.randomUUID();
  const requested = (noticeId = receipt) => privateResponse({ ok: true, message: genericMessage, receipt: noticeId });
  const rut = normalizeRut(body.rut);
  if (!isValidRut(rut)) return requested();
  const { data: profile, error: profileError } = await admin.from('profiles').select('id')
    .eq('rut', rut).eq('active', true).eq('employment_status', 'active').maybeSingle();
  if (profileError) return privateResponse({ error: 'Servicio no disponible.' }, 503);
  if (!profile) return requested();

  const { data: pending, error: pendingError } = await admin
    .from('password_reset_requests')
    .select('id,request_count,last_requested_at,notice_id')
    .eq('user_id', profile.id)
    .eq('status', 'pending')
    .maybeSingle();
  if (pendingError) return privateResponse({ error: 'Servicio no disponible.' }, 503);
  const now = new Date();
  if (pending) {
    if (pending.notice_id && pending.notice_id === body.receipt) return requested(pending.notice_id);
    if (!pending.notice_id) {
      const { data, error } = await admin.from('password_reset_requests').update({ notice_id: receipt })
        .eq('id', pending.id).eq('status', 'pending').is('notice_id', null).select('id').maybeSingle();
      if (error) return privateResponse({ error: 'Servicio no disponible.' }, 503);
      if (data) return requested();
    }
    const elapsed = now.getTime() - new Date(pending.last_requested_at).getTime();
    if (elapsed >= 5 * 60 * 1000) {
      const { error } = await admin.from('password_reset_requests').update({
        request_count: pending.request_count + 1, last_requested_at: now.toISOString(),
      }).eq('id', pending.id).eq('status', 'pending').eq('last_requested_at', pending.last_requested_at);
      if (error) return privateResponse({ error: 'Servicio no disponible.' }, 503);
    }
    return requested();
  }

  const { error } = await admin.from('password_reset_requests').insert({ user_id: profile.id, notice_id: receipt });
  if (error && error.code !== '23505') return privateResponse({ error: 'Servicio no disponible.' }, 503);
  return requested();
});
