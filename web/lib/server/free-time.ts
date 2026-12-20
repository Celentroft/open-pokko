import { db } from "./db";
import { askGoogle } from "./google";
import { decrypt } from "./secret";
import { loadCalendar, readCalendar } from "./services/ical";

// Les moments libres de l'utilisateur, d'après ses agendas. Tout se calcule à l'heure de l'instance (TZ).

const DAY_MS = 864e5;
const MAX_SLOTS = 6;
const FAR_DAYS = 180;
// On ne propose pas un moment trop proche : personne n’aurait le temps de répondre.
const SOON_MS = 2 * 3600e3;

export const zone = () => process.env.TZ || "Europe/Paris";
const wall = (time: number) => Date.parse(`${new Date(time).toLocaleString("sv-SE", { timeZone: zone() }).replace(" ", "T")}Z`);
export const dayOf = (time: number) => new Date(time).toLocaleDateString("sv-SE", { timeZone: zone() });
// Des dates sans heure : un jour de changement d'heure dure 23 ou 25 heures, pas 24.
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

// « 2026-12-19 » à « 20:00 », à l'heure de l'instance. Deux passes : le décalage se lit à l'heure trouvée, pas à côté.
export function instant(day: string, time: string) {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  const near = wanted - (wall(wanted) - wanted);
  return wanted - (wall(near) - near);
}

// ── Ce que dit l'agenda ──

export type Busy = { known: boolean; events: { start: number; end: number }[]; days: { title: string; from: string; to: string }[] };

// Google n'en renvoie que 50 à la fois : une période trop remplie se lit en deux.
async function googleEvents(row: any, from: Date, to: Date): Promise<any[]> {
  const found = (await askGoogle(row, "list_events", { from: from.toISOString(), to: to.toISOString() })) as any[];
  if (found.length < 50 || to.getTime() - from.getTime() < 2 * DAY_MS) return found;
  const middle = new Date((from.getTime() + to.getTime()) / 2);
  return [...(await googleEvents(row, from, middle)), ...(await googleEvents(row, middle, to))];
}

// Les agendas que ce Pok a le droit de lire. `known` : il y en a au moins un, et tous ont répondu.
export async function busy(userId: number, agentId: string, first: string, last: string): Promise<Busy> {
  const [from, to] = [new Date(instant(addDays(first, -1), "00:00")), new Date(instant(addDays(last, 2), "00:00"))];
  const rows = (db().prepare("SELECT * FROM connectors WHERE user_id = ? AND catalog IN ('calendar-link', 'google-calendar')").all(userId) as any[]).filter(
    (row) => (!row.agents || JSON.parse(row.agents).includes(agentId)) && JSON.parse(row.modes).list_events !== "off",
  );
  const all = await Promise.all(
    rows.map(async (row) => {
      try {
        return row.catalog === "google-calendar" ? await googleEvents(row, from, to) : readCalendar(await loadCalendar(JSON.parse(decrypt(row.config)).values.url), from, to);
      } catch {
        return null;
      }
    }),
  );
  const taken = all.flatMap((list) => list ?? []).filter((e: any) => e.start && !e.free);
  const whole = (e: any) => String(e.start).length === 10;
  return {
    known: rows.length > 0 && all.every(Boolean),
    events: taken.filter((e: any) => !whole(e)).map((e: any) => ({ start: Date.parse(e.start), end: Date.parse(e.end) || Date.parse(e.start) + 3600e3 })),
    // Une journée entière « finit » le lendemain.
    days: taken.filter(whole).map((e: any) => ({ title: String(e.title ?? ""), from: e.start, to: e.end > e.start ? e.end : addDays(e.start, 1) })),
  };
}

// ── Les moments à proposer ──

const STARTS: Record<string, string[]> = { matin: ["10:00", "09:00", "11:00"], midi: ["12:30", "12:00", "13:00"], "après-midi": ["15:00", "14:00", "16:00", "17:00"], soir: ["20:00", "19:00", "18:30", "21:00"] };
export const MOMENTS = Object.keys(STARTS);

const simple = (text: unknown) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Le moment de la journée : donné par le modèle, sinon deviné d'après ce qu'ils veulent faire.
export function readMoment(said: unknown, what = ""): string | undefined {
  for (const text of [simple(said), simple(what)]) {
    if (/apres[- ]?midi|afternoon|gouter/.test(text)) return "après-midi";
    if (/\bsoir|evening|night|nuit|\bcine|cinema|movie|diner|dinner|resto|apero|concert/.test(text)) return "soir";
    if (/\bmidi\b|dejeuner|lunch|brunch|noon/.test(text)) return "midi";
    if (/\bmatin|morning|petit[- ]dej|breakfast/.test(text)) return "matin";
  }
}

const WEEK = [["dimanche", "sunday"], ["lundi", "monday"], ["mardi", "tuesday"], ["mercredi", "wednesday"], ["jeudi", "thursday"], ["vendredi", "friday"], ["samedi", "saturday"]];
// Un jour : une date, ou « demain », « vendredi » comme l'utilisateur l'a dit. `base` : le premier jour possible.
function readDay(said: string, base: string, today: string) {
  const date = said.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (date && !Number.isNaN(Date.parse(date))) return date;
  if (/^(aujourd|today|ce soir|tonight)/.test(said)) return today;
  if (/^(apres[- ]?demain)/.test(said)) return addDays(today, 2);
  if (/^(demain|tomorrow)/.test(said)) return addDays(today, 1);
  const wanted = WEEK.findIndex((names) => names.some((n) => said.startsWith(n)));
  if (wanted < 0) throw new Error("Date invalide : écris-la AAAA-MM-JJ.");
  return addDays(base, (wanted - weekday(base) + 7) % 7);
}
// « La semaine prochaine », « ce week-end » : les deux bords d'un coup.
function period(said: string, today: string): [string, string] | null {
  const monday = addDays(today, ((1 - weekday(today) + 7) % 7) || 7);
  if (/semaine (pro|suiv)|next week/.test(said)) return [monday, addDays(monday, 6)];
  if (/week-?\s?end/.test(said)) return weekday(today) === 0 ? [today, today] : [addDays(monday, -2), addDays(monday, -1)];
  if (/cette semaine|this week/.test(said)) return [today, addDays(monday, -1)];
  return null;
}

// Du premier au dernier jour possible, quoi que dise le modèle.
export function readRange(from: unknown, to: unknown, now = Date.now()): { from: string; to: string } {
  const today = dayOf(now);
  const [a, b] = [simple(from), simple(to)];
  const whole = period(a, today) ?? (a ? null : period(b, today));
  let [first, last] = whole ?? [a ? readDay(a, today, today) : addDays(today, 1), ""];
  if (first < today) first = today;
  if (!whole) last = b ? (period(b, today)?.[1] ?? readDay(b, first, today)) : addDays(first, 14);
  // Un petit modèle se croit souvent une autre année : il faut lui redonner la date du jour.
  if (last < today || first > addDays(today, FAR_DAYS)) throw new Error(`Ces dates ne vont pas : nous sommes le ${today}. Donne une date dans les six prochains mois, ou n'en donne pas.`);
  if (last < first) last = addDays(first, 14);
  return { from: first, to: last > addDays(first, 60) ? addDays(first, 60) : last };
}

// « 120 », « 2h30 », « 90 min ».
export function readMinutes(said: unknown) {
  const text = String(said ?? "").trim();
  const hours = text.match(/^(\d+(?:[.,]\d+)?)\s*h(?:eures?|ours?)?\s*(\d{1,2})?/i);
  const minutes = hours ? Number(hours[1].replace(",", ".")) * 60 + Number(hours[2] ?? 0) : parseInt(text, 10);
  return Math.min(720, Math.max(15, Math.round(minutes) || 120));
}

// Les moments libres, des jours différents d'abord. Un événement sur la journée entière (anniversaire, vacances…)
// n'empêche pas de sortir : ces jours-là passent en dernier, et `day` dit à l'utilisateur ce qu'il y a.
export function freeSlots({ events, days }: Pick<Busy, "events" | "days">, { from, to, minutes, moment }: { from: string; to: string; minutes: number; moment?: string }, now = Date.now()) {
  const found: { start: number; rank: number; day?: string }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekend = [0, 6].includes(weekday(day));
    const moments = moment ? [moment] : weekend ? ["soir", "après-midi"] : ["soir"];
    const whole = days.find((d) => d.from <= day && day < d.to);
    moments.forEach((name, rank) => {
      const start = STARTS[name].map((time) => instant(day, time)).find((s) => s > now + SOON_MS && !events.some((e) => e.start < s + minutes * 60_000 && e.end > s));
      if (start) found.push({ start, rank: rank + (whole ? 10 : 0), ...(whole ? { day: whole.title } : {}) });
    });
  }
  return found.sort((a, b) => a.rank - b.rank || a.start - b.start).slice(0, MAX_SLOTS).sort((a, b) => a.start - b.start).map(({ start, day }) => ({ start, ...(day !== undefined ? { day } : {}) }));
}
