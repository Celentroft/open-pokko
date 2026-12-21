// Quels outils un message mérite.
// Huit services Google, ce sont près de cent outils et 60 000 tokens de modes d'emploi à CHAQUE message : un petit
// modèle s'y perd, et se trompe d'outil. On ne montre que les services dont on parle. Les autres restent rangés,
// chacun nommé dans `open_service`, que le Pok appelle s'il en a besoin.

type Definition = { type: string; function: { name: string; description: string; parameters: any } };
type Group = { id: string; name: string; tool?: string };

export const OPEN_SERVICE = "open_service";
// Sous cette taille, tout se montre : ranger n'apporterait rien.
const ROOMY = 24_000;
const ROOMY_FAMILIES = 8_000;
// Un service minuscule (tes serveurs, un agenda en lecture) reste toujours visible.
const TINY = 3_000;

const words = (list: string) => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, "iu");
// `maybe` : des mots trop vagues pour ouvrir à eux seuls. « Cherche un vélo » est pour le navigateur, « cherche le mail de Bob » non.
const SERVICES: Record<string, { about: string; when: RegExp; maybe?: RegExp }> = {
  gmail: { about: "écrire, envoyer, répondre, brouillons", when: words("g ?mail|e-?mails?|mails?|courriels?|bo[iî]te (?:mail|de r[ée]ception)|inbox|brouillons?|drafts?|r[ée]pon[ds]\\w*|repl(?:y|ies)|envoie[rsz]?|envoyer|send") },
  "gmail-sort": { about: "libellés, filtres, archiver, spam, corbeille", when: words("libell[ée]s?|[ée]tiquettes?|labels?|filtres?|filters?|spams?|ind[ée]sirables?|corbeille|trash|archive[rsz]?|(?:trie|range|supprime|jette|efface|nettoie|sort|delete|clean)\\w*") },
  "google-calendar": { about: "agenda, événements, disponibilités", when: words("agendas?|calendriers?|calendars?|emploi du temps|plannings?|cours|rdvs?|rendez-vous|r[ée]unions?|meetings?|[ée]v[ée]nements?|events?|dispo\\w*|libre|cr[ée]neaux?|schedule|aujourd.hui|demain|semaine|today|tomorrow|week|anniversaires?") },
  "google-drive": { about: "chercher, lire et créer des fichiers", when: words("drive|fichiers?|files?|dossiers?|folders?|documents?|pdf") },
  "google-docs": { about: "écrire dans un document", when: words("google docs?|docs?|documents?|r[ée]dige\\w*") },
  "google-sheets": { about: "lire et remplir un tableur", when: words("sheets?|tableurs?|spreadsheets?|excel|feuilles?|cellules?|colonnes?") },
  "google-slides": { about: "présentations", when: words("slides?|pr[ée]sentations?|diapos?(?:itives?)?|powerpoint") },
  "google-tasks": { about: "listes de tâches", when: words("google tasks?|tasks?|t[âa]ches?|to-?do|listes?") },
  "google-contacts": { about: "trouver une personne, son adresse, son numéro", when: words("contacts?|num[ée]ros?|t[ée]l[ée]phones?|coordonn[ée]es|adresse (?:mail )?d[eu']|phone") },
  crew: { about: "consulter un autre Pok, discuter entre Poks, voter, en créer ou en régler un", when: words("poks?|bande|[ée]quipe|coll[èe]gues?|agents?|team|crew|d[ée]bat\\w*|discute[rsz]?|votez?|votent|avis|consulte\\w*") },
  browser: { about: "aller sur un site, lire une page, cliquer, remplir un formulaire, se connecter", when: words("sites?|pages?|web|internet|navigateur|browser|chrome|chromium|url|liens?|links?|https?|www|en ligne|online|youtube|formulaires?|forms?|connecte\\w*|connexion|inscri\\w*|log ?in|sign ?in|va sur|vas sur|go to|clique\\w*|click|ach[èe]te\\w*|commande[rsz]?|r[ée]serve\\w*|buy|book|prix|t[ée]l[ée]charge\\w*|download|[\\w-]+\\.(?:com|fr|net|org|io|dev|me|eu)"), maybe: words("cherche[rsz]?|recherche[rsz]?|trouve[rsz]?|search|find|ouvre|open|regarde|v[ée]rifie\\w*|surveille\\w*") },
  computer: { about: "lancer une commande, lire et écrire des fichiers sur l'ordinateur, ouvrir une application, voir l'écran, souris et clavier", when: words("ordi\\w*|pc|mac|computer|laptop|bureau|desktop|terrier|burrow|[ée]cran|screen\\w*|captures?|souris|clavier|terminal|commandes?|shell|scripts?|lance\\w*|run|installe\\w*|install|ex[ée]cute\\w*|applis?|applications?|apps?|logiciels?|programmes?|ouvre|open|ferme|dossiers?|folders?|fichiers?|files?|t[ée]l[ée]charge\\w*|download\\w*|code|git|linux|windows") },
};
// Les outils intégrés qui vont par famille : la bande, l'ordinateur, le navigateur. Les autres (mails, rappels, mémoire,
// fichiers…) restent toujours visibles.
const CREW = new Set(["ask_agent", "group_discussion", "team_vote", "list_poks", "get_pok_card", "create_pok", "update_pok", "delete_pok", "set_random_chat", "set_daily_meeting"]);
const FAMILIES: Record<string, Group> = {
  crew: { id: "crew", name: "La bande" },
  browser: { id: "browser", name: "Navigateur" },
  computer: { id: "computer", name: "Ordinateur" },
};
export function familyOf(name: string): Group | undefined {
  if (CREW.has(name)) return FAMILIES.crew;
  if (/^(computer_web|browser)_/.test(name)) return FAMILIES.browser;
  // Brancher une boîte mail et fabriquer un outil ont « computer » dans leur nom, pas dans leur sujet.
  if (name.startsWith("computer_") && name !== "computer_mail_setup" && name !== "computer_tool_save") return FAMILIES.computer;
}
const MAILS = words("e-?mails?|mails?|courriels?|inbox");
const SORTING = /label|filter|trash|spam/i;

// Gmail en deux tiroirs : écrire d'un côté, ranger la boîte de l'autre.
const drawerOf = (group: Group): Group => (group.id === "gmail" && SORTING.test(group.tool ?? "") ? { ...group, id: "gmail-sort", name: `${group.name} (rangement)` } : group);
const simple = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
// Le nom d'un service écrit en toutes lettres : « regarde sur Notion ».
export const named = (name: string, text: string) => simple(name).length > 2 && ` ${simple(text).replace(/[^a-z0-9]+/g, " ")} `.includes(` ${simple(name).replace(/[^a-z0-9]+/g, " ").trim()} `);

// Le mode d'emploi d'un outil, sans ses romans : la première phrase utile et des paramètres courts.
const cut = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const end = flat.lastIndexOf(". ", max);
  return end > max / 2 ? flat.slice(0, end + 1) : `${flat.slice(0, max)}…`;
};
function slimSchema(value: any, key = ""): any {
  if (Array.isArray(value)) return value.map((v) => slimSchema(v));
  if (!value || typeof value !== "object") return value;
  // Sous « properties », les clés sont les noms des paramètres : aucun ne se retire.
  const names = key === "properties";
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => names || !["title", "examples", "example", "$comment"].includes(k))
      .map(([k, v]) => [k, !names && k === "description" && typeof v === "string" ? cut(v, 160) : slimSchema(v, names ? "" : k)]),
  );
}
export const slimTool = (tool: Definition): Definition => {
  // Le nombre de comptes, ajouté à la fin, ne doit pas partir avec le reste.
  const { description } = tool.function;
  const at = description.lastIndexOf("\n(");
  const [main, end] = at > 0 ? [description.slice(0, at), description.slice(at)] : [description, ""];
  return { ...tool, function: { ...tool.function, description: cut(main, 320) + end, parameters: slimSchema(tool.function.parameters) } };
};

// Range les outils en tiroirs. `said` : ce qui se dit en ce moment ; `used` : les outils déjà appelés dans la conversation.
export function toolBox(definitions: Definition[], groups: Record<string, Group | undefined>, { said = "", used = [] as string[], opened: first = [] as string[] } = {}) {
  const drawers = new Map<string, { name: string; tools: Definition[] }>();
  const plain: Definition[] = [];
  for (const tool of definitions) {
    const group = groups[tool.function.name] ?? familyOf(tool.function.name);
    if (!group) {
      plain.push(tool);
      continue;
    }
    const { id, name } = drawerOf(group);
    if (!drawers.has(id)) drawers.set(id, { name, tools: [] });
    // Les fiches des services viennent d'ailleurs et sont longues ; les nôtres sont écrites pour être lues en entier.
    drawers.get(id)!.tools.push(groups[tool.function.name] ? slimTool(tool) : tool);
  }
  const size = (tools: Definition[]) => JSON.stringify(tools).length;
  // Les services et nos familles se comptent à part : sans Google, un Pok qui a un ordinateur se range aussi.
  const weight = (family: boolean) => [...drawers].filter(([id]) => Object.hasOwn(FAMILIES, id) === family).reduce((sum, [, d]) => sum + size(d.tools), 0);
  const roomy = { services: weight(false) <= ROOMY, families: weight(true) <= ROOMY_FAMILIES };
  const opened = new Set<string>(first);
  for (const [id, drawer] of drawers) {
    if ((Object.hasOwn(FAMILIES, id) ? roomy.families : roomy.services) || size(drawer.tools) <= TINY || SERVICES[id]?.when.test(said) || named(drawer.name, said) || drawer.tools.some((t) => used.includes(t.function.name))) opened.add(id);
  }
  // Rien de plus précis n'a été reconnu, ni un service, ni les mails : le mot vague décide.
  if (!opened.size || [...opened].every((id) => !SERVICES[id]?.when.test(said))) {
    if (!MAILS.test(said)) for (const id of drawers.keys()) if (SERVICES[id]?.maybe?.test(said)) opened.add(id);
  }
  const closed = () => [...drawers].filter(([id]) => !opened.has(id));

  function list(): Definition[] {
    const shut = closed();
    const open = [...drawers].filter(([id]) => opened.has(id)).flatMap(([, d]) => d.tools);
    if (!shut.length) return [...plain, ...open];
    const about = shut.map(([id, d]) => `${d.name}${SERVICES[id] ? ` : ${SERVICES[id].about}` : ""}`).join(" ; ");
    return [
      ...plain,
      ...open,
      {
        type: "function",
        function: {
          name: OPEN_SERVICE,
          description: `Ouvre un groupe d'outils que TU AS DÉJÀ (services branchés de l'utilisateur, ordinateur, navigateur, autres Poks). Appelle-le dès que la demande en a besoin, ou quand tes consignes citent un outil que tu ne vois pas : ${about}. Ne dis jamais que tu n'y as pas accès, et n'en prends pas un autre à la place.`,
          parameters: { type: "object", properties: { service: { type: "string", enum: shut.map(([, d]) => d.name), description: "Le groupe à ouvrir" } }, required: ["service"], additionalProperties: false },
        },
      },
    ];
  }

  // Ouvre un tiroir demandé par le modèle, même mal orthographié. Rend ce qu'on lui répond.
  function open(wanted: unknown) {
    const asked = simple(String(wanted ?? "")).trim();
    const all = [...drawers];
    const found = all.find(([id, d]) => simple(d.name) === asked || id === asked) ?? (asked.length > 2 ? all.find(([, d]) => simple(d.name).includes(asked) || asked.includes(simple(d.name))) : undefined);
    if (!found) return { error: `Groupe inconnu. Ceux que tu as : ${all.map(([, d]) => d.name).join(", ")}.` };
    opened.add(found[0]);
    return { status: "opened", service: found[1].name, tools: found[1].tools.map((t) => t.function.name), next: "Ces outils sont disponibles maintenant : appelle celui qu'il te faut pour répondre à la demande." };
  }
  // Un outil appelé alors qu'il était rangé (ses consignes le citent) : il marche, et son tiroir s'ouvre avec lui.
  function reveal(name: string) {
    const found = [...drawers].find(([id, d]) => !opened.has(id) && d.tools.some((t) => t.function.name === name));
    if (found) opened.add(found[0]);
    return !!found;
  }
  return { list, open, reveal, opened };
}
