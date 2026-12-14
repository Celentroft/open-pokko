// Un service branché par une clé ou une adresse, dont Open-Pokko appelle lui-même l'API.
export type Values = Record<string, string>;
export type ServiceTool = { name: string; title: string; description: string; schema: object; readOnly: boolean; run: (values: Values, args: any) => Promise<unknown> };
// `check` échoue si les réglages sont faux ; il peut les compléter.
export type Service = { check: (values: Values) => Promise<Values | void>; tools: ServiceTool[] };

export const text = (description: string) => ({ type: "string", description });
export const object = (properties: object, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
export const day = (value: unknown, fallback: Date) => {
  if (!value) return fallback;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? `${value}T00:00:00` : String(value));
  if (Number.isNaN(date.getTime())) throw new Error("Date invalide : utilise 2026-03-14.");
  return date;
};
