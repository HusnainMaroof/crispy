import path from "node:path";
import type { NextConfig } from "next";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";
if (process.env.NODE_ENV === "production" && (!apiBase || /localhost|127\.0\.0\.1/i.test(apiBase))) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL must be the public API origin in production");
}

const nextConfig: NextConfig = {
  // The repo root has its own lockfile. Without this, Turbopack treats that
  // directory as the app root and next/font fails to resolve.
  turbopack: {
    root: path.join(__dirname),
  },
  experimental: {
    // Next 16 keeps a persistent Turbopack cache on disk in dev. Here it grew
    // to ~1 GB in .next/dev/cache and each flush took over a minute of heavy
    // disk and CPU on Windows, which crashed `next dev`. Off: a cold start
    // recompiles, but the machine stays responsive.
    turbopackFileSystemCacheForDev: false,
    // middleware.ts also runs on /api, and Next cuts request bodies there at
    // 10 MB by default. Admin uploads go up to 25 MB (PDF) and 50 MB (video).
    proxyClientMaxBodySize: "60mb",
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "**.cloudinary.com" },
      { protocol: "https", hostname: "www.zycocudi.us" },
    ],
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
    dangerouslyAllowSVG: false,
  },
  async headers() {
    const connectSrc = [
      "'self'",
      apiBase,
      "https://www.instagram.com",
      "https://www.tiktok.com",
      "https://api.postcodes.io",
      "https://nominatim.openstreetmap.org",
    ]
      .filter(Boolean)
      .join(" ");
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://www.instagram.com https://www.tiktok.com",
      "script-src-elem 'self' 'unsafe-inline' https://www.instagram.com https://www.tiktok.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.instagram.com https://*.cdninstagram.com https://*.tiktok.com https://images.unsplash.com https://res.cloudinary.com https://*.cloudinary.com https://www.zycocudi.us https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com",
      "media-src 'self' blob: https://*.tiktokcdn.com https://vid.cdn-website.com https://res.cloudinary.com https://*.cloudinary.com",
      "font-src 'self' data:",
      `connect-src ${connectSrc}`,
      "frame-src 'self' https://www.instagram.com https://www.tiktok.com",
      "object-src 'none'",
    ].join("; ");
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          // HTTPS only from the first visit on, for two years.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
      {
        // Static artwork in public/images. The names are fixed rather than
        // hashed, so a week instead of immutable lets a replaced file show up.
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        // Long-term browser cache for the next/image optimizer output.
        // Next.js already emits immutable cache in prod; this is a stable
        // backstop for intermediate CDNs/proxies.
        source: "/_next/image(.*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000, immutable" },
        ],
      },
    ];
  },
  async rewrites() {
    const target = apiBase || "http://127.0.0.1:4000";
    return {
      // afterFiles, not fallback: Next 16 never applies fallback rewrites here,
      // which left every store /api call 404ing into the not-found page.
      // The /api/admin prefix is excluded so its route handler still runs and
      // can forward the admin session cookie.
      afterFiles: [
        {
          source: "/api/:path((?!admin/).*)",
          destination: `${target}/api/:path`,
        },
      ],
    };
  },
};

export default nextConfig;
