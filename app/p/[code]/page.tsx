'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function PartnerPromoPage() {
  const params = useParams();
  const router = useRouter();
  const code = typeof params.code === 'string' ? params.code.toUpperCase() : '';

  useEffect(() => {
    if (!code || !/^[A-Z0-9]{3,20}$/.test(code)) {
      router.replace('/');
      return;
    }
    
    try {
      localStorage.setItem('tw_promo', code);
    } catch {}
    
    router.replace(`/?src=partner_${code.toLowerCase()}`);
  }, [code, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0e0c11] text-white">
      <p className="text-sm text-white/60">Redirecting...</p>
    </div>
  );
}
