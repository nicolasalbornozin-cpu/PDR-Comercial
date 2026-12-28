import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.112.3';

export const assistedApprovalCutoff = () => new Date(Date.now() - 30 * 60 * 1000).toISOString();

export async function proofHash(proof: unknown): Promise<string | null> {
  if (typeof proof !== 'string' || !/^[0-9a-f]{64}$/.test(proof)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function isRecoveryDevice(
  admin: SupabaseClient,
  userId: string,
  hash: string | null,
  { alreadyApproved = false } = {},
) {
  if (!hash) return false;
  let query = admin.from('password_recovery_devices').select('user_id')
    .eq('user_id', userId).eq('proof_hash', hash);
  if (!alreadyApproved) query = query.gt('expires_at', new Date().toISOString());
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
