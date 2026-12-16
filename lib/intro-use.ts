import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequestIdentity } from './request-identity';

// A stable primary key lets Postgres arbitrate concurrent claims across both generators.
// Never use an analytics override or a shared IP alone as the guest identity.
export function introKeys(request: Request, userId: string | null) {
  const { visitorId, fingerprint } = getRequestIdentity(request);
  const key = (scope: string) => {
    const h = createHash('sha256').update('tw:intro:v1:' + scope).digest('hex');
    return [h.slice(0,8), h.slice(8,12), '8' + h.slice(13,16), 'a' + h.slice(17,20), h.slice(20,32)].join('-');
  };
  const guest = key('browser:' + (visitorId || fingerprint));
  return userId ? [key('account:' + userId), guest] : [guest];
}

export async function introUsed(db: SupabaseClient, request: Request, userId: string | null) {
  const { data, error } = await db.from('usage_logs').select('id').in('id', introKeys(request, userId)).limit(1);
  if (error || !data) throw new Error('Unable to check introductory use');
  return data.length > 0;
}

export const exhausted = { error: 'Usage limit reached', message: 'Your one free preview is complete. Keep going with a $3.99 Weekend Pass or Pro.' };

export async function reserveIntro(db: SupabaseClient, request: Request, userId: string | null, metadata: object) {
  const { ip, userAgent, fingerprint } = getRequestIdentity(request);
  const [id, guest] = introKeys(request, userId);
  const row = { id, ip_address: ip, user_agent: userAgent, fingerprint, user_id: userId,
    action: 'generate_reply', metadata: { ...metadata, outcome: 'pending' } };
  // A separate non-generation marker prevents a second use after signing out.
  const rows = guest ? [row, { ...row, id: guest, action: 'intro_claim' }] : [row];
  const { error } = await db.from('usage_logs').insert(rows);
  if (error?.code === '23505') return null;
  if (error) throw new Error('Unable to reserve introductory use');
  return id;
}

export async function releaseIntro(db: SupabaseClient, request: Request, userId: string | null) {
  const { error } = await db.from('usage_logs').delete().in('id', introKeys(request, userId)).eq('metadata->>outcome', 'pending');
  if (error) console.error('Could not release incomplete preview', error.code);
}
