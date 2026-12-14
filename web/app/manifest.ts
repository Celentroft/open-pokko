export default function manifest() {
  return {
    name: "Open-Pokko",
    short_name: "Open-Pokko",
    description: "Une bande de Poks, tes agents IA à héberger toi-même.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#0B0B0D",
    theme_color: "#0B0B0D",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
