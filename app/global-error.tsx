'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/sentry-client';

// Catches errors thrown in the root layout, which app/error.tsx cannot.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#100b1c', color: '#fcf8ff', fontFamily: 'system-ui, -apple-system, sans-serif', padding: 16 }}>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>Something went wrong</h1>
          <p style={{ color: '#c7bad8', marginBottom: 24 }}>Please try again. If it keeps happening, reload the page.</p>
          <button onClick={reset} style={{ padding: '10px 20px', borderRadius: 10, border: 0, background: '#d0a7ff', color: '#220d37', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
