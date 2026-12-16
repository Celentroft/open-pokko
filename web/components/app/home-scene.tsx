"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUp, Hourglass, MessagesSquare, Rocket } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { pickPok } from "@/components/app/place";
import { clock, dayLabel, excerpt } from "@/lib/format";
import { t, translateApproval } from "@/lib/i18n";
import { agentStatus, lastFailed } from "@/lib/status";
import { cn } from "@/lib/utils";

// L'accueil sur téléphone : la bande qui vit sur sa scène, ce qui attend maintenant (accords à donner,
// missions finies, prochain rendez-vous), et le champ « Demande à la bande » sous le pouce.
// La liste des conversations reste en dessous (components/app/roster.tsx).

const ASLEEP = 3 * 3600_000;
const FRESH = 12 * 3600_000;

type Mood = "working" | "thinking" | "waiting" | "done" | "blocked" | "offline" | "available";

export function hello(now = new Date()) {
  const h = now.getHours();
  return h < 5 ? t("Bonne nuit") : h < 12 ? t("Bonjour") : h < 18 ? t("Bon après-midi") : t("Bonsoir");
}

export function Scene({ agents, threads, activity, pendingFor, unread, onGo }: { agents: any[]; threads: Record<string, any[]>; activity: Record<string, string | null>; pendingFor: (id: string) => number; unread: (id: string) => boolean; onGo: (id: string) => void }) {
  const now = Date.now();
  // Ceux qui ont quelque chose à dire d'abord, puis les plus récents. Six au plus : la scène reste lisible.
  const cast = agents
    .map((a) => {
      const thread = threads[a.id] ?? [];
      const busy = activity[a.id] ?? (a.busy ? "thinking" : null);
      const status = agentStatus(a, { activity: busy, pending: pendingFor(a.id), failed: lastFailed(thread) });
      const last = thread.at(-1)?.time ?? 0;
      const fresh = unread(a.id);
      let mood: Mood = status.mood as Mood;
      if (mood === "available" && fresh) mood = "done";
      const asleep = mood === "available" && now - last > ASLEEP;
      const rank = { working: 0, thinking: 0, waiting: 1, done: 2, blocked: 3, available: 4, offline: 5 }[mood] ?? 4;
      return { agent: a, mood, asleep, label: asleep ? t("Fait la sieste") : status.label, rank, last };
    })
    .sort((x, y) => x.rank - y.rank || y.last - x.last)
    .slice(0, 6);
  if (!cast.length) return null;
  return (
    <div className="scene relative mx-3 mt-1 flex h-[168px] items-end justify-around overflow-hidden rounded-[24px] px-2 pb-9">
      <span aria-hidden className="scene-ground" />
      {cast.map(({ agent, mood, asleep, label }, i) => (
        <button
          key={agent.id}
          onClick={() => onGo(agent.id)}
          aria-label={`${agent.name} · ${label}`}
          className="scene-actor relative flex min-w-0 flex-col items-center"
          style={{ animationDelay: `${120 + i * 90}ms` }}
        >
          <Bubble mood={mood} asleep={asleep} count={pendingFor(agent.id)} />
          <AgentAvatar agent={agent} size={i === 0 && cast.length < 5 ? 58 : 48} mood={asleep ? "offline" : mood === "done" ? "available" : mood} className={cn(asleep && "scene-asleep", mood === "done" && "scene-hop")} />
          <span aria-hidden className="scene-shadow" />
          <span className="absolute -bottom-6 max-w-[72px] truncate text-micro text-muted-foreground">{agent.name}</span>
        </button>
      ))}
    </div>
  );
}

function Bubble({ mood, asleep, count }: { mood: Mood; asleep: boolean; count: number }) {
  const base = "absolute -top-7 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-micro font-bold";
  if (mood === "working" || mood === "thinking")
    return (
      <span aria-hidden className={cn(base, "scene-dots flex gap-[3px] bg-surface ring-1 ring-border")}>
        <i /><i /><i />
      </span>
    );
  if (mood === "waiting") return <span aria-hidden className={cn(base, "bg-[#F59E0B] text-black")}>{count > 1 ? count : "!"}</span>;
  if (mood === "done") return <span aria-hidden className={cn(base, "bg-foreground text-background")}>•</span>;
  if (mood === "blocked") return <span aria-hidden className={cn(base, "bg-destructive text-white")}>?</span>;
  if (asleep) return <span aria-hidden className="scene-z absolute -top-6 text-caption italic text-ink-3">z<sup>z</sup></span>;
  return null;
}

// Ce qui attend maintenant : les accords à donner d'abord, puis les missions finies, puis le prochain rendez-vous.
export function NowCards({ agents, approvals, messages, agenda, unread, onGo, onDecide }: { agents: any[]; approvals: any[]; messages: any[]; agenda: any; unread: (id: string) => boolean; onGo: (id: string) => void; onDecide: (id: number, approve: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const owner = (id: string) => agents.find((a) => a.id === id);
  const asks = approvals.filter((a) => a.status === "pending" && owner(a.agentId)).slice(0, 3).map((a) => translateApproval(a));
  const finished = useMemo(
    () =>
      messages
        .filter((m) => m.from === "agent" && m.via === "mission" && now - m.time < FRESH && unread(m.agentId) && owner(m.agentId))
        .slice(-2)
        .reverse(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, now, agents],
  );
  const today = (at: number) => dayLabel(at) === t("Aujourd’hui");
  const next = [
    ...agenda.reminders.filter((r) => today(r.at) && r.at > now).map((r) => ({ at: r.at, time: clock(r.at), text: r.text, icon: Hourglass })),
    ...agenda.missions.filter((m) => today(m.nextAt) && m.nextAt > now).map((m) => ({ at: m.nextAt, time: clock(m.nextAt), text: m.title, icon: Rocket })),
  ].sort((a, b) => a.at - b.at)[0];
  const meeting = !next && agenda.meetings.find((m) => m.time >= clock(now));
  if (!asks.length && !finished.length && !next && !meeting) return null;

  async function decide(id: number, approve: boolean) {
    setBusy(id);
    try {
      await onDecide(id, approve);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label={t("Maintenant")} className="flex flex-col gap-2 px-3 pt-8">
      {asks.map((a, i) => {
        const pok = owner(a.agentId);
        const help = a.tool === "computer_web_help";
        return (
          <article key={a.id} className="now-card now-warn" style={{ animationDelay: `${i * 70}ms` }}>
            <header className="flex items-center gap-2">
              <AgentAvatar agent={pok} size={20} />
              <span className="text-caption font-semibold">{pok.name}</span>
              <span className="min-w-0 truncate text-caption text-muted-foreground">{help ? t("a besoin d’un coup de main") : t("attend ton accord")}</span>
            </header>
            <p className="mt-2 rounded-[12px] bg-background px-3 py-2 text-caption">{a.title}</p>
            <div className="mt-2.5 flex gap-1.5">
              {!help && (
                <button disabled={busy === a.id} onClick={() => decide(a.id, true)} className="h-8 rounded-full bg-foreground px-3.5 text-caption font-medium text-background disabled:opacity-50">
                  {t("Valider")}
                </button>
              )}
              <button onClick={() => onGo(a.agentId)} className="h-8 rounded-full bg-accent px-3.5 text-caption font-medium">{t("Voir")}</button>
              {!help && (
                <button disabled={busy === a.id} onClick={() => decide(a.id, false)} className="h-8 rounded-full px-3 text-caption text-muted-foreground disabled:opacity-50">
                  {t("Refuser")}
                </button>
              )}
            </div>
          </article>
        );
      })}
      {finished.map((m, i) => {
        const pok = owner(m.agentId);
        return (
          <button key={m.id} onClick={() => onGo(m.agentId)} className="now-card text-left" style={{ animationDelay: `${(asks.length + i) * 70}ms` }}>
            <span className="flex items-center gap-2">
              <AgentAvatar agent={pok} size={20} />
              <span className="text-caption font-semibold">{pok.name}</span>
              <span className="text-caption text-muted-foreground">{t("a fini sa mission")}</span>
              <span className="ml-auto text-micro tabular-nums text-ink-3">{clock(m.time)}</span>
            </span>
            <span className="mt-1.5 line-clamp-3 block text-caption">{excerpt(m.text ?? "", 220)}</span>
          </button>
        );
      })}
      {(next || meeting) && (
        <div className="now-card flex items-center gap-2.5 py-2.5 text-caption">
          {next ? <next.icon size={15} className="shrink-0 text-ink-3" /> : <MessagesSquare size={15} className="shrink-0 text-ink-3" />}
          <span className="min-w-0 flex-1 truncate font-medium">{next ? next.text : t("Réunion de la bande")}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{next ? next.time : meeting.time}</span>
        </div>
      )}
    </section>
  );
}

// Le champ de la bande, sous le pouce : le Pok qui va répondre apparaît pendant qu'on écrit.
export function AskBar({ agents, onAsk }: { agents: any[]; onAsk: (agent: any, text: string) => void }) {
  const [text, setText] = useState("");
  const target = pickPok(text, agents);
  if (!agents.length) return null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || !target) return;
        onAsk(target, text.trim());
        // La question part dans la conversation : au retour, le champ est vide.
        setText("");
      }}
      className="ask-bar sticky bottom-2 z-10 mx-1 mb-1 mt-auto flex h-[52px] items-center gap-2.5 rounded-full border border-border pl-2.5 pr-1.5"
    >
      {target && <AgentAvatar key={target.id} agent={target} size={28} className="ask-pok" />}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={target && text.trim() ? t("{0} va répondre…", target.name) : t("Demande à la bande…")}
        aria-label={t("Demande à la bande")}
        enterKeyHint="send"
        className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3"
      />
      <button type="submit" disabled={!text.trim() || !target} aria-label={t("Envoyer")} className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity disabled:opacity-30">
        <ArrowUp size={18} />
      </button>
    </form>
  );
}
