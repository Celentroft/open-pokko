// La parole tenue. Les petits modèles disent volontiers « C'est noté, je te le rappellerai demain » sans
// appeler le moindre outil : rien n'existe, et on ne s'en aperçoit que le lendemain. Le serveur, lui, sait
// ce qui a vraiment été fait. Il relance le modèle une fois ; si rien ne vient, il le dit sous la réponse.
//
// Trois conditions ensemble, pour ne jamais embêter un Pok honnête : on le lui a demandé, il dit que
// c'est fait, et aucun outil ne l'a fait.

export type Promised = "reminder" | "memory" | "todo" | "mission";

type Kind = {
  // L'outil à appeler, et ceux qui tiennent aussi la promesse.
  tool: string;
  also: string[];
  asked: RegExp;
  said: RegExp;
};

const DAYS = "(?:jour|matin|midi|apr[èe]s-midi|soir|semaine|mois|heure|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|week-end)s?";
const EN_DAYS = "(?:day|morning|noon|afternoon|evening|night|week|month|hour|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekday|weekend)s?";
const OFTEN = `(?:tous les|toutes les|chaque)\\s+(?:\\d+\\s+)?${DAYS}|every\\s+(?:\\d+\\s+)?${EN_DAYS}`;
const DONE = "(?:cr[ée]{2}e?|programm[ée]e?|r[ée]gl[ée]e?|ajout[ée]e?s?|enregistr[ée]e?|not[ée]e?s?|pr[ée]vue?|activ[ée]e?|mis|mise|retenue?s?|en\\s+place)";
// De quoi reconnaître un moment : « rappelle-moi le rendez-vous de demain » est un rappel, « rappelle-moi le titre du film » non.
const WHEN = `demain|ce\\s+(?:soir|midi|matin)|tout\\s+[àa]\\s+l['’]heure|dans\\s+(?:\\d|une?\\s)|\\d\\s*h|${DAYS.replace("jour|", "")}`;

const KINDS: Record<Promised, Kind> = {
  reminder: {
    tool: "set_reminder",
    also: ["create_mission"],
    // « Rappelle-moi ce qu'on a dit » demande une réponse, pas un rappel.
    asked: new RegExp(
      `(?:rappelle|rappelez)[- ](?:le[- ])?(?:moi|nous)(?!\\s+(?:ce\\s+qu|comment|qui|quel|pourquoi|o[ùu]|combien|(?:le|la|les|l['’])(?!.*(?:${WHEN}))))|me\\s+rappeler\\s+(?:de\\s|d['’])|fais[- ]moi\\s+penser|pr[ée]viens[- ]moi|(?:mets|mettre|cr[ée]e|programme|ajoute)\\S*\\s.{0,20}\\brappel|` +
        "remind\\s+(?:me|us)(?!\\s+(?:what|how|who|which|why|where|when\\s+(?:is|was|did)))|(?<!do\\s+i\\s+)(?:set|create|add)\\s+.{0,20}\\breminder",
      "iu",
    ),
    said: new RegExp(
      `je\\s+(?:te|vous)\\s+(?:le\\s+|la\\s+|les\\s+|l['’])?(?:rappelle(?:rai)?(?!\\s+qu)|ferai\\s+(?:signe|penser)|pr[ée]vien(?:s|drai))|rappel(?!s)\\s.{0,60}${DONE}|j['’]ai\\s+(?:bien\\s+)?${DONE}\\s+(?:un|ton|le|votre|ce)\\s+rappel|` +
        "i(?:['’]?ll|\\s+will)\\s+(?:remind|ping|alert)\\s+you|reminder\\s+(?:is\\s+|has\\s+been\\s+)?(?:set|created|added|scheduled)|i(?:['’]ve|\\s+have)?\\s+(?:just\\s+)?(?:set|created|added|scheduled)\\s+(?:a|your|the|that)\\s+reminder",
      "iu",
    ),
  },
  memory: {
    tool: "remember",
    also: ["suggest_improvement"],
    asked: /(?<!tu\s+)(?:retiens|souviens[- ]toi|m[ée]morise|garde\s+en\s+(?:t[êe]te|m[ée]moire)|n['’]oublie\s+(?:pas|jamais)\s+que)|(?<!\p{L})note\s+que|(?<!you\s)(?<!do\s)remember\s+(?:that|my|i\b|i['’])|keep\s+in\s+mind|don['’]t\s+forget\s+(?:that|my|i\b|i['’])/iu,
    said: /je\s+(?:m['’]en|le|la|les|garde)\s+(?:souviendrai|retiens|retiendrai|garde|[çc]a\s+en)|je\s+(?:retiens|note)\s+que|(?:enregistr|not|mémoris|retenu)\S*\s+(?:dans|en)\s+(?:ma\s+)?m[ée]moire|j['’]ai\s+(?:bien\s+)?(?:retenu|not[ée]|m[ée]moris[ée])|i(?:['’]?ll|\s+will)\s+(?:remember|keep\s+(?:that|it)\s+in\s+mind)|saved\s+(?:it\s+|that\s+)?(?:to|in)\s+(?:my\s+)?memory|i(?:['’]ve|\s+have)\s+(?:noted|saved|remembered)/iu,
  },
  todo: {
    tool: "todo",
    also: ["set_reminder"],
    // « la liste des invités » n'est pas la liste de choses à faire.
    asked: /(?:ajoute|mets|note|inscris|rajoute)\S*\s.{0,120}(?:à|dans|sur)\s+(?:ma|la)\s+(?:to-?do|liste)(?!\s+(?:des|du|d['’]|de\s+(?!courses|choses|t[âa]ches)))|(?:add|put)\s.{0,120}(?:to|on)\s+(?:my|the)\s+(?:shopping\s+|to-?do\s+)?list(?!\s+of)/iu,
    said: new RegExp(`${DONE}\\s+.{0,80}(?:à|dans|sur)\\s+(?:ta|la|votre)\\s+(?:to-?do|liste)|(?:added|put)\\s+.{0,80}(?:to|on)\\s+(?:your|the)\\s+(?:shopping\\s+|to-?do\\s+)?list`, "iu"),
  },
  mission: {
    tool: "create_mission",
    also: ["set_daily_meeting", "set_reminder"],
    asked: new RegExp(OFTEN, "iu"),
    // Ici, « C'est noté » ne suffit pas : « je cours tous les matins » n'est pas une demande.
    said: new RegExp(`mission\\s.{0,40}(?:${DONE}|confi[ée]e)|^(?=.*(?:${OFTEN})).*(?:(?<!\\p{L})je\\s+(?:te\\s+|t['’]|vous\\s+|l['’]|le\\s+|la\\s+|les\\s+)*\\p{L}+rai(?!\\p{L})|tu\\s+recevras|vous\\s+recevrez|(?<!\\p{L})i(?:['’]?ll|\\s+will)\\s|you['’]?ll\\s+get)`, "iu"),
  },
};

// « C'est fait », « Noté ! », « Done » : vrai pour tout ce qui vient d'être demandé.
const ANY = /(?<!\p{L})c['’]est\s+(?:bien\s+)?(?:fait|not[ée]|bon|enregistr[ée]|ajout[ée]|programm[ée]|retenu|dans\s+la\s+bo[iî]te)(?!\p{L})(?!\s+(?:dans|depuis|pour\s+(?!toi|demain|ce\s)))|^[^\p{L}]*(?:bien\s+)?(?:not[ée]|ajout[ée]e?s?|retenu|enregistr[ée]|programm[ée])(?!\p{L})|(?<!\p{L})(?:it['’]s|all|that['’]s)\s+(?:done|set|noted|saved|added)\b|^[^\p{L}]*(?:done|noted|got\s+it|saved|added)\b/iu;
// Une offre, une condition ou un refus ne promettent rien.
const NOT_YET = /(?<!\p{L})(?:si\s+(?:tu|vous)|veux-tu|tu\s+veux|voulez-vous|je\s+peux|je\s+pourrais|ne\s+(?:peux|pourrai)|n['’]ai\s+pas|n['’]a\s+pas|pas\s+encore|impossible|if\s+you|want\s+me\s+to|would\s+you|i\s+can(?:['’]t|not)?\b|i\s+could(?:n['’]t)?\b|unable|not\s+yet|haven['’]t|didn['’]t)/iu;
// Une question sur ce qui existe déjà (« j'ai un rappel demain ? ») n'est pas une demande. « Tu peux me rappeler… ? » en est une.
const WONDERS = /^\s*(?:est-ce\s+que\s+(?!tu\s+(?:peux|pourrais))|ai-je|j['’]ai\s|as-tu|tu\s+(?:as|avais|m['’])|quel|combien|quand|pourquoi|comment|o[ùu]\s|do\s+i|did\s+(?:you|i)|have\s+(?:you|i)|what|which|when|why|how|where)/iu;

const sentences = (text: string) => text.split(/(?<=[.!?…])\s+|\n+/).filter(Boolean).map((s) => s.slice(0, 400));
// Une politesse à la fin n'est pas une question sur la demande.
const CLOSING = /(?:autre\s+chose|besoin\s+d['’]autre|anything\s+else|something\s+else)[^.!?]*\?\s*$/iu;

// Ce qui est entre guillemets est cité, pas demandé (« Traduis « rappelle-moi de payer » »).
const QUOTED = /«[^»]{0,300}»|“[^”]{0,300}”|"[^"]{0,300}"/g;

export function askedFor(text: unknown): Promised[] {
  const said = String(text ?? "").slice(0, 2000).replace(QUOTED, "…").trim();
  if (!said || (WONDERS.test(said) && /\?\s*$/.test(said))) return [];
  return (Object.keys(KINDS) as Promised[]).filter((k) => KINDS[k].asked.test(said));
}

type Step = { name: string; ok?: boolean };
const keeps = (kind: Promised, step: Step) =>
  step.name === KINDS[kind].tool || KINDS[kind].also.includes(step.name) || (kind !== "memory" && /__|^computer_|^browser_/.test(step.name));

export const fulfilled = (kind: Promised, steps: Step[]) => steps.some((s) => keeps(kind, s) && s.ok !== false);

// Ce que le Pok dit avoir fait sans l'avoir fait. `failed` : il a essayé, l'outil a refusé, et il dit quand même que c'est fait.
export function brokenPromise(wanted: Promised[], reply: string, steps: Step[]): { kind: Promised; tool: string; failed: boolean } | null {
  const lines = sentences(reply).filter((s) => !/\?\s*$/.test(s) && !NOT_YET.test(s));
  // « C'est noté. À quelle heure ? » : il lui manque quelque chose, il n'a pas fini.
  const asking = /\?\s*$/.test(reply) && !CLOSING.test(reply);
  for (const kind of wanted) {
    if (fulfilled(kind, steps)) continue;
    const claims = lines.some((s) => KINDS[kind].said.test(s)) || (kind !== "mission" && !asking && lines.some((s) => ANY.test(s)));
    if (claims) return { kind, tool: KINDS[kind].tool, failed: steps.some((s) => keeps(kind, s)) };
  }
  return null;
}

// Ce qui est encore attendu : la demande du moment, ou celle d'avant si le Pok avait posé une question entre-temps.
export function expected(text: string, previous?: { asked?: string; steps?: Step[] }): Promised[] {
  const now = askedFor(text);
  if (now.length || !previous?.asked) return now;
  if (/^\s*(?:merci|super|parfait|ok|cool|g[ée]nial|thanks|thank\s+you|great|perfect)\b/iu.test(text)) return [];
  return askedFor(previous.asked).filter((kind) => !fulfilled(kind, previous.steps ?? []));
}

export const reminder = (tool: string, failed: boolean) =>
  failed
    ? `(Système) Tu viens de dire que c'est fait, mais ${tool} a échoué : rien n'a été enregistré. Corrige et rappelle ${tool} maintenant, ou dis clairement à l'utilisateur que ça n'a pas marché et pourquoi.`
    : `(Système) Tu viens de dire que c'est fait, mais tu n'as appelé aucun outil : rien n'a été enregistré. Appelle ${tool} maintenant, avec ce que l'utilisateur a demandé. S'il te manque une information, pose-lui la question au lieu de dire que c'est fait.`;

// Dit sous la réponse quand le Pok, relancé, ne l'a toujours pas fait.
export const UNKEPT: Record<Promised, string> = {
  reminder: "Aucun rappel n'a été créé, malgré ce que dit la réponse.",
  memory: "Rien n'a été retenu, malgré ce que dit la réponse.",
  todo: "Rien n'a été ajouté à ta liste, malgré ce que dit la réponse.",
  mission: "Aucune mission n'a été créée, malgré ce que dit la réponse.",
};
