/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  async rewrites() {
    return [{
      source: '/glowbuds/metadata/:id(\\d+)',
      destination: '/glowbuds/metadata/:id.json',
    }]
  },
  async headers() {
    return [{
      source: '/glowbuds/:path*',
      headers: [
        { key: 'Access-Control-Allow-Origin', value: '*' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    }, {
      source: '/glowbuds/model-:hash.js',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }, {
      source: '/deabstractor/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'" },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }]
  },
  ...(process.env.NEXT_OUTPUT_EXPORT === '1' ? { output: 'export' } : {}),
}

export default nextConfig
