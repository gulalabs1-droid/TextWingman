/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    // `domains` is deprecated in Next 14 — use remotePatterns
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
    ],
    formats: ['image/avif', 'image/webp'],
  },
  // Production optimizations
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async redirects() {
    // Only public entry points. Keep existing auth callbacks and API traffic intact.
    return ['', 'tiktok', 'instagram', 'youtube', 'try', 'pricing', 'features', 'guides'].map(path => ({
      source: '/' + path,
      has: [{ type: 'host', value: 'gula-agents2\\.vercel\\.app' }],
      destination: 'https://textwingman.app/' + path,
      permanent: false,
    }));
  },
  // Security headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'origin'
          },
          {
            // Enforce HTTPS for 2 years, include subdomains
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            // Lock down powerful browser features. The microphone is allowed on our own
            // pages only, for dictation in Coach.
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(), interest-cohort=()'
          }
        ]
      }
    ];
  }
};

module.exports = nextConfig;
