import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";

export function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", change);
      return () => media.removeEventListener("change", change);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// Petites préférences de ce navigateur.
export const store = {
  get: (key: string, fallback: any) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set: (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

// Les Poks gardés en haut de la liste, sur cet appareil.
const PINS = "pokko-pins";
const NONE: string[] = [];
let pinned: string[] | null = null;
const watchers = new Set<() => void>();
const readPins = () => (pinned ??= store.get(PINS, NONE));

export function togglePin(id: string) {
  const all = readPins();
  pinned = all.includes(id) ? all.filter((x) => x !== id) : [...all, id];
  store.set(PINS, pinned);
  for (const notify of watchers) notify();
}

export const usePins = () =>
  useSyncExternalStore(
    (change) => {
      watchers.add(change);
      return () => void watchers.delete(change);
    },
    readPins,
    () => NONE,
  );

// Une fonction qui reste la même d'un affichage à l'autre, et fait toujours ce que dit le dernier : de quoi ne pas
// redessiner ce à quoi on la passe.
export function useSteady<T extends (...args: any[]) => any>(run: T): T {
  const latest = useRef(run);
  useLayoutEffect(() => void (latest.current = run));
  return useCallback(((...args) => latest.current(...args)) as T, []);
}

// Raccourci Ctrl/⌘ + touche.
export function useShortcut(key: string, run: () => void) {
  const handler = useCallback(
    (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== key) return;
      e.preventDefault();
      run();
    },
    [key, run],
  );
  useEffect(() => {
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handler]);
}

// Une préférence de cet appareil, partagée en direct entre les composants qui la lisent.
const PREF_EVENT = "pokko-pref";
export function setPref(key: string, value: unknown) {
  store.set(key, value);
  window.dispatchEvent(new CustomEvent(PREF_EVENT, { detail: key }));
}
export function usePref<T>(key: string, fallback: T): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    (change) => {
      const on = (e: Event) => (e as CustomEvent).detail === key && change();
      window.addEventListener(PREF_EVENT, on);
      window.addEventListener("storage", change);
      return () => {
        window.removeEventListener(PREF_EVENT, on);
        window.removeEventListener("storage", change);
      };
    },
    () => localStorage.getItem(key),
    () => null,
  );
  let value = fallback;
  try {
    if (raw !== null) value = JSON.parse(raw);
  } catch {}
  return [value, useCallback((next: T) => setPref(key, next), [key])];
}
