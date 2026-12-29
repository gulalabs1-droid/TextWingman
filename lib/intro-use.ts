import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequestIdentity } from './request-identity';
import { FREE_REPLY_LIMIT, replyUsageCutoff } from './usage-limits';

// A stable primary key lets Postgres arbitrate concurrent claims across both generators.
// Never use an analytics override or a shared IP alone as the guest identity.
export function introKeys(request: Request, userId: string | null, slot = 0) {
  const { visitorId, fingerprint } = getRequestIdentity(request);
  const key = (scope: string) => {
    const h = createHash('sha256').update('tw:intro:v1:' + scope + (slot ? ':' + slot : '')).digest('hex');
    return [h.slice(0,8), h.slice(8,12), '8' + h.slice(13,16), 'a' + h.slice(17,20), h.slice(20,32)].join('-');
  };
  const guest = key('browser:' + (visitorId || fingerprint));
  return userId ? [key('account:' + userId), guest] : [guest];
}


export const exhausted = { error: 'Usage limit reached', message: "You've used today's 3 free replies." };

async function slots(db: SupabaseClient, req: Request, uid: string | null) {
  const groups = introKeys(req, uid).map((_, i) =>
    Array.from({length: FREE_REPLY_LIMIT}, (_, n) => introKeys(req, uid, n)[i]));
  const {data,error} = await db.from('usage_logs').select('id,created_at').in('id',groups.flat());
  if (error || !data) throw new Error('Could not read reply usage');
  const cutoff = replyUsageCutoff();
  const active = new Map<string,Date>();
  const stale: string[] = [];
  for (const row of data) {
    const date = new Date(row.created_at);
    if (date.toISOString() <= cutoff) stale.push(row.id);
    else active.set(row.id,date);
  }
  return {groups,active,stale,cutoff};
}

export async function getUsageStats(db: SupabaseClient, req: Request, uid: string | null) {
  const {groups,active} = await slots(db,req,uid);
  // Both account and browser must have room. A signed-in reply occupies one slot in each.
  const counts = groups.map(keys => keys.flatMap(k => active.get(k) ?? []).sort((a,b)=>+a-+b));
  const fullest = counts.sort((a,b)=>b.length-a.length || +(b[0] ?? 0)-+(a[0] ?? 0))[0];
  return {count:fullest.length, oldestAt:fullest[0] ?? null};
}

export async function reserveIntro(db: SupabaseClient, request: Request, userId: string | null, metadata: object) {
  const {ip,userAgent,fingerprint} = getRequestIdentity(request);
  for (let attempt=0; attempt<FREE_REPLY_LIMIT*2; attempt++) {
    const {groups,active,stale,cutoff} = await slots(db,request,userId);
    const ids = groups.map(keys => keys.find(k => !active.has(k)));
    if (ids.some(id => !id)) return null;
    // Preserve expired analytics rows. The cutoff protects a concurrent new reservation.
    for (const key of stale) {
      const {error} = await db.from('usage_logs').update({id:randomUUID()}).eq('id',key).lte('created_at',cutoff);
      if (error) throw new Error('Could not recycle expired slot');
    }
    const claim = randomUUID();
    const rows = ids.map((id,i)=>({id, ip_address:ip, user_agent:userAgent, fingerprint, user_id:userId,
      action:i ? 'intro_claim' : 'generate_reply', metadata:{...metadata,outcome:'pending',claim}}));
    const {error} = await db.from('usage_logs').insert(rows);
    if (!error) return {id:ids[0]!,claim,ids:ids as string[]};
    if (error.code !== '23505') throw new Error('Could not reserve free reply');
  }
  throw new Error('Reply reservation busy');
}

export type Reservation = NonNullable<Awaited<ReturnType<typeof reserveIntro>>>;
export async function releaseIntro(db: SupabaseClient, reservation: Reservation) {
  const {error} = await db.from('usage_logs').delete().in('id',reservation.ids)
    .eq('metadata->>claim',reservation.claim).eq('metadata->>outcome','pending');
  if (error) console.error('Could not release failed generation',error.code);
}
