import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequestIdentity } from './request-identity';
import { replyUsageCutoff } from './usage-limits';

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

export type UsageStats = {
  count: number;
  oldestAt: Date | null;
};

export async function getUsageStats(db: SupabaseClient, request: Request, userId: string | null): Promise<UsageStats> {
  const cutoff = replyUsageCutoff();
  const { fingerprint, visitorId, ip } = getRequestIdentity(request);
  
  let query = db.from('usage_logs')
    .select('created_at')
    .eq('action', 'generate_reply')
    .gte('created_at', cutoff)
    .order('created_at', { ascending: true });
  
  if (userId) {
    query = query.eq('user_id', userId);
  } else {
    const identityFilter = fingerprint || visitorId;
    if (identityFilter) {
      query = query.eq('fingerprint', identityFilter);
    } else if (ip) {
      query = query.eq('ip_address', ip);
    } else {
      return { count: 0, oldestAt: null };
    }
  }
  
  const { data, error } = await query;
  if (error) throw new Error('Unable to check usage stats');
  
  const count = data?.length ?? 0;
  const oldestAt = data && data.length > 0 ? new Date(data[0].created_at) : null;
  
  return { count, oldestAt };
}

export const exhausted = { error: 'Usage limit reached', message: "You've used today's 3 free replies." };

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
