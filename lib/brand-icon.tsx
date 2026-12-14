// The Text Wingman mark for generated images (favicon, home-screen icons,
// link previews): a violet tile with a dark paper plane, matching the homepage
// header. Written with inline styles only so it renders inside ImageResponse.
export const BRAND = {
  ink: '#100b1c',
  panel: '#1d152e',
  line: '#483557',
  cream: '#fcf8ff',
  sage: '#c7bad8',
  violet: '#d0a7ff',
  violetInk: '#200932',
} as const;

/** `radius` is 0 for icons the platform masks itself (iOS, maskable PWA icons). */
export function BrandIcon({ size, radius = 0, glyph = 0.56 }: { size: number; radius?: number; glyph?: number }) {
  const plane = Math.round(size * glyph);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: BRAND.violet,
        borderRadius: radius,
      }}
    >
      <svg width={plane} height={plane} viewBox="0 0 24 24" fill="none" stroke={BRAND.violetInk} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="m22 2-7 20-4-9-9-4Z" />
        <path d="M22 2 11 13" />
      </svg>
    </div>
  );
}
