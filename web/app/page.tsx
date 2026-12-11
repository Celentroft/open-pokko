import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import PokkoApp from "@/components/app/pokko-app";
import { getSetting } from "@/lib/server/db";

const DESCRIPTION = "Une bande de Poks, tes agents IA à héberger toi-même : ils discutent, cherchent, se souviennent, sur le web, Discord et Telegram.";

// Aperçu du lien (Discord, Telegram, X, iMessage…). Les images d'aperçu exigent une URL absolue :
// POKKO_PUBLIC_URL si elle est définie, sinon l'adresse par laquelle la page a été demandée.
export async function generateMetadata() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  const base = process.env.POKKO_PUBLIC_URL || `${proto}://${host}`;
  const instance = getSetting("instanceName", "Open-Pokko");
  const title = instance === "Open-Pokko" ? "Open-Pokko" : `${instance} · Open-Pokko`;
  return {
    metadataBase: base,
    title,
    description: DESCRIPTION,
    openGraph: {
      type: "website",
      siteName: "Open-Pokko",
      locale: "fr_FR",
      url: "/",
      title,
      description: DESCRIPTION,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Open-Pokko : une bande de Poks, tes agents IA." }],
    },
    twitter: { card: "summary_large_image", title, description: DESCRIPTION, images: ["/og.png"] },
  };
}

// Les métadonnées dépendent de la requête (adresse publique) : on le signale à Next sans retarder la page.
async function Connection() {
  await connection();
  return null;
}

export default function Page() {
  return (
    <>
      <PokkoApp />
      <Suspense fallback={null}>
        <Connection />
      </Suspense>
    </>
  );
}
