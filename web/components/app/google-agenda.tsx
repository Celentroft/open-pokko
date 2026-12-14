"use client";

import { useEffect, useState } from "react";
import { MapPin, TriangleAlert } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import google from "@/components/app/logos/google-calendar.png";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/page";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { api } from "@/lib/client";
import { clock } from "@/lib/format";
import { fromServer, language, t } from "@/lib/i18n";

const Logo = ({ size }: { size: number }) => <img src={google.src} width={size} height={size} alt="" className="shrink-0" />;

// Une journée entière n'a pas d'heure : midi évite qu'elle glisse au jour d'avant.
const startOf = (event: any) => new Date(event.start.length === 10 ? `${event.start}T12:00` : event.start);
function dayOf(date: Date) {
  const label = date.toDateString() === new Date().toDateString() ? t("Aujourd’hui") : date.toLocaleDateString(language(), { weekday: "long", day: "numeric", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Qui peut brancher Google Agenda, et ce qu'il manque pour ça. Le Pok fait tout dans le navigateur
// piloté par Pokko Nest ; l'utilisateur se connecte et autorise.
function helper(agents: any[], computers: any[]) {
  const ready = computers.filter((c) => c.web && c.online && !c.paused);
  const able = agents.filter((a) => !offlineReason(a) && !a.untrusted && AGENT_TYPES[a.type]?.tools !== "none" && (!a.computerId || ready.some((c) => c.id === a.computerId)));
  if (!ready.length) return { missing: computers.some((c) => !c.burrow && c.online) ? "browser" : computers.some((c) => !c.burrow) ? "offline" : "computer" };
  const agent = able.find((a) => a.computer) ?? able[0];
  return agent ? { agent } : { missing: "pok" };
}
const MISSING = {
  computer: t("Un Pok s’occupe de tout, dans un navigateur qu’il pilote sur ton ordinateur. Il faut d’abord relier ton ordinateur avec Pokko Nest."),
  offline: t("Un Pok s’occupe de tout, sur ton ordinateur. Ouvre d’abord Pokko Nest dessus."),
  browser: t("Presque prêt : dans Pokko Nest, active « Navigateur » pour que tes Poks puissent faire la configuration."),
  pok: t("Il te faut un Pok réveillé, avec des outils, pour faire la configuration."),
};

export function GoogleAgenda({ agents, computers, isAdmin, onAsk, onAllow, onComputers }: { agents: any[]; computers: any[]; isAdmin: boolean; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onComputers: () => void }) {
  const [calendar, setCalendar] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    const load = () => api("calendar").then((c) => here && setCalendar(c), () => {});
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => {
      here = false;
      clearInterval(timer);
    };
  }, []);

  if (!calendar) return null;

  const { agent, missing }: { agent?: any; missing?: string } = helper(agents, computers);
  async function connect() {
    setBusy(true);
    if (!agent.computer) await onAllow(agent);
    onAsk(agent, t("Branche Google Agenda"));
  }

  if (calendar.status === "on") {
    const days: { label: string; events: any[] }[] = [];
    for (const event of calendar.events) {
      const label = dayOf(startOf(event));
      if (days.at(-1)?.label !== label) days.push({ label, events: [] });
      days.at(-1).events.push(event);
    }
    return (
      <section>
        <SectionTitle><span className="flex items-center gap-2"><Logo size={16} /> {t("Google Agenda")}</span></SectionTitle>
        {!days.length && <p className="rounded-card border border-border px-4 py-3 text-ui text-muted-foreground">{t("Rien dans les 7 prochains jours.")}</p>}
        {days.length > 0 && (
          <ul className="divide-y divide-border rounded-card border border-border">
            {days.map((day) => (
              <li key={day.label} className="flex gap-4 px-4 py-3 max-sm:flex-col max-sm:gap-1.5">
                <span className="w-36 shrink-0 text-ui text-muted-foreground">{day.label}</span>
                <ul className="flex min-w-0 flex-1 flex-col gap-2">
                  {day.events.map((event) => (
                    <li key={event.id} className="flex gap-3 text-ui">
                      <span className="w-14 shrink-0 tabular-nums text-muted-foreground">{event.start.length === 10 ? t("Journée") : clock(startOf(event).getTime())}</span>
                      <span className="min-w-0">
                        <span className="block font-medium [overflow-wrap:anywhere]">{event.title || t("(sans titre)")}</span>
                        {event.location && <span className="flex items-center gap-1 text-caption text-ink-3"><MapPin size={12} className="shrink-0" /> <span className="truncate">{event.location}</span></span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (calendar.status === "error") {
    return (
      <section className="flex items-start gap-3 rounded-card border border-warning/30 px-4 py-3">
        <TriangleAlert size={17} className="mt-0.5 shrink-0 text-warning" />
        <div className="min-w-0">
          <p className="text-ui font-medium">{t("Google Agenda ne répond pas")}</p>
          <p className="mt-0.5 text-caption text-muted-foreground">{fromServer(calendar.error)}</p>
        </div>
      </section>
    );
  }

  // Seul l'administrateur peut brancher un service.
  if (!isAdmin) return null;
  return (
    <section className="flex items-center gap-4 rounded-panel border border-border bg-surface p-4 max-sm:flex-col max-sm:items-start">
      <span className="grid size-12 shrink-0 place-items-center rounded-card bg-muted"><Logo size={26} /></span>
      <div className="min-w-0 flex-1">
        <h2 className="text-title font-semibold">{t("Ajoute ton Google Agenda")}</h2>
        <p className="mt-0.5 text-ui text-muted-foreground">
          {missing ? MISSING[missing] : agent.computer ? t("{0} fait toute la configuration devant toi. Tu n’as qu’à te connecter et autoriser.", agent.name) : t("{0} fait toute la configuration devant toi. Il aura accès à ton ordinateur, dans les limites choisies dans Pokko Nest.", agent.name)}
        </p>
      </div>
      {agent ? (
        <Button variant="primary" busy={busy} onClick={connect} className="shrink-0"><AgentAvatar agent={agent} size={18} /> {t("Confier à {0}", agent.name)}</Button>
      ) : missing !== "pok" ? (
        <Button onClick={onComputers} className="shrink-0">{missing === "computer" ? t("Relier mon ordinateur") : t("Voir mes ordinateurs")}</Button>
      ) : null}
    </section>
  );
}
