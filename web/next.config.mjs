import { execSync } from "node:child_process";

function commit() {
  // Dans Docker, il n'y a pas de dépôt git : la version vient de l'argument de build.
  if (process.env.POKKO_COMMIT) return process.env.POKKO_COMMIT;
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "dev";
  }
}

// La cage où s'écrivent les pages et les mini-apps des Poks (public/mini-app.html). Leur code est hostile : rien n'en sort.
const CAGE = [
  "sandbox allow-scripts", // jamais à notre adresse, même ouverte à la main
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  // Pas de media-src : Safari lirait une playlist « data: » dont les morceaux viennent d'Internet.
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
  "webrtc 'block'", // aucun navigateur ne le suit encore (Chrome le dit dans la console) : la page s'en charge
  "require-trusted-types-for 'script'",
  "trusted-types default",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  env: { NEXT_PUBLIC_COMMIT: commit() },
  // Aucun autre site ne peut afficher l'app dans un cadre (faux boutons par-dessus), ni apprendre d'où l'on vient.
  // Aucun cadre vers l'extérieur : une page écrite par un Pok (public/mini-app.html) ne peut pas emmener ses données ailleurs.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    },
    {
      source: "/mini-app.html",
      headers: [
        { key: "Content-Security-Policy", value: CAGE },
        // Chrome : aucune connexion ailleurs que chez nous (pour location.reload()). Sans lui, une redirection contacte l'adresse avant d'être bloquée.
        { key: "Connection-Allowlist", value: "(response-origin)" },
        { key: "X-DNS-Prefetch-Control", value: "off" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
  poweredByHeader: false,
  // Serveur autonome (.next/standalone) : l'image Docker n'embarque que les fichiers utiles.
  output: "standalone",
  // Playwright lit des fichiers que l'analyse des imports ne voit pas : on embarque tout le paquet.
  outputFileTracingIncludes: { "/*": ["./node_modules/playwright-core/**/*"] },
  // Chargés tels quels : ssh2 a un module natif, les autres n'aiment pas être empaquetés.
  serverExternalPackages: ["ssh2", "imapflow", "nodemailer", "undici"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
