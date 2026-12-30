import { requireAdmin } from '@/lib/admin';
import { stripe } from '@/lib/stripe';
import { passSales } from '@/lib/pass-sales';
import type Stripe from 'stripe';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await requireAdmin()).isAdmin) return Response.json({}, { status: 401 });
  try {
    if (!process.env.STRIPE_SECRET_KEY?.includes('_live_')) throw new Error('Not live');
    const sessions: Stripe.Checkout.Session[] = [];
    const since = Math.floor(Date.now() / 1000) - 14 * 86400;
    let scanned = 0;
    for await (const session of stripe.checkout.sessions.list({
      created: { gte: since }, limit: 50, expand: ['data.payment_intent.latest_charge', 'data.line_items'],
    })) {
      if (++scanned > 500) throw new Error('Incomplete report');
      if (session.metadata?.product === 'weekend' || session.metadata?.product === 'pass7') sessions.push(session);
    }
    return Response.json({ ...passSales(sessions, 'pass7'), legacy: passSales(sessions, 'weekend') },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'Stripe report unavailable' }, { status: 503 });
  }
}
