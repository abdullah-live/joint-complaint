import type { NextConfig } from 'next';

// The Content-Security-Policy needs a per-request nonce, so it is set in src/proxy.ts.
const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // Turns off the public image service of Next.js, which this app does not use.
  images: { unoptimized: true },
  serverExternalPackages: ['mongodb'],
  // Next.js keeps request bodies in memory for the paths that src/proxy.ts handles, by default up to
  // 10 MB each. None of these paths needs a body. Forms go to /api/, which has its own limits.
  experimental: { proxyClientMaxBodySize: '16kb' },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      ...['/c/:path*', '/admin/:path*', '/withdraw', '/api/:path*'].map((source) => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      })),
    ];
  },
};

export default config;
