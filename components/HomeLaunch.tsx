'use client';

import { useState } from 'react';
import { track } from '@/lib/analytics';

export function IPhoneSignup() {
  const [status, setStatus] = useState<'idle' | 'joining' | 'done' | 'error'>('idle');
  if (status === 'done') return <p role="status">You’re on the list. Watch your inbox for iPhone updates.</p>;
  return <form className="mb-3" onSubmit={async event => {
    event.preventDefault();
    if (status === 'joining') return;
    const email = new FormData(event.currentTarget).get('email');
    setStatus('joining');
    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ref: 'iphone_home' }),
      });
      if (!response.ok || !(await response.json()).success) throw new Error();
    } catch {
      setStatus('error');
      return;
    }
    setStatus('done');
    track('iphone_waitlist_joined', { source: 'homepage' });
  }}>
    <label htmlFor="iphone-email" className="block mb-2 font-semibold">Email me about iPhone early access</label>
    <div className="flex flex-wrap gap-2">
      <input id="iphone-email" className="flex-1 min-w-0 w-full basis-52 rounded-xl bg-black/30 border border-white/30 px-3 py-3 text-base text-white" type="email" autoComplete="email" name="email" placeholder="you@example.com" maxLength={254} required readOnly={status === 'joining'} />
      <button type="submit" disabled={status === 'joining'} className="rounded-xl px-5 py-3 font-bold bg-[#d0a7ff] text-[#200932] hover:bg-[#ebd6ff]">{status === 'joining' ? 'Joining…' : 'Join the list'}</button>
    </div>
    {status === 'error' && <p role="alert">We couldn’t confirm your signup. Check your email address and try again.</p>}
  </form>;
}

const films = [
  ['Thursday', 'Thursday at Seven', 'His match asks if he’s ever going to ask her out.'],
  ['Cool', 'Playing It Cool', 'She thinks he’s not interested. He’s scared to say how much he is.'],
  ['Scarf', 'Yellow Scarf', 'A first date almost ends at the door.'],
];

export function StoryFilms() {
  return <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-3">
    {films.map(([id, title, description]) => (
      <figure key={id} className="w-full max-w-72 mx-auto">
        <video controls playsInline preload="none" aria-label={title} poster={'/films/' + id + '.jpg'}
          className="w-full aspect-[9/16] rounded-2xl border border-white/15"
          src={'/films/' + id + '.mp4'} onPlay={event => {
            const current = event.currentTarget;
            current.closest('figure')?.parentElement?.querySelectorAll('video').forEach(video => {
              if (video !== current) video.pause();
            });
            track('home_film_play', { video_id: id });
          }} onEnded={() => track('home_film_end', { video_id: id })} />
        <figcaption className="mt-3"><strong>{title}</strong><p className="text-sm text-white/70">{description}</p></figcaption>
      </figure>
    ))}
  </div>;
}
