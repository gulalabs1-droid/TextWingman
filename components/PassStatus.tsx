'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export function usePassStatus(userId?: string) {
  const [status, setStatus] = useState<{ id: string; end?: string; failed?: boolean }>();
  useEffect(() => {
    if (!userId) return;
    const id = userId;
    let active = true;
    let timer: number | undefined;
    async function check() {
      try {
        const response = await fetch('/api/usage', { cache: 'no-store' });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!active) return;
        if (typeof data.isPro !== 'boolean' || (data.passExpires && data.userId !== id)) throw new Error();
        setStatus({ id, end: data.passExpires });
        if (data.passExpires) timer = window.setTimeout(check, Math.max(1000, Date.parse(data.passExpires) - Date.now() + 500));
      } catch {
        if (active) setStatus({ id, failed: true });
      }
    }
    void check();
    return () => { active = false; window.clearTimeout(timer); };
  }, [userId]);
  return status?.id === userId ? status : undefined;
}

export function PassStatus({ status }: { status: ReturnType<typeof usePassStatus> }) {
  return <section role="status" className="rounded-2xl border border-brand/30 bg-brand/10 p-5 text-sm text-white">
    {status?.end ? <>
      <h2 className="text-lg font-black text-brand">Weekend Pass</h2>
      <p className="my-2">Pro until <time dateTime={status.end}>{new Date(status.end).toLocaleString()}</time> (local time). No renewal.</p>
      <Link className="font-bold underline" href="/app">Open Coach</Link>
    </> : status?.failed ? 'Could not verify access. Refresh before purchasing.' : 'Checking access…'}
  </section>;
}
