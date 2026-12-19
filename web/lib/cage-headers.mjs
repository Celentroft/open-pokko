// Les en-têtes de la cage où s'écrivent les pages et les mini-apps des Poks (public/mini-app.html). Leur code est hostile : rien n'en sort.
// Ce fichier existe à l'identique dans github.com/open-pokko/mini-apps (shared/cage-headers.mjs).
export const CAGE = [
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

export const CAGE_HEADERS = [
  { key: "Content-Security-Policy", value: CAGE },
  // Chrome : aucune connexion ailleurs que chez nous (pour location.reload()). Sans lui, une redirection contacte l'adresse avant d'être bloquée.
  { key: "Connection-Allowlist", value: "(response-origin)" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Referrer-Policy", value: "no-referrer" },
];
