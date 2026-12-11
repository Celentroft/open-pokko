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

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  env: { NEXT_PUBLIC_COMMIT: commit() },
  // Serveur autonome (.next/standalone) : l'image Docker n'embarque que les fichiers utiles.
  output: "standalone",
  // Playwright lit des fichiers que l'analyse des imports ne voit pas : on embarque tout le paquet.
  outputFileTracingIncludes: { "/*": ["./node_modules/playwright-core/**/*"] },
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
