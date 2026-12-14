"use client";

// Rien ne sort de la page : ni image distante, ni requête. Ce qu'un Pok écrit peut venir d'un site piégé.
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";

// Une page écrite par un Pok, vivante mais enfermée : sans accès à l'app, au compte ni à Internet.
// L'en-tête « frame-src » de l'app (next.config.mjs) l'empêche aussi de partir vers un autre site.
export function PageView({ source, title }: { source: string; title: string }) {
  return <iframe title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="${POLICY}">${source}`} className="h-[calc(70dvh-1.5rem)] w-full rounded-card border border-border bg-white" />;
}
