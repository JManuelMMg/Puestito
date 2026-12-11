import { configHeader } from '@/utils/constants';
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },

  async headers() {
    return configHeader;
  },
  async redirects() {
    return [
      // Flujo unificado: /mercados es la portada; el catálogo sigue en
      // /productos, /producto/[id], /cart, /checkout y /cuenta.
      { source: "/", destination: "/mercados", permanent: false },
      // Rutas heredadas del storefront anterior → equivalentes Puestito.
      { source: "/account/:path*", destination: "/cuenta", permanent: false },
      { source: "/customer/login", destination: "/ingresar", permanent: false },
      { source: "/customer/register", destination: "/registrarse", permanent: false },
      { source: "/customer/forget-password", destination: "/ingresar", permanent: false },
      { source: "/customer/:path*", destination: "/ingresar", permanent: false },
      { source: "/product/:path*", destination: "/productos", permanent: false },
      { source: "/categories", destination: "/categorias", permanent: false },
      { source: "/categories/:path*", destination: "/categorias", permanent: false },
      { source: "/compare", destination: "/productos", permanent: false },
      { source: "/compare/:path*", destination: "/productos", permanent: false },
      { source: "/search/:collection", destination: "/search", permanent: false },
      { source: "/success", destination: "/cuenta", permanent: false },
    ];
  },
  compress: true,
  experimental: {
    useCache: true,
    optimizePackageImports: [
      "@heroui/react",
      "framer-motion",
      "lucide-react",
    ],
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
};

export default nextConfig;
