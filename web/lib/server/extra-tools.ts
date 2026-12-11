import { BROWSER_TOOLS } from "./browser";
import { COMPUTER_TOOLS } from "./computer";
import { listComputers } from "./devices";
import { connectorTools } from "./mcp";

// Les outils propres à un Pok, en plus des outils intégrés : ses connecteurs, son navigateur, ses ordinateurs.
export function extraTools(userId: number, row: any): Record<string, any> {
  const config = JSON.parse(row.config);
  return {
    ...connectorTools(userId, row.id),
    ...(config.browser ? BROWSER_TOOLS : {}),
    ...(config.computer && listComputers(userId).length ? COMPUTER_TOOLS : {}),
  };
}
