import { BROWSER_TOOLS } from "./browser";
import { COMPUTER_TOOLS, computersOf, DESKTOP_TOOLS } from "./computer";
import { connectorTools } from "./mcp";

// Les outils propres à un Pok, en plus des outils intégrés : ses connecteurs, son navigateur, ses ordinateurs.
export function extraTools(userId: number, row: any): Record<string, any> {
  const config = JSON.parse(row.config);
  const computers = config.computer ? computersOf(userId, config) : [];
  return {
    ...connectorTools(userId, row.id),
    ...(config.browser ? BROWSER_TOOLS : {}),
    ...(computers.length ? COMPUTER_TOOLS : {}),
    ...(computers.some((c) => c.desktop) ? DESKTOP_TOOLS : {}),
  };
}
