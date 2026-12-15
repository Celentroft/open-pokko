// Le compte donné par l'utilisateur en confiant une tâche (« Confier à… ») : adresse et, s'il le veut,
// mot de passe. Gardé en mémoire 30 minutes, jamais en base, JAMAIS envoyé au modèle : seuls les outils
// de connexion s'en servent, et seulement sur la page officielle du fournisseur (Google, Microsoft).

type Account = { email: string; password: string; until: number };

const TTL = 30 * 60_000;
const store = (): Map<string, Account> => ((globalThis as any).__pokkoAccounts ??= new Map());
const key = (userId: number, agentId: string) => `${userId}:${agentId}`;

export function giveAccount(userId: number, agentId: string, email: string, password: string) {
  store().set(key(userId, agentId), { email, password, until: Date.now() + TTL });
}

export function givenAccount(userId: number, agentId?: string): Account | null {
  if (!agentId) return null;
  const found = store().get(key(userId, agentId));
  if (found && found.until < Date.now()) store().delete(key(userId, agentId));
  return found && found.until >= Date.now() ? found : null;
}

// Une fois la tâche finie, le mot de passe est oublié.
export function forgetAccount(userId: number, agentId?: string) {
  if (agentId) store().delete(key(userId, agentId));
}
