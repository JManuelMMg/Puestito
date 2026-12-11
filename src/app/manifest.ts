import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Puestito — El poder de tu negocio",
    short_name: "Puestito",
    description: "Punto de venta inteligente con CoDi para mercados populares de México.",
    start_url: "/puesto",
    display: "standalone",
    background_color: "#FFF9ED",
    theme_color: "#159B67",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
