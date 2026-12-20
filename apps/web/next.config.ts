import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Geliştirme sırasında QA betiği (`scripts/panel-shot.mjs`) sayfayı
  // 127.0.0.1 üzerinden açar. Next.js dev sunucusu farklı origin'den gelen
  // istekleri reddettiği için bu origin'i açıkça izinli listeye ekliyoruz.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // Sol alttaki Next.js geliştirme rozeti kenar çubuğu alt bilgisini kapatmasın.
  devIndicators: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
