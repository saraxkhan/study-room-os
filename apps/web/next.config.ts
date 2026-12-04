import type { NextConfig } from 'next';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://*.supabase.co';
const supabaseOrigin = supabaseUrl.startsWith('http')
  ? new URL(supabaseUrl).origin
  : 'https://*.supabase.co';
const supabaseWs = supabaseOrigin.replace(/^http/, 'ws');

const collabUrl = process.env.NEXT_PUBLIC_COLLAB_WS_URL || 'ws://localhost:1234';
const collabOrigin =
  collabUrl.startsWith('ws') || collabUrl.startsWith('http')
    ? new URL(collabUrl).origin
    : 'ws://localhost:1234';

const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL || '';
const livekitOrigin =
  livekitUrl.startsWith('ws') || livekitUrl.startsWith('http') ? new URL(livekitUrl).origin : '';
const livekitHttps = livekitOrigin ? livekitOrigin.replace(/^ws/, 'http') : '';

const connectSrc = [
  "'self'",
  supabaseOrigin,
  supabaseWs,
  collabOrigin,
  'https://*.supabase.co',
  'wss://*.supabase.co',
  ...(livekitOrigin
    ? [livekitOrigin, livekitHttps]
    : ['wss://*.livekit.cloud', 'https://*.livekit.cloud']),
].join(' ');

const cspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  `connect-src ${connectSrc}`,
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['tldraw'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspDirectives },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
