// Les pages épinglées dans la barre d'icônes du bureau (rail.tsx), gardées dans le navigateur.
export const DEFAULT_PINS = ["agenda", "documents", "mini-apps", "workflows", "usage", "shop", "computers", "house", "arena"];

// Ce qu'on proposait avant de retenir les pages déjà montrées. « La maison » et « Arène » sont arrivées après.
export const FIRST_SEEN = DEFAULT_PINS.filter((id) => id !== "house" && id !== "arena");

// Qui a changé ses épingles garde les siennes : une page apparue depuis s'ajoute une fois. Retirée, elle ne revient pas.
export function withNewPages(saved: string[] | null, seen: string[]) {
  return saved ? [...saved, ...DEFAULT_PINS.filter((id) => !seen.includes(id) && !saved.includes(id))] : DEFAULT_PINS;
}
