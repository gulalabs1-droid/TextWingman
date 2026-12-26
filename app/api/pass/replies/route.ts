import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getUserTier, hasPro } from '@/lib/entitlements';
import { previewCookie, unseal } from '@/lib/preview-envelope';

export async function POST(req:NextRequest) {
  const value = req.cookies.get(previewCookie)?.value;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value || !secret) return new Response(null,{status:404});
  const {data:{user}} = await (await createClient()).auth.getUser();
  const preview = unseal(value,secret,user?.id ?? null);
  if (!preview) return new Response(null,{status:404});
  const id = req.headers.get('x-preview-alternative');
  if (id) {
    if (id !== preview.id || preview.count !== 1) return new Response(null,{status:404});
    // Replays return the same second option; the third never leaves the server in plaintext.
    return NextResponse.json({alternative:preview.drafts[1]},{headers:{'Cache-Control':'no-store'}});
  }
  if (!user?.email || !hasPro((await getUserTier(user.id,user.email,user.app_metadata)).tier))
    return new Response(null,{status:403});
  return NextResponse.json({replies:preview.drafts},{headers:{'Cache-Control':'no-store'}});
}
