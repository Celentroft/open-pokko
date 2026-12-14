import { ICAL_LINK } from "./services/ical";
import { MAIL } from "./services/mail";
import type { Service } from "./services/types";
import { WEB_APIS } from "./services/web-apis";

export const SERVICES: Record<string, Service> = { mail: MAIL, "calendar-link": ICAL_LINK, ...WEB_APIS };

export async function callService(config: { service: string; values: any }, name: string, args: any) {
  const tool = SERVICES[config.service]?.tools.find((t) => t.name === name);
  if (!tool) throw new Error("Outil inconnu.");
  const result = await tool.run(config.values, args ?? {});
  return typeof result === "string" ? result : JSON.stringify(result, null, 1);
}
