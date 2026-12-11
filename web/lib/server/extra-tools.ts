import { BROWSER_TOOLS } from "./browser";
import { connectorTools } from "./mcp";

// Les outils propres à un Pok, en plus des outils intégrés : ses connecteurs et son navigateur.
export function extraTools(userId: number, row: any): Record<string, any> {
  return { ...connectorTools(userId, row.id), ...(JSON.parse(row.config).browser ? BROWSER_TOOLS : {}) };
}
