// Quels outils de connecteurs un message mérite.
// Huit services Google, ce sont près de cent outils et 60 000 tokens de modes d'emploi à CHAQUE message : un petit
// modèle s'y perd, et se trompe d'outil. On ne montre que les services dont on parle. Les autres restent rangés,
// chacun nommé dans `open_service`, que le Pok appelle s'il en a besoin.

type Definition = { type: string; function: { name: string; description: string; parameters: any } };
type Group = { id: string; name: string; tool?: string };

export const OPEN_SERVICE = "open_service";
// Sous cette taille, tout se montre : ranger n'apporterait rien.
const ROOMY = 24_000;
// Un service minuscule (tes serveurs, un agenda en lecture) reste toujours visible.
const TINY = 3_000;

const words = (list: string) => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, "iu");
const SERVICES: Record<string, { about: string; when: RegExp }> = {
  gmail: { about: "écrire, envoyer, répondre, brouillons", when: words("g ?mail|e-?mails?|mails?|courriels?|bo[iî]te (?:mail|de r[ée]ception)|inbox|brouillons?|drafts?|r[ée]pon[ds]\\w*|repl(?:y|ies)|envoie[rsz]?|envoyer|send") },
  "gmail-sort": { about: "libellés, filtres, archiver, spam, corbeille", when: words("libell[ée]s?|[ée]tiquettes?|labels?|filtres?|filters?|spams?|ind[ée]sirables?|corbeille|trash|archive[rsz]?|(?:trie|range|supprime|jette|efface|nettoie|sort|delete|clean)\\w*") },
  "google-calendar": { about: "agenda, événements, disponibilités", when: words("agendas?|calendriers?|calendars?|emploi du temps|plannings?|cours|rdvs?|rendez-vous|r[ée]unions?|meetings?|[ée]v[ée]nements?|events?|dispo\\w*|libre|cr[ée]neaux?|schedule|aujourd.hui|demain|semaine|today|tomorrow|week|anniversaires?") },
  "google-drive": { about: "chercher, lire et créer des fichiers", when: words("drive|fichiers?|files?|dossiers?|folders?|documents?|pdf") },
  "google-docs": { about: "écrire dans un document", when: words("google docs?|docs?|documents?|r[ée]dige\\w*") },
  "google-sheets": { about: "lire et remplir un tableur", when: words("sheets?|tableurs?|spreadsheets?|excel|feuilles?|cellules?|colonnes?") },
  "google-slides": { about: "présentations", when: words("slides?|pr[ée]sentations?|diapos?(?:itives?)?|powerpoint") },
  "google-tasks": { about: "listes de tâches", when: words("google tasks?|tasks?|t[âa]ches?|to-?do|listes?") },
  "google-contacts": { about: "trouver une personne, son adresse, son numéro", when: words("contacts?|num[ée]ros?|t[ée]l[ée]phones?|coordonn[ée]es|adresse (?:mail )?d[eu']|phone") },
};
const SORTING = /label|filter|trash|spam/i;

// Gmail en deux tiroirs : écrire d'un côté, ranger la boîte de l'autre.
const drawerOf = (group: Group): Group => (group.id === "gmail" && SORTING.test(group.tool ?? "") ? { ...group, id: "gmail-sort", name: `${group.name} (rangement)` } : group);
const simple = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
// Le nom d'un service écrit en toutes lettres : « regarde sur Notion ».
const named = (name: string, text: string) => simple(name).length > 2 && ` ${simple(text).replace(/[^a-z0-9]+/g, " ")} `.includes(` ${simple(name).replace(/[^a-z0-9]+/g, " ").trim()} `);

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
export function toolBox(definitions: Definition[], groups: Record<string, Group | undefined>, { said = "", used = [] as string[] } = {}) {
  const drawers = new Map<string, { name: string; tools: Definition[] }>();
  const plain: Definition[] = [];
  for (const tool of definitions) {
    const group = groups[tool.function.name];
    if (!group) {
      plain.push(tool);
      continue;
    }
    const { id, name } = drawerOf(group);
    if (!drawers.has(id)) drawers.set(id, { name, tools: [] });
    drawers.get(id)!.tools.push(slimTool(tool));
  }
  const size = (tools: Definition[]) => JSON.stringify(tools).length;
  const roomy = [...drawers.values()].reduce((sum, d) => sum + size(d.tools), 0) <= ROOMY;
  const opened = new Set<string>();
  for (const [id, drawer] of drawers) {
    if (roomy || size(drawer.tools) <= TINY || SERVICES[id]?.when.test(said) || named(drawer.name, said) || drawer.tools.some((t) => used.includes(t.function.name))) opened.add(id);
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
          description: `Ouvre les outils d'un service DÉJÀ BRANCHÉ de l'utilisateur. Appelle-le dès que la demande concerne un de ces services et que tu n'as pas encore ses outils : ${about}. Ne dis jamais que tu n'y as pas accès, et n'utilise pas un navigateur à la place.`,
          parameters: { type: "object", properties: { service: { type: "string", enum: shut.map(([, d]) => d.name), description: "Le service à ouvrir" } }, required: ["service"], additionalProperties: false },
        },
      },
    ];
  }

  // Ouvre un tiroir demandé par le modèle, même mal orthographié. Rend ce qu'on lui répond.
  function open(wanted: unknown) {
    const asked = simple(String(wanted ?? "")).trim();
    const all = [...drawers];
    const found = all.find(([id, d]) => simple(d.name) === asked || id === asked) ?? (asked.length > 2 ? all.find(([, d]) => simple(d.name).includes(asked) || asked.includes(simple(d.name))) : undefined);
    if (!found) return { error: `Service inconnu. Services branchés : ${all.map(([, d]) => d.name).join(", ")}.` };
    opened.add(found[0]);
    return { status: "opened", service: found[1].name, tools: found[1].tools.map((t) => t.function.name), next: "Ces outils sont disponibles maintenant : appelle celui qu'il te faut pour répondre à la demande." };
  }
  return { list, open, opened };
}
