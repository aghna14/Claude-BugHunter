import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Headers applied to every response. HSTS and upgrade-insecure-requests only
// make sense when served over TLS, so they are added in production only.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      // Next.js ships inline bootstrap scripts; without a nonce pipeline we
      // must allow 'unsafe-inline' here. 'unsafe-eval' is only needed by the
      // dev overlay/HMR.
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "connect-src 'self' ws: wss:",
      ...(isProd ? ["upgrade-insecure-requests"] : []),
    ].join("; "),
  },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@react-pdf/renderer", "qrcode", "sharp", "playwright"],
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns"],
    // External scan result uploads (e.g. an Acunetix PDF) go through a Server
    // Action as multipart/form-data. The default 1 MB body cap is too small for
    // report PDFs, so raise it above EXTERNAL_SCAN_MAX_BYTES (15 MB) with room
    // for multipart overhead.
    serverActions: {
      bodySizeLimit: "16mb",
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
