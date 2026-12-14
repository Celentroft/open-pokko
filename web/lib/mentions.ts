// Les « @Nom » d'un texte, reconnus parmi les Poks qu'on connaît (leurs noms peuvent contenir des espaces).
export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function mentionPattern(agents: any[]) {
  const names = agents.map((a) => a.name).filter(Boolean).sort((a, b) => b.length - a.length);
  return names.length ? new RegExp(`@(${names.map(escape).join("|")})(?![\\p{L}\\p{N}_-])`, "giu") : null;
}

export type Part = { text: string; agent?: any };

export function splitMentions(text: string, agents: any[]): Part[] {
  const pattern = mentionPattern(agents);
  if (!pattern) return [{ text }];
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const start = m.index!;
    if (start > 0 && /[\p{L}\p{N}]/u.test(text[start - 1])) continue; // « mail@pip » n'est pas une mention
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: m[0], agent: agents.find((a) => a.name.toLowerCase() === m[1].toLowerCase()) });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Les Poks cités, une fois chacun, dans l'ordre.
export const mentioned = (text: string, agents: any[]): any[] => [...new Set(splitMentions(text, agents).map((p) => p.agent).filter(Boolean))];
