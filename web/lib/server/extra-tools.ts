import { BROWSER_TOOLS } from "./browser";
import { COMPUTER_TOOLS, computersOf, DESKTOP_TOOLS, WEB_TOOLS } from "./computer";
import { CONNECTOR_TOOLS } from "./connector-tools";
import { MAIL_TOOLS } from "./mailbox";
import { connectorTools } from "./mcp";
import { recipeTools } from "./recipes";
import { SIGNIN_TOOLS } from "./signin";

// Les outils propres à un Pok, en plus des outils intégrés : ses connecteurs, son navigateur, ses ordinateurs.
export function extraTools(userId: number, row: any): Record<string, any> {
  const config = JSON.parse(row.config);
  const computers = config.computer ? computersOf(userId, config) : [];
  return {
    ...connectorTools(userId, row.id),
    ...(config.browser ? BROWSER_TOOLS : {}),
    ...(computers.length ? COMPUTER_TOOLS : {}),
    ...(computers.some((c) => c.desktop) ? DESKTOP_TOOLS : {}),
    ...(computers.some((c) => c.burrow) ? MAIL_TOOLS : {}),
    ...(computers.some((c) => c.web) ? { ...WEB_TOOLS, ...SIGNIN_TOOLS, ...CONNECTOR_TOOLS, ...recipeTools(userId, config) } : {}),
  };
}
