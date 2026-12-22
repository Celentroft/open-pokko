import type { StreamResult, TokenUsage } from "@/lib/types";
import { activeProvider, getProvider, isBadToolCall, isCutOff, modelFor, openStream, readStream } from "./ai";
import { isTooLarge, shrinkBudget } from "./budget";
import { getSetting, setSetting } from "./db";

// Plusieurs fournisseurs à la suite : si le principal coupe, refuse ou atteint sa limite, le suivant répond.
// Seuls ceux que l'admin a choisis comme secours servent : les messages ne partent jamais ailleurs sans son accord.

export type Trouble = "limit" | "key" | "credit" | "down" | "size" | "other";

// Le temps pendant lequel on ne dérange plus un fournisseur en panne. Le reste ne tient qu'à la requête.
const REST: Partial<Record<Trouble, number>> = { limit: 60_000, key: 10 * 60_000, credit: 10 * 60_000, down: 60_000 };
const MAX_REST = 60 * 60_000;
// Avec un secours prêt, on n'attend plus la fin d'une limite : on change.
const PATIENCE = 3000;

export function troubleKind(error: any): Trouble {
  if (isTooLarge(error)) return "size";
  if (error?.status === 429) return "limit";
  if (error?.status === 401 || error?.status === 403) return "key";
  if (error?.status === 402) return "credit";
  // Sans code : la réponse s'est cassée en route.
  if (!error?.status || error.status >= 500 || isCutOff(error)) return "down";
  return "other";
}

const troubles = (): Map<string, { kind: Trouble; message: string; at: number; until: number }> => (globalThis.__pokkoTroubles ??= new Map());
export const troubleOf = (id: string) => {
  const trouble = troubles().get(id);
  return trouble && trouble.until > Date.now() ? trouble : null;
};
export const recovered = (id: string) => void troubles().delete(id);

export function noteTrouble(id: string, error: any) {
  const kind = troubleKind(error);
  const rest = REST[kind];
  if (!rest) return;
  const asked = kind === "limit" ? (error.retryAfter ?? rest) : rest;
  troubles().set(id, { kind, message: String(error.message).slice(0, 300), at: Date.now(), until: Date.now() + Math.min(MAX_REST, Math.max(5000, asked)) });
}

// ── L'ordre de passage ──────────────────────────────────
export const backups = (): string[] => getSetting("backups", []);

export function setBackup(id: string, on: boolean) {
  const rest = backups().filter((b) => b !== id);
  setSetting("backups", on ? [...rest, id] : rest);
}

export function moveBackup(id: string, step: number) {
  const order = backups();
  const at = order.indexOf(id);
  const to = at + Math.sign(step);
  if (at === -1 || to < 0 || to >= order.length) return;
  [order[at], order[to]] = [order[to], order[at]];
  setSetting("backups", order);
}

// Le nouveau principal quitte les secours ; l'ancien y prend sa place, pour que la chaîne reste entière.
export function swapBackup(next: string, previous?: string) {
  const order = backups();
  const at = order.indexOf(next);
  if (at === -1) return;
  if (previous && previous !== next && !order.includes(previous)) order[at] = previous;
  else order.splice(at, 1);
  setSetting("backups", order);
}

// `first` : le fournisseur choisi pour un Pok. Il passe devant ; s'il tombe, le principal et ses secours prennent le relais.
function lineup(first?: string): any[] {
  const main = activeProvider();
  const line = main ? [main, ...backups().filter((id) => id !== main.id).map(getProvider).filter(Boolean)] : [];
  const pinned = first && getProvider(first);
  return pinned ? [pinned, ...line.filter((p) => p.id !== pinned.id)] : line;
}

// Le relais d'une réponse : `provider` répond, `fail(error)` passe au suivant (faux s'il n'y en a plus).
export function relay(first?: string) {
  const line = lineup(first);
  const failed = new Map<string, any>();
  // Tous ont échoué, mais l'un n'est que saturé : on finit par l'attendre, comme s'il était seul.
  let waiting = false;
  const ready = (p) => !failed.has(p.id) && !troubleOf(p.id);
  const pick = () => line.find(ready) ?? line.find((p) => !failed.has(p.id));
  const self = {
    provider: pick(),
    // Un autre peut répondre tout de suite.
    get spare() {
      return !waiting && line.some((p) => p !== self.provider && ready(p));
    },
    get patience() {
      return self.spare ? PATIENCE : undefined;
    },
    // Pour le dire sous la réponse, quand ce n'est pas le principal qui parle.
    get handover() {
      const main = line[0];
      if (!main || self.provider === main) return undefined;
      return { from: main.name, to: self.provider.name, why: failed.has(main.id) ? troubleKind(failed.get(main.id)) : (troubleOf(main.id)?.kind ?? "other") };
    },
    fail(error: any) {
      noteTrouble(self.provider.id, error);
      failed.set(self.provider.id, error);
      let next = pick();
      if (!next && !waiting && line.length > 1) {
        next = line.find((p) => troubleKind(failed.get(p.id)) === "limit");
        waiting = true;
      }
      if (!next) return false;
      self.provider = next;
      return true;
    },
    ok: () => recovered(self.provider.id),
    // L'erreur à montrer quand personne n'a répondu.
    explain(error: any): Error {
      if (failed.size < 2) return error;
      return new Error(`Aucun fournisseur n'a répondu. ${line.filter((p) => failed.has(p.id)).map((p) => `${p.name} : ${failed.get(p.id).message}`).join(" · ")}`);
    },
  };
  return self;
}

// Une question courte, sans outils : discussions, votes, pilotage. Passe aussi d'un fournisseur à l'autre.
// `whole` : le texte part en entier ou pas du tout (du code à réécrire, par exemple).
// `careful` : pour du code. Peu de fantaisie ; et un modèle qui a tout dépensé à réfléchir, sans rien répondre, réfléchit moins.
export async function ask(wanted: string, { messages, signal, whole, careful }: { messages: any[]; signal?: AbortSignal; whole?: boolean; careful?: boolean }): Promise<{ text: string; usage?: TokenUsage | null; model: string }> {
  const line = relay();
  if (!line.provider) throw new Error("Aucun fournisseur IA n'est configuré.");
  let brief = false;
  for (let shrinks = 0; ; ) {
    const { provider } = line;
    const model = modelFor(provider, wanted);
    let stream;
    try {
      const tuning = careful ? { temperature: 0.3, ...(brief && { reasoning_effort: "low" }) } : undefined;
      stream = await openStream(provider, { model, messages, signal, whole, patience: line.patience, tuning });
      const out: StreamResult = {};
      let text = "";
      for await (const part of readStream(stream.response, out)) if (part.type === "text") text += part.text;
      line.ok();
      if (careful && !brief && !text.replace(/<think>[\s\S]*/, "").trim()) {
        brief = true;
        continue;
      }
      return { text, usage: out.usage, model };
    } catch (error) {
      if (signal?.aborted || isBadToolCall(error)) throw error;
      if (isTooLarge(error) && shrinks < 2 && shrinkBudget(provider, model, error, stream?.sent)) {
        shrinks++;
        continue;
      }
      if (!line.fail(error)) throw line.explain(error);
      shrinks = 0;
    }
  }
}
