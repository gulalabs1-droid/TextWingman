import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminSupabase } from '@/lib/admin';
import { enforceSecurityRateLimit } from '@/lib/security-rate-limit';
import { stripe } from '@/lib/stripe';
import { recoverGuestPass } from '@/lib/guest-pass';
import { readPass } from '@/lib/weekend-pass';

export async function POST(request:Request) {
  if (process.env.VERCEL_ENV !== 'production') return new Response(null,{status:403});
  try {
    const {data:{user}} = await (await createClient()).auth.getUser();
    if (!user?.email_confirmed_at || !user.email) return new Response(null,{status:401});
    const limited = await enforceSecurityRateLimit(request,'pass-claim',20,600);
    if (limited) return limited;
    const previous = user.app_metadata.weekend_session;
    if (previous && Number(user.app_metadata.weekend_until) > Date.now()) {
      const prior = await readPass(previous,user.id);
      if (prior.expires) return NextResponse.json({active:true});
      if (prior.session.status === 'open') return new Response(null,{status:409});
    }
    const pass = await recoverGuestPass(stripe,user);
    if (!pass) return NextResponse.json({active:false},{status:404});
    const {data,error} = await getAdminSupabase().auth.admin.updateUserById(user.id,{app_metadata:pass});
    if (error || data.user?.app_metadata.weekend_session !== pass.weekend_session)
      throw new Error('Pass persistence failed');
    return NextResponse.json({active:true});
  } catch {
    return NextResponse.json({error:'Could not confirm payment. Retry without paying again.'},{status:503});
  }
}
