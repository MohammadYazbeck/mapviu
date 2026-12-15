import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/broker",
    name: "MAPIVU",
    short_name: "MAPIVU",
    description: "Real estate workspace for brokers",
    start_url: "/broker",
    scope: "/",
    display: "standalone",
    background_color: "#F7F9F8",
    theme_color: "#00665C",
    icons: [
      { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
