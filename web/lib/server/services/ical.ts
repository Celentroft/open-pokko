import ICAL from "ical.js";
import { privateFetch } from "../tailnet";
import { day, object, type Service, text, type Values } from "./types";

// N'importe quel agenda, par son lien iCal : Outlook, iCloud, Pronote, Moodle, Classroom, un club de sport…
// En lecture seule : le lien ne permet pas d'écrire.

const MAX_BYTES = 8_000_000;
const MAX_EVENTS = 80;

const cache = new Map<string, { at: number; body: string }>();

export async function loadCalendar(link: string) {
  const url = link.replace(/^webcals?:\/\//i, "https://");
  const known = cache.get(url);
  if (known && Date.now() - known.at < 5 * 60_000) return known.body;
  let response;
  try {
    response = await privateFetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  } catch {
    throw new Error("Ce lien d’agenda ne répond pas.");
  }
  if (!response.ok) throw new Error(`Ce lien d’agenda est refusé (${response.status}) : recopie-le depuis ton agenda.`);
  const body = await response.text();
  if (body.length > MAX_BYTES) throw new Error("Cet agenda est trop gros.");
  if (!/^\s*BEGIN:VCALENDAR/i.test(body.replace(/^﻿/, ""))) throw new Error("Ce lien n’est pas un agenda iCal (il se termine souvent par .ics).");
  if (cache.size > 50) cache.clear();
  cache.set(url, { at: Date.now(), body });
  return body;
}

export type CalendarEvent = { title: string; start: string; end: string; allDay?: boolean; free?: boolean; location?: string; description?: string };

// Les événements entre deux dates, répétitions comprises.
export function readCalendar(body: string, from: Date, to: Date): CalendarEvent[] {
  const root = new ICAL.Component(ICAL.parse(body.replace(/^﻿/, "")) as any);
  for (const zone of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone as any);
  const events = new Map<string, any>();
  const moved: any[] = [];
  for (const item of root.getAllSubcomponents("vevent")) {
    const event = new ICAL.Event(item);
    if (String(item.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") continue;
    if (event.isRecurrenceException()) moved.push(event);
    else events.set(`${event.uid}|${events.size}`, event);
  }
  // Une séance déplacée remplace celle de la série.
  for (const exception of moved) [...events.values()].find((e) => e.uid === exception.uid)?.relateException(exception);
  const found: { at: number; event: CalendarEvent }[] = [];
  const add = (event: any, start: any, end: any) => {
    const [a, b] = [start.toJSDate(), end.toJSDate()];
    // Un événement d'une journée « finit » le lendemain à minuit.
    if (b < from || a > to || (start.isDate && b.getTime() === from.getTime())) return;
    found.push({
      at: a.getTime(),
      event: {
        title: event.summary || "(sans titre)",
        start: start.isDate ? start.toString() : a.toISOString(),
        end: start.isDate ? end.toString() : b.toISOString(),
        ...(start.isDate ? { allDay: true } : {}),
        // « Disponible » dans l'agenda : l'événement ne prend pas la place d'autre chose.
        ...(String(event.component.getFirstPropertyValue("transp") ?? "").toUpperCase() === "TRANSPARENT" ? { free: true } : {}),
        ...(event.location ? { location: event.location } : {}),
        ...(event.description ? { description: String(event.description).slice(0, 400) } : {}),
      },
    });
  };
  for (const event of events.values()) {
    if (!event.startDate) continue;
    if (!event.isRecurring()) {
      add(event, event.startDate, event.endDate);
      continue;
    }
    const iterator = event.iterator();
    // Une vieille série quotidienne avance vite ; on s'arrête de toute façon.
    for (let i = 0, next = iterator.next(); next && i < 20_000; i++, next = iterator.next()) {
      if (next.toJSDate() > to) break;
      const one = event.getOccurrenceDetails(next);
      add(one.item, one.startDate, one.endDate);
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.event);
}

export const ICAL_LINK: Service = {
  async check(v: Values) {
    if (!/^(https?|webcals?):\/\//i.test(v.url)) throw new Error("Colle le lien de ton agenda : il commence par https:// ou webcal://.");
    readCalendar(await loadCalendar(v.url), new Date(), new Date());
  },
  tools: [
    {
      name: "list_events",
      title: "Voir les événements",
      description: "Les événements de cet agenda entre deux dates (par défaut : les 7 prochains jours) : cours, devoirs, rendez-vous… Lecture seule.",
      schema: object({ from: text("Date de début, ex. 2026-03-14"), to: text("Date de fin, comprise"), search: text("Mot à chercher") }),
      readOnly: true,
      async run(v, a) {
        const from = day(a.from, new Date());
        const to = a.to ? new Date(day(a.to, from).getTime() + 86_400_000 - 1) : new Date(from.getTime() + 7 * 86_400_000);
        const word = String(a.search ?? "").toLowerCase();
        const events = readCalendar(await loadCalendar(v.url), from, to).filter((e) => !word || `${e.title} ${e.location ?? ""} ${e.description ?? ""}`.toLowerCase().includes(word));
        const zone = process.env.TZ || "Europe/Paris";
        const local = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        if (!events.length) return "Aucun événement sur cette période.";
        let list: any[] = events.slice(0, MAX_EVENTS).map((e) => (e.allDay ? e : { ...e, start: local(e.start), end: local(e.end), startsAt: e.start, endsAt: e.end }));
        // Un emploi du temps d'école est long : sans les descriptions, le résultat tient en entier (et la frise s'affiche).
        if (JSON.stringify(list).length > 10_000) list = list.map(({ description, ...e }) => e);
        while (list.length > 10 && JSON.stringify(list).length > 11_000) list = list.slice(0, Math.floor(list.length * 0.8));
        return list;
      },
    },
  ],
};
