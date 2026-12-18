import type { AgentReply } from "@/lib/types";

// Quand un Pok travaille seul (mail reçu, mission, déclencheur, workflow, initiative) et n'a rien à dire,
// rien ne s'affiche et rien n'est envoyé. On lui demande de répondre RIEN ; les petits modèles répondent
// aussi « . », « (action) », « (réponse vide) »…

const EDGE = "[^\\p{L}\\p{N}]*";
const HOLLOW = new RegExp(`^${EDGE}(action|(r[ée]ponse|message) vide|(aucune|pas de|sans) r[ée]ponse|vide|empty( (answer|response|reply|message))?|no (answer|response|reply)|null|undefined|le mod[èe]le n['’]a rien r[ée]pondu|the model did(n['’]t| not) answer)?${EDGE}$`, "iu");
const ALONE = new RegExp(`^${EDGE}(rien|nothing|none)([^\\p{L}\\p{N}]+(du tout|(de |à |a )?(sp[ée]cial|neuf|nouveau|notable|particulier|important|signaler|dire|faire)|(to )?(report|say|do)|new|notable|special|important|at all))*${EDGE}$`, "iu");
// Le mot convenu en tête, suivi d'une explication, ou seul à la fin, après ce qu'il a dit en travaillant.
const FIRST = new RegExp(`^${EDGE}(RIEN|NOTHING)(?![\\p{L}\\p{N}])`, "u");
const LAST = /(^|\n)[\s*_`"«(]*(RIEN|NOTHING)[\s*_`"».!)]*$/u;
const YET = /(?<!\p{L})(mais|sauf|hormis|except[ée]?|cependant|par contre|but|however)(?!\p{L})/iu;

// Une réponse sans aucun mot à elle : vide, ponctuation, ou une note de remplissage.
export const hollow = (text: unknown) => HOLLOW.test(String(text ?? ""));

export function nothingToSay(text: unknown) {
  const said = String(text ?? "").trim();
  return hollow(said) || ALONE.test(said) || LAST.test(said) || (FIRST.test(said) && !YET.test(said));
}

// Ce qu'on peut taire : ni erreur, ni accord à donner, ni document ou graphique à montrer.
const KEPT = ["file", "chart", "kpis", "table"];
export const quiet = (reply: Pick<AgentReply, "text"> & { error?: string; approvals?: any[]; tools?: any[] }) =>
  !reply.error && !reply.approvals?.length && !reply.tools?.some((t) => KEPT.some((k) => t?.[k])) && nothingToSay(reply.text);

export const QUIET_HINT = "S'il n'y a rien de nouveau ni d'utile à dire à l'utilisateur, réponds exactement RIEN, sans rien d'autre : il ne sera pas dérangé.";
