// Ce qu'une autre app vient de partager avec Open-Pokko (Android) : sw.js l'a posé sur l'appareil, on le prend une fois.
export type Shared = { text: string; files: File[] };

const CACHE = "pokko-share";
const HOUR = 3_600_000;

export const sharing = () => typeof window !== "undefined" && /^#\/share\b/.test(window.location.hash);

// Un lien partagé arrive souvent deux fois : dans le texte, et à part.
export const joinShared = (said: string[]) => said.filter((part, i) => part && !said.some((other, j) => j !== i && other.includes(part) && (other !== part || j < i))).join("\n");

export async function takeShared(): Promise<Shared | null> {
  if (!("caches" in window)) return null;
  const cache = await caches.open(CACHE);
  const about = await (await cache.match("/share/about"))?.json();
  const files = await Promise.all((about?.files ?? []).map(async (f, i) => new File([await (await cache.match(`/share/${i}`)).blob()], f.name || "image.jpg", { type: f.type })));
  await caches.delete(CACHE);
  if (!about || Date.now() - about.at > HOUR) return null;
  const text = joinShared(about.said);
  return text || files.length ? { text, files } : null;
}

// Le raccourci iPhone tout fait, publié une fois sur iCloud (https://www.icloud.com/shortcuts/…).
// Vide : l'écran explique comment le créer soi-même. Rien d'autre à changer le jour où il existe.
export const IPHONE_SHORTCUT = "";
