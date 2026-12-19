/**
 * App Store Server Notifications V2 Webhook
 * Handles subscription lifecycle events from Apple
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Product ID to tier mapping
const PRODUCT_TIERS: Record<string, { tier: 'pro'; durationDays: number | null }> = {
  'app.textwingman.pass7': { tier: 'pro', durationDays: 7 },
  'app.textwingman.pro.monthly': { tier: 'pro', durationDays: null },
  'app.textwingman.pro.annual': { tier: 'pro', durationDays: null },
};

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

interface NotificationPayload {
  notificationType: string;
  subtype?: string;
  data: {
    signedTransactionInfo?: string;
    signedRenewalInfo?: string;
    environment: 'Production' | 'Sandbox';
    appAppleId?: number;
    bundleId?: string;
  };
}

function decodeJWS(jws: string): Record<string, unknown> | null {
  try {
    const parts = jws.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body?.signedPayload) {
      return NextResponse.json({ error: 'Missing signedPayload' }, { status: 400 });
    }

    // Decode the outer JWS (notification wrapper)
    const notification = decodeJWS(body.signedPayload) as NotificationPayload | null;
    if (!notification) {
      return NextResponse.json({ error: 'Invalid notification payload' }, { status: 400 });
    }

    console.log('Apple notification received:', notification.notificationType, notification.subtype);

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
    }

    // Decode transaction info
    const transactionInfo = notification.data.signedTransactionInfo
      ? decodeJWS(notification.data.signedTransactionInfo)
      : null;

    if (!transactionInfo) {
      // Some notifications don't have transaction info
      return NextResponse.json({ success: true });
    }

    const originalTransactionId = transactionInfo.originalTransactionId as string;
    const productId = transactionInfo.productId as string;
    const expiresDate = transactionInfo.expiresDate as number | undefined;

    // Find user by original transaction ID
    const { data: existingEntitlement } = await admin
      .from('entitlements')
      .select('user_id')
      .eq('source', 'apple')
      .contains('metadata', { original_transaction_id: originalTransactionId })
      .single();

    if (!existingEntitlement) {
      console.log('No user found for transaction:', originalTransactionId);
      return NextResponse.json({ success: true });
    }

    const userId = existingEntitlement.user_id;
    const productConfig = PRODUCT_TIERS[productId];

    switch (notification.notificationType) {
      case 'DID_RENEW':
      case 'SUBSCRIBED':
      case 'DID_CHANGE_RENEWAL_STATUS': {
        // Subscription renewed or started
        if (productConfig && expiresDate) {
          await admin.from('entitlements').upsert({
            user_id: userId,
            tier: productConfig.tier,
            source: 'apple',
            expires_at: new Date(expiresDate).toISOString(),
            updated_at: new Date().toISOString(),
            metadata: {
              original_transaction_id: originalTransactionId,
              product_id: productId,
              environment: notification.data.environment,
            },
          }, { onConflict: 'user_id' });
        }
        break;
      }

      case 'EXPIRED':
      case 'REVOKE': {
        // Subscription expired or was revoked - delete entitlement
        await admin
          .from('entitlements')
          .delete()
          .eq('user_id', userId)
          .eq('source', 'apple');
        break;
      }

      case 'DID_FAIL_TO_RENEW': {
        // Grace period - keep entitlement but maybe flag it
        console.log('Subscription renewal failed for user:', userId);
        break;
      }

      case 'REFUND': {
        // User got a refund - revoke access
        await admin
          .from('entitlements')
          .delete()
          .eq('user_id', userId)
          .eq('source', 'apple');
        break;
      }

      default:
        console.log('Unhandled notification type:', notification.notificationType);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Apple notification webhook error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
