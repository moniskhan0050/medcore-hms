import { withSentryConfig } from '@sentry/nextjs';
import type { NextConfig } from 'next';
import path from 'node:path';

const api = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';

const nextConfig: NextConfig = {
  // Standalone bundles are built inside the Linux Docker image (Windows needs symlink rights for them).
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // Lint runs once from the monorepo root (`pnpm lint`) with the shared flat config.
  eslint: { ignoreDuringBuilds: true },
  reactStrictMode: true,
  poweredByHeader: false,
  // Socket.IO polls `/socket.io/?EIO=…`; the default trailing-slash redirect would break it.
  skipTrailingSlashRedirect: true,
  // Same-origin API in dev (nginx does the same routing in production), so auth cookies stay SameSite=Strict.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      // An empty `:path*` drops the trailing slash, and engine.io only answers on `/socket.io/` (404 otherwise).
      { source: '/socket.io/', destination: `${api}/socket.io/` },
      { source: '/socket.io/:path*', destination: `${api}/socket.io/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, { silent: true, telemetry: false, sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN } })
  : nextConfig;
