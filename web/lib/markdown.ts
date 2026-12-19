// Pendant qu'une réponse s'écrit, seule sa fin change : on la coupe en morceaux indépendants, et seul le dernier se relit.
// Une coupure se fait après une ligne vide, devant un texte qui ne peut plus appartenir à ce qui précède : ni suite
// de liste, ni ligne décalée, ni intérieur d'un bloc de code. Les morceaux affichés à la suite donnent la même page.
const FENCE = /^\s*(`{3,}|~{3,})/;
const CONTINUES = /^(\s|[-*+](\s|$)|\d+[.)](\s|$)|<|\[)/;
const DEFINITION = /^ {0,3}\[[^\]]+\]:/m;

export function blocksOf(source: string): string[] {
  // Un lien défini plus loin ([texte][1], puis [1]: adresse) relie les morceaux entre eux.
  if (DEFINITION.test(source)) return [source];
  const blocks: string[] = [];
  let start = 0;
  let at = 0;
  let empty = false;
  let fence = "";
  for (const line of source.split("\n")) {
    const mark = line.match(FENCE)?.[1];
    if (empty && !fence && at > start && !CONTINUES.test(line) && line) {
      blocks.push(source.slice(start, at));
      start = at;
    }
    if (mark && !fence) fence = mark;
    else if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = "";
    empty = !line.trim();
    at += line.length + 1;
  }
  return [...blocks, source.slice(start)];
}
