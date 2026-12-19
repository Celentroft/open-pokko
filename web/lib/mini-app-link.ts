import { AppData, type Sync } from "@/lib/mini-apps";
import { api } from "@/lib/client";

// Les apps ouvertes, reliées à leurs données sur le serveur. Ce qui n'est pas encore parti reste aussi sur cet appareil :
// une app quittée sans réseau continue d'essayer, et un onglet fermé trop tôt envoie le reste à l'ouverture suivante.
export type Version = { n: number; note: string; at: number };
export type OpenApp = { id: string; name: string; html: string; version: number; versions: Version[]; rev: number; data: Record<string, string> };

const links = new Map<string, AppData>();
const KEY = "pokko-app-";
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((notify) => notify());

const draftOf = (id: string) => {
  try {
    return JSON.parse(localStorage.getItem(KEY + id) ?? "null");
  } catch {
    return null;
  }
};

export async function connect(id: string): Promise<{ app: OpenApp; link: AppData }> {
  const app: OpenApp = await api(`mini-apps/${id}`);
  let link = links.get(id);
  if (link) link.take(app.rev, app.data);
  else {
    link = new AppData(
      app.rev,
      app.data,
      {
        send: (base, changes, closing) => api(`mini-apps/${id}/save`, "POST", { base, changes }, { closing }),
        draft: (draft) => {
          try {
            if (draft) localStorage.setItem(KEY + id, JSON.stringify(draft));
            else localStorage.removeItem(KEY + id);
          } catch {} // plus de place sur cet appareil : il reste l'envoi
        },
        changed: tell,
        fresh: () => {},
      },
      draftOf(id),
    );
    links.set(id, link);
  }
  return { app, link };
}

// Une app qu'on ne regarde plus, ou supprimée. Le lien reste : ce qu'elle enregistre en partant arrive juste après.
export function forget(id: string, erase = false) {
  const link = links.get(id);
  if (link) link.on.fresh = () => {};
  if (!erase) return link?.close();
  link?.stop();
  links.delete(id);
  localStorage.removeItem(KEY + id);
}

// Au démarrage : ce qu'un onglet fermé trop tôt, ou sans réseau, n'a pas pu envoyer.
export function sendDrafts(ids: string[]) {
  for (const id of ids) if (!links.has(id) && draftOf(id)) void connect(id).catch(() => {});
}

// L'état d'une app qui n'a pas fini d'enregistrer, pour sa tuile.
export const lateState = (id: string): Sync | null => {
  const state = links.get(id)?.state;
  return state && state !== "saved" && state !== "saving" ? state : null;
};
export const watchLinks = (change: () => void) => {
  watchers.add(change);
  return () => void watchers.delete(change);
};
