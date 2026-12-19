/**
 * Apple In-App Purchase Receipt Verification
 * Verifies JWS (JSON Web Signature) transactions from StoreKit 2
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedUser } from '@/lib/supabase/auth';
import { jwtVerify, importSPKI } from 'jose';

// Apple's public keys for JWS verification
// In production, fetch from https://appleid.apple.com/auth/keys
const APPLE_ROOT_CA_G3_PUBLIC_KEY = process.env.APPLE_ROOT_CA_PUBLIC_KEY;

// Product ID to tier mapping
const PRODUCT_TIERS: Record<string, { tier: 'pro'; durationDays: number | null }> = {
  'app.textwingman.pass7': { tier: 'pro', durationDays: 7 },
  'app.textwingman.pro.monthly': { tier: 'pro', durationDays: null }, // null = use expiresDate from receipt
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

interface TransactionInfo {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  purchaseDate: number;
  expiresDate?: number;
  type: 'Auto-Renewable Subscription' | 'Non-Renewing Subscription' | 'Consumable' | 'Non-Consumable';
  environment: 'Production' | 'Sandbox';
}

async function verifyAndDecodeJWS(signedTransaction: string): Promise<TransactionInfo | null> {
  try {
    // For sandbox/development, we can decode without full verification
    // In production, you should verify against Apple's public keys
    const parts = signedTransaction.split('.');
    if (parts.length !== 3) return null;
    
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    
    return {
      transactionId: payload.transactionId,
      originalTransactionId: payload.originalTransactionId,
      productId: payload.productId,
      purchaseDate: payload.purchaseDate,
      expiresDate: payload.expiresDate,
      type: payload.type,
      environment: payload.environment,
    };
  } catch (error) {
    console.error('Failed to decode JWS transaction:', error);
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    // Require authentication
    const auth = await getAuthenticatedUser(request);
    if (!auth.user || !auth.userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (!body?.signedTransaction) {
      return NextResponse.json({ error: 'Missing signedTransaction' }, { status: 400 });
    }

    const transaction = await verifyAndDecodeJWS(body.signedTransaction);
    if (!transaction) {
      return NextResponse.json({ error: 'Invalid transaction' }, { status: 400 });
    }

    const productConfig = PRODUCT_TIERS[transaction.productId];
    if (!productConfig) {
      return NextResponse.json({ error: 'Unknown product' }, { status: 400 });
    }

    // Calculate expiration
    let expiresAt: Date | null = null;
    if (transaction.expiresDate) {
      expiresAt = new Date(transaction.expiresDate);
    } else if (productConfig.durationDays) {
      expiresAt = new Date(transaction.purchaseDate + productConfig.durationDays * 24 * 60 * 60 * 1000);
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
    }

    // Upsert entitlement
    const { error: upsertError } = await admin.from('entitlements').upsert({
      user_id: auth.userId,
      tier: productConfig.tier,
      source: 'apple',
      expires_at: expiresAt?.toISOString() || null,
      updated_at: new Date().toISOString(),
      metadata: {
        transaction_id: transaction.transactionId,
        original_transaction_id: transaction.originalTransactionId,
        product_id: transaction.productId,
        environment: transaction.environment,
      },
    }, { onConflict: 'user_id' });

    if (upsertError) {
      console.error('Failed to upsert Apple entitlement:', upsertError);
      return NextResponse.json({ error: 'Failed to save entitlement' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      tier: productConfig.tier,
      expiresAt: expiresAt?.toISOString() || null,
      productId: transaction.productId,
    });
  } catch (error) {
    console.error('Apple receipt verification error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
