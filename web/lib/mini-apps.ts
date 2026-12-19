// Mini-apps : ce que le navigateur et le serveur partagent. Une page écrite par un Pok, gardée avec ses données.

// Les données d'une app : ce qu'elle range dans localStorage, clé par clé. `null` : la clé est effacée.
export type Values = Record<string, string>;
export type Changes = Record<string, string | null>;

// Les mêmes limites que dans la cage (public/mini-app.html).
export const MAX_DATA = 1_000_000;
export const MAX_KEYS = 500;
export const MAX_KEY = 200;

export const ICONS = ["🏋️", "🏃", "🧘", "⚽", "💧", "😴", "🥗", "🍳", "🛒", "💰", "📈", "🧾", "✅", "📅", "⏱️", "🍅", "📝", "📚", "🎓", "🌍", "✈️", "🏡", "🧹", "🪴", "🐶", "👶", "🎂", "🎁", "🎮", "🎲", "🎵", "🎬", "📷", "🚗", "🚲", "🔧", "💡", "❤️", "🌦️", "🧩"];

// Une seule émoji, quelle qu'elle soit (drapeaux et couleurs de peau compris).
const EMOJI = new RegExp("^\\p{RGI_Emoji}$", "v");
export const isIcon = (text: unknown): text is string => typeof text === "string" && EMOJI.test(text);

// Ce qu'une app veut écrire, tel qu'il arrive : il vient d'un code hostile. null si ce n'est pas ce qu'on attend.
// Deux fois MAX_KEYS : une app pleine peut effacer toutes ses clés et en écrire autant d'autres.
export function readChanges(value: unknown): Changes | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  if (!entries.length || entries.length > 2 * MAX_KEYS) return null;
  let size = 0;
  for (const [key, text] of entries) {
    if (key.length > MAX_KEY || (text !== null && typeof text !== "string")) return null;
    if (text !== null) size += key.length + text.length;
  }
  return size <= MAX_DATA ? Object.fromEntries(entries) : null;
}

// Une page montrée sans rien y exécuter (la miniature du chat) : on retire ce qui contacterait Internet rien qu'en s'affichant.
export const still = (html: string) => html.replace(/<(?:iframe|frame|object|embed|link)(?=[\s/>]|$)[^>]*>?/gi, "<!---->");

type Draft = { rev: number; changes: Changes; before: Changes; sent?: Changes };
export type Sync = "saved" | "saving" | "offline" | "clash" | "refused";

// Relie une app ouverte à ses données sur le serveur. Chaque écriture part tout de suite, puis les suivantes par paquets de plus
// en plus espacés. `rev` compte les enregistrements : si un autre appareil a écrit entre-temps, le serveur refuse et renvoie
// ses données. Des clés différentes se mélangent toutes seules ; la même clé écrite des deux côtés, on demande à la personne.
export class AppData {
  state: Sync = "saved";
  error = "";
  rev: number;
  on: {
    send: (base: number, changes: Changes, closing: boolean) => Promise<{ rev: number; data?: Values }>;
    // Ce qui n'est pas encore parti, gardé sur cet appareil.
    draft: (draft: Draft | null) => void;
    changed: () => void;
    // Les données ne sont plus celles que l'app a en mémoire : il faut la relancer.
    fresh: () => void;
  };
  private pending = new Map<string, string | null>();
  private data: Map<string, string>;
  private theirs: { rev: number; data: Values } | null = null;
  // Parti, mais la réponse s'est perdue : enregistré ou pas ? On renvoie la même chose jusqu'à le savoir. Retrouvée sur le
  // serveur, c'est la nôtre, pas celle d'un autre appareil.
  private sent: Map<string, string | null> | null = null;
  private insist = false; // « ce que j'ai ici » l'emporte, même si l'autre appareil a encore écrit depuis
  private hurry = false; // on s'en va : la suite part sans attendre
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  private streak = 0;
  private last = 0;

  constructor(rev: number, data: Values, on: AppData["on"], draft?: Draft | null) {
    this.rev = rev;
    this.on = on;
    this.data = new Map(Object.entries(data));
    if (!draft) return;
    this.pending = new Map(Object.entries(draft.changes));
    if (draft.rev !== rev) {
      // On se remet là où l'appareil en était, puis on découvre ce qui a changé ailleurs.
      this.data = overlay(this.data, Object.entries(draft.before));
      this.sent = draft.sent ? new Map(Object.entries(draft.sent)) : null;
      this.meet({ rev, data }, false);
    }
    this.plan();
  }

  get values(): Values {
    return Object.fromEntries(overlay(this.data, this.pending));
  }
  get idle() {
    return !this.busy && !this.pending.size;
  }

  write(changes: Changes) {
    for (const [key, value] of Object.entries(changes)) this.pending.set(key, value);
    if (this.pending.size && ["saved", "refused"].includes(this.state)) this.set("saving");
    this.plan();
  }

  // La page se ferme ou passe derrière : on envoie ce qui reste, et on le garde ici au cas où.
  close() {
    this.hurry = true;
    this.save();
    void this.push(true);
  }

  // L'app est supprimée : plus rien à envoyer.
  stop() {
    clearTimeout(this.timer);
    this.pending.clear();
    this.write = () => {};
  }

  // Un autre appareil a écrit, et rien n'attend ici : on prend ses données.
  take(rev: number, data: Values) {
    if (!this.idle || rev <= this.rev) return;
    this.rev = rev;
    this.data = new Map(Object.entries(data));
    this.on.fresh();
  }

  // Écrit des deux côtés : la personne a choisi.
  choose(mine: boolean) {
    if (!this.theirs) return;
    this.rev = this.theirs.rev;
    this.data = new Map(Object.entries(this.theirs.data));
    this.theirs = null;
    if (!mine) this.pending.clear();
    this.insist = mine;
    this.set("saved");
    this.save();
    this.on.fresh();
    this.plan();
  }

  private set(state: Sync, error = "") {
    if (state === this.state && error === this.error) return;
    this.state = state;
    this.error = error;
    this.on.changed();
  }

  private save() {
    const keys = [...this.pending.keys()];
    this.on.draft(keys.length ? { rev: this.rev, changes: Object.fromEntries(this.pending), before: Object.fromEntries(keys.map((k) => [k, this.data.get(k) ?? null])), ...(this.sent && { sent: Object.fromEntries(this.sent) }) } : null);
  }

  private plan(wait?: number) {
    if (!this.pending.size || this.busy || this.theirs || this.state === "refused") return;
    // La première écriture part aussitôt ; une app qui écrit sans arrêt ralentit jusqu'à une fois toutes les dix secondes.
    if (Date.now() - this.last > 15_000) this.streak = 0;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.push(), wait ?? (this.hurry ? 0 : Math.max(0, this.last + (this.streak && Math.min(10_000, 700 * 1.4 ** this.streak)) - Date.now())));
  }

  private async push(closing = false) {
    if (!this.pending.size || this.busy || this.theirs || this.state === "refused") return;
    clearTimeout(this.timer);
    this.busy = true;
    this.streak++;
    this.last = Date.now();
    const sent = (this.sent ??= new Map(this.pending));
    this.save();
    let wait: number | undefined;
    if (this.state !== "offline") this.set("saving");
    try {
      const answer = await this.on.send(this.rev, Object.fromEntries(sent), closing);
      if (answer.data) this.meet(answer as { rev: number; data: Values });
      else {
        this.rev = answer.rev;
        this.data = overlay(this.data, sent);
        for (const [key, value] of sent) if (this.pending.get(key) === value) this.pending.delete(key);
        this.insist = false;
        if (this.state === "offline") this.streak = 0; // le serveur est revenu : la suite part aussitôt
        this.sent = null;
        this.set(this.pending.size ? "saving" : "saved");
      }
    } catch (error) {
      // Refusé pour de bon (app supprimée, session fermée) ; sinon le serveur reviendra, on réessaie.
      if (error.status >= 400 && error.status < 500 && error.status !== 429) {
        this.sent = null;
        this.set("refused", error.message);
      } else this.set("offline", error.message);
      wait = Math.min(30_000, 2000 * 1.5 ** Math.min(this.streak, 8));
    }
    this.busy = false;
    this.save();
    this.plan(wait);
    this.hurry = false;
  }

  // Un autre appareil a écrit depuis. Seules les clés changées des deux côtés posent une question.
  private meet(theirs: { rev: number; data: Values }, running = true) {
    const there = new Map(Object.entries(theirs.data));
    for (const [key, value] of this.pending) if ((there.get(key) ?? null) === value) this.pending.delete(key);
    const ours = this.sent ? overlay(this.data, this.sent) : this.data;
    this.sent = null;
    if (!this.insist && [...this.pending.keys()].some((key) => there.get(key) !== this.data.get(key) && there.get(key) !== ours.get(key))) {
      this.theirs = theirs;
      return this.set("clash");
    }
    this.rev = theirs.rev;
    this.data = there;
    this.set("saved");
    // Rien de neuf pour l'app : la relancer ne ferait que déranger.
    if (running && (there.size !== ours.size || [...there].some(([key, value]) => ours.get(key) !== value))) this.on.fresh();
  }
}

function overlay(data: Map<string, string>, changes: Iterable<[string, string | null]>) {
  const next = new Map(data);
  for (const [key, value] of changes) value === null ? next.delete(key) : next.set(key, value);
  return next;
}
