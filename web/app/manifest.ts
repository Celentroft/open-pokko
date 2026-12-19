export default function manifest() {
  return {
    name: "Open-Pokko",
    short_name: "Open-Pokko",
    description: "A crew of Poks, your self-hosted AI agents.",
    lang: "en",
    start_url: "/",
    display: "standalone",
    background_color: "#0B0B0D",
    theme_color: "#0B0B0D",
    // « Partager » depuis une autre app (Android, app installée) : reçu par public/sw.js.
    share_target: {
      action: "/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [
          {
            name: "files",
            accept: [
              "image/*", "text/*", "application/pdf", "application/json",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              "application/vnd.openxmlformats-officedocument.presentationml.presentation",
              "application/vnd.oasis.opendocument.text",
              ".pdf", ".docx", ".pptx", ".odt", ".txt", ".md", ".csv",
            ],
          },
        ],
      },
    },
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
