import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Auditoría A5: no anunciar el framework y cabeceras de seguridad básicas en todas las rutas.
  poweredByHeader: false,
  headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
  outputFileTracingIncludes: {
    "/*": ["./ml/artifacts/**/*", "./config/**/*", "./docs/**/*", "./data/**/*"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
