import '@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.112.3';

import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { internalEmail, isValidRut, normalizeRut } from '../_shared/rut.ts';
import { assistedApprovalCutoff, isRecoveryDevice, proofHash } from '../_shared/recovery-device.ts';

const genericMessage = 'Si el RUT tiene una cuenta activa, la solicitud quedó registrada.';
const validReceipt = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const strongPassword = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 8 && new TextEncoder().encode(value).length <= 72
  && /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value);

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
  const publicKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !serviceRoleKey || !publicKey) return jsonResponse({ error: 'Servicio no disponible.' }, 503);

  let body: Record<string, unknown> = {};
  try { body = (await request.json()) ?? {}; } catch { /* Keep the public response generic. */ }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const hash = await proofHash(body.deviceProof);
  const unavailable = () => privateResponse({ error: 'Servicio no disponible. Inténtalo nuevamente.' }, 503);
  const notApproved = () => privateResponse({ error: 'La recuperación no está disponible. Revisa tu RUT o solicita ayuda al administrador.' }, 409);

  try {
    if (body.action === 'enroll') {
      const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token || !hash) return privateResponse({ error: 'Sesión no válida.' }, 401);
      const caller = createClient(supabaseUrl, publicKey, {
        global: { headers: { Authorization: 'Bearer ' + token } },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data: identity, error: identityError } = await caller.auth.getUser(token);
      if (identityError || !identity.user) return privateResponse({ error: 'Sesión no válida.' }, 401);
      const { data: allowed } = await caller.rpc('session_access_allowed');
      if (allowed !== true || identity.user.email !== internalEmail(normalizeRut(body.rut))) {
        return privateResponse({ error: 'Acceso no habilitado.' }, 403);
      }
      // An expired enrollment cannot start a reset, but can finish one already approved.
      const { error } = await admin.from('password_recovery_devices').upsert({
        user_id: identity.user.id, proof_hash: hash, expires_at: new Date(Date.now() + 180 * 86_400_000).toISOString(),
      });
      if (error) throw error;
      return privateResponse({ ok: true });
    }

    if (body.action === 'status') {
      if (!validReceipt(body.receipt)) return privateResponse({ approved: false });
      const { data, error } = await admin.from('password_reset_requests')
        .select('user_id,device_proof_hash,approved_at').eq('notice_id', body.receipt).eq('status', 'resolved')
        .is('consumed_at', null).not('approved_at', 'is', null).maybeSingle();
      if (error) throw error;
      const automatic = Boolean(data?.device_proof_hash);
      const approved = Boolean(data && (automatic
        ? hash === data.device_proof_hash && await isRecoveryDevice(admin, data.user_id, hash, { alreadyApproved: true })
        : data.approved_at >= assistedApprovalCutoff()));
      return privateResponse({ approved, automatic: approved && automatic });
    }

    if (body.action === 'recover') {
      const rut = normalizeRut(body.rut);
      const password = body.password;
      if (!strongPassword(password)) {
        return privateResponse({ error: 'Usa al menos 8 caracteres, con mayúscula, minúscula y número, hasta 72 bytes.' }, 400);
      }
      if (!hash || !validReceipt(body.receipt) || !isValidRut(rut)) return notApproved();
      const { data: target, error: targetError } = await admin.from('profiles').select('id')
        .eq('rut', rut).eq('active', true).eq('employment_status', 'active').maybeSingle();
      if (targetError) throw targetError;
      if (!target || !await isRecoveryDevice(admin, target.id, hash, { alreadyApproved: true })) return notApproved();
      const claimedAt = new Date().toISOString();
      const { data: claim, error: claimError } = await admin.from('password_reset_requests')
        .update({ consumed_at: claimedAt })
        .eq('user_id', target.id).eq('notice_id', body.receipt).eq('device_proof_hash', hash)
        .eq('status', 'resolved').is('consumed_at', null).not('approved_at', 'is', null)
        .select('id').maybeSingle();
      if (claimError) throw claimError;
      if (!claim) return notApproved();

      const recovery = createClient(supabaseUrl, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      let recoverySession = false;
      let changed = false;
      let uncertain = false;
      try {
        const email = internalEmail(rut);
        const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'recovery', email });
        if (linkError || link.user?.id !== target.id || !link.properties?.hashed_token) return unavailable();
        const { data: verified, error: verifyError } = await recovery.auth.verifyOtp({
          type: 'recovery', token_hash: link.properties.hashed_token,
        });
        recoverySession = Boolean(verified.session);
        if (verifyError || !recoverySession || verified.user?.id !== target.id) return unavailable();
        const { data: allowed } = await recovery.rpc('session_access_allowed');
        if (allowed !== true) return notApproved();
        uncertain = true;
        const { error: updateError } = await recovery.auth.updateUser({ password });
        uncertain = false;
        if (updateError) return privateResponse({ error: 'No se pudo guardar la contraseña. Escoge otra e inténtalo nuevamente.' }, 409);
        changed = true;
        await Promise.all([
          admin.from('profiles').update({ must_change_password: false }).eq('id', target.id),
          admin.from('password_recovery_devices').delete().eq('user_id', target.id),
          admin.from('password_reset_requests').update({ consumed_at: claimedAt })
            .eq('user_id', target.id).eq('status', 'resolved').is('consumed_at', null)
            .not('device_proof_hash', 'is', null),
        ]);
        return privateResponse({ ok: true });
      } finally {
        if (recoverySession) {
          await recovery.auth.signOut({ scope: changed || uncertain ? 'global' : 'local' }).catch(() => undefined);
        }
        if (!changed && !uncertain) {
          await admin.from('password_reset_requests').update({ consumed_at: null })
            .eq('id', claim.id).eq('consumed_at', claimedAt);
        }
      }
    }
    if (body.action !== undefined && body.action !== 'request') {
      return privateResponse({ error: 'Acción no válida.' }, 400);
    }

    const receipt = crypto.randomUUID();
    const requested = (noticeId = receipt) => privateResponse({ ok: true, message: genericMessage, receipt: noticeId });
    const rut = normalizeRut(body.rut);
    if (!isValidRut(rut)) return requested();
    const { data: profile, error: profileError } = await admin.from('profiles').select('id')
      .eq('rut', rut).eq('active', true).eq('employment_status', 'active').maybeSingle();
    if (profileError) return privateResponse({ error: 'Servicio no disponible.' }, 503);
    if (!profile) return requested();

    if (hash && await isRecoveryDevice(admin, profile.id, hash, { alreadyApproved: true })) {
      const { data: approved, error: approvedError } = await admin.from('password_reset_requests')
        .select('notice_id').eq('user_id', profile.id).eq('status', 'resolved').eq('device_proof_hash', hash)
        .is('consumed_at', null).not('approved_at', 'is', null)
        .order('approved_at', { ascending: false }).limit(1).maybeSingle();
      if (approvedError) throw approvedError;
      if (approved?.notice_id) return requested(approved.notice_id);
    }
    const trustedHash = await isRecoveryDevice(admin, profile.id, hash) ? hash : null;

    const { data: pending, error: pendingError } = await admin
      .from('password_reset_requests')
      .select('id,request_count,last_requested_at,notice_id,device_proof_hash,handled_at')
      .eq('user_id', profile.id)
      .eq('status', 'pending')
      .maybeSingle();
    if (pendingError) return privateResponse({ error: 'Servicio no disponible.' }, 503);
    const now = new Date();
    if (pending) {
      if (trustedHash && pending.device_proof_hash === trustedHash && pending.notice_id) return requested(pending.notice_id);
      if (trustedHash && !pending.device_proof_hash && !pending.handled_at) {
        const { data, error } = await admin.from('password_reset_requests').update({
          notice_id: receipt, device_proof_hash: trustedHash, last_requested_at: now.toISOString(),
        }).eq('id', pending.id).eq('status', 'pending').is('device_proof_hash', null).is('handled_at', null)
          .select('id').maybeSingle();
        if (error) throw error;
        if (data) return requested();
      }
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

    const { error } = await admin.from('password_reset_requests').insert({
      user_id: profile.id, notice_id: receipt, device_proof_hash: trustedHash,
    });
    if (error && error.code !== '23505') return privateResponse({ error: 'Servicio no disponible.' }, 503);
    return requested();
  } catch {
    return unavailable();
  }
});
