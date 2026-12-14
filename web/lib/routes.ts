import { useCallback, useEffect, useState } from "react";

// Vue courante dans l'URL : #/team, #/agent/<id>… Le rechargement et « Précédent » fonctionnent.
// « overview » et « band » montrent la même page sur grand écran ; sur mobile, « overview » est la liste des Poks.
export const PAGES = ["overview", "band", "agenda", "documents", "shop", "connectors", "computers", "team"];
export const isPage = (view: string) => PAGES.includes(view);

const parseRoute = (hash: string) => {
  const [page, id] = hash.replace(/^#\/?/, "").split("/");
  if (page === "agent" && id) return id;
  return isPage(page) ? page : "overview";
};
const routeHash = (view: string) => (view === "overview" ? "#/" : isPage(view) ? `#/${view}` : `#/agent/${view}`);

export function useRoute(): [string, (next: string) => void] {
  const [view, setView] = useState(() => (typeof window === "undefined" ? "overview" : parseRoute(window.location.hash)));
  useEffect(() => {
    const sync = () => setView(parseRoute(window.location.hash));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const go = useCallback((next: string) => {
    if (window.location.hash !== routeHash(next)) window.location.hash = routeHash(next);
    setView(next);
  }, []);
  return [view, go];
}

// Lien d'invitation ouvert : #/join/<jeton>.
export const joinFromHash = () => (typeof window === "undefined" ? null : (window.location.hash.match(/^#\/join\/([\w-]+)/)?.[1] ?? null));
