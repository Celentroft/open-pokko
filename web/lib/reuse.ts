// Reprend de l'ancienne valeur tout ce qui n'a pas changé dans la nouvelle : ce qui est égal reste le même objet,
// et React ne redessine que le reste. Les listes se comparent par `id` quand il y en a un.
export function reuse<T>(before: any, after: T): T {
  if (before === after || !before || !after || typeof before !== "object" || typeof after !== "object" || Array.isArray(before) !== Array.isArray(after)) return after;
  const next: any = after;
  if (Array.isArray(next)) {
    const ids = next[0]?.id === undefined ? null : new Map(before.map((item: any) => [item?.id, item]));
    const kept = next.map((item, i) => reuse(ids ? ids.get(item?.id) : before[i], item));
    return kept.length === before.length && kept.every((item, i) => item === before[i]) ? before : (kept as T);
  }
  const keys = Object.keys(next);
  let same = keys.length === Object.keys(before).length;
  for (const key of keys) {
    next[key] = reuse(before[key], next[key]);
    if (next[key] !== before[key] || !Object.hasOwn(before, key)) same = false;
  }
  return same ? before : after;
}
