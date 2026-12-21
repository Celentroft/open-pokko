import { activeProvider, modelFor, seesImages } from "./ai";
import { BROWSER_TOOLS } from "./browser";
import { COMPUTER_TOOLS, computersOf, DESKTOP_TOOLS, supports, WEB_TOOLS } from "./computer";
import { CONNECTOR_TOOLS } from "./connector-tools";
import { SCREEN_TOOLS, WEB_PLUS_TOOLS } from "./desk-tools";
import { mailTools } from "./mailbox";
import { allFriendTools } from "./friend-talks";
import { connectorTools } from "./mcp";
import { ACCOUNT_TOOLS } from "./google-accounts";
import { googleApp } from "./google-setup";
import { recipeTools } from "./recipes";
import { SIGNIN_TOOLS } from "./signin";

// Cliquer par coordonnées demande de voir la capture : seulement pour les modèles qui lisent les images.
const PIXELS = new Set(["computer_click", "computer_scroll"]);

// Les outils propres à un Pok, en plus des outils intégrés : ses connecteurs, son navigateur, ses ordinateurs.
export function extraTools(userId: number, row: any): Record<string, any> {
  const config = JSON.parse(row.config);
  const computers = config.computer ? computersOf(userId, config) : [];
  const provider: any = activeProvider();
  const sees = provider ? seesImages(modelFor(provider, config.model)) : true;
  const browsing = computers.some((c) => c.web);
  const desktop = Object.fromEntries(Object.entries(DESKTOP_TOOLS).filter(([id]) => sees || !PIXELS.has(id)));
  // Un outil qui demande une capacité (`feature`) n'est proposé que si un ordinateur l'a : un terrier, ou un
  // Pokko Nest qui l'annonce (et, pour l'écran, avec « Souris et clavier » allumé).
  const able = (tools: Record<string, any>) => Object.fromEntries(Object.entries(tools).filter(([, t]) => !t.feature || computers.some((c) => supports(c, t.feature))));
  return {
    ...connectorTools(userId, row.id),
    ...allFriendTools(userId),
    // Le navigateur ne sert qu'à configurer Google la première fois : ensuite, un lien suffit.
    ...(browsing || googleApp(userId) ? ACCOUNT_TOOLS : {}),
    // Un seul navigateur à la fois : celui de l'ordinateur (avec ses sessions) passe avant celui du serveur.
    ...(config.browser && !browsing ? BROWSER_TOOLS : {}),
    ...(computers.length ? COMPUTER_TOOLS : {}),
    ...(computers.some((c) => c.desktop) ? desktop : {}),
    ...mailTools(userId, row, computers.filter((c) => c.burrow)),
    ...able(SCREEN_TOOLS),
    ...(browsing ? { ...WEB_TOOLS, ...able(WEB_PLUS_TOOLS), ...SIGNIN_TOOLS, ...CONNECTOR_TOOLS, ...recipeTools(userId, config) } : {}),
  };
}
