"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { AGENT_TYPES } from "@/lib/agents";
import { t } from "@/lib/i18n";

// Les « @Nom » d'un texte, reconnus parmi les Poks qu'on connaît (leurs noms peuvent contenir des espaces).
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function mentionPattern(agents: any[]) {
  const names = agents.map((a) => a.name).filter(Boolean).sort((a, b) => b.length - a.length);
  return names.length ? new RegExp(`@(${names.map(escape).join("|")})(?![\\p{L}\\p{N}_-])`, "giu") : null;
}

export type Part = { text: string; agent?: any };

export function splitMentions(text: string, agents: any[]): Part[] {
  const pattern = mentionPattern(agents);
  if (!pattern) return [{ text }];
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const start = m.index!;
    if (start > 0 && /[\p{L}\p{N}]/u.test(text[start - 1])) continue; // « mail@pip » n'est pas une mention
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: m[0], agent: agents.find((a) => a.name.toLowerCase() === m[1].toLowerCase()) });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Les teintes de la puce suivent la couleur du Pok, lisibles sur n'importe quel fond (même la bulle orange).
const chipStyle = (color: string) => ({
  background: `color-mix(in srgb, ${color} 30%, #fff)`,
  color: `color-mix(in srgb, ${color} 55%, #000)`,
});

// Fiche qui s'ouvre au survol (ou au focus au clavier), posée à côté de la puce sans être coupée par le défilement.
function Card({ agent, at }: { agent: any; at: { x: number; y: number; above: boolean } }) {
  const type = AGENT_TYPES[agent.type];
  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[80] w-[260px] rounded-card border-2 border-line bg-surface p-3.5 shadow-raised"
      style={{ left: at.x, top: at.y, transform: at.above ? "translateY(-100%)" : undefined, animation: "mention-card 140ms var(--ease-out) both" }}
    >
      <div className="flex items-center gap-3">
        <AgentAvatar agent={agent} size={44} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold leading-5 text-ink">{agent.name}</p>
          <p className="truncate text-caption text-ink-3">
            {type?.label ?? "Pok"} · {agent.paused ? t("endormi") : t("réveillé")}
          </p>
        </div>
      </div>
      {type?.hint && <p className="mt-2.5 text-caption text-ink-2">{type.hint}</p>}
    </div>,
    document.body,
  );
}

export function Mention({ agent, children }: { agent: any; children: React.ReactNode }) {
  const [at, setAt] = useState<null | { x: number; y: number; above: boolean }>(null);
  const el = useRef<HTMLSpanElement>(null);
  function open() {
    const r = el.current!.getBoundingClientRect();
    const above = r.top > 170;
    setAt({ x: Math.max(8, Math.min(r.left, window.innerWidth - 268)), y: above ? r.top - 8 : r.bottom + 8, above });
  }
  return (
    <>
      <span
        ref={el}
        tabIndex={0}
        onMouseEnter={open}
        onMouseLeave={() => setAt(null)}
        onFocus={open}
        onBlur={() => setAt(null)}
        className="cursor-pointer rounded-[6px] px-[3px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand"
        style={chipStyle(agent.color)}
      >
        {children}
      </span>
      {at && <Card agent={agent} at={at} />}
    </>
  );
}

// Un texte envoyé, ses mentions en couleur.
export function Mentioned({ text, agents }: { text: string; agents: any[] }) {
  const parts = useMemo(() => splitMentions(text, agents), [text, agents]);
  return (
    <>
      {parts.map((p, i) =>
        p.agent ? (
          <Mention key={i} agent={p.agent}>{p.text}</Mention>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

// Dans la zone de saisie : le texte colorié, posé sous le champ, au même endroit au pixel près.
export function MentionMirror({ text, agents }: { text: string; agents: any[] }) {
  const parts = useMemo(() => splitMentions(text, agents), [text, agents]);
  return (
    <>
      {parts.map((p, i) =>
        p.agent ? (
          <span key={i} className="rounded-[6px] [box-decoration-break:clone]" style={{ background: `color-mix(in srgb, ${p.agent.color} 30%, transparent)`, color: `color-mix(in srgb, ${p.agent.color} 70%, #fff)` }}>
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
      {/* Une dernière ligne vide doit garder sa hauteur, comme dans le champ. */}
      {"\n"}
    </>
  );
}

// Les Poks cités : ils débarquent dans la conversation et repartent quand tout est dit.
export type Guest = { agent: any; leaving?: boolean };

export function GuestStage({ guests }: { guests: Guest[] }) {
  if (!guests.length) return null;
  return (
    <div className="flex flex-wrap items-end gap-4 self-start pl-1" aria-live="polite">
      {guests.map(({ agent, leaving }, i) => (
        <div key={agent.id} className={`guest ${leaving ? "guest-leaving" : "guest-arriving"}`} style={{ animationDelay: leaving ? `${i * 90}ms` : `${i * 140}ms` }}>
          <div className="guest-hop" style={{ animationDelay: `${i * 300}ms` }}>
            <AgentAvatar agent={agent} size={46} mood={leaving ? "available" : "working"} />
          </div>
          <span className="mt-1 block text-center text-micro font-medium text-ink-3">{leaving ? t("{0} repart", agent.name) : t("{0} débarque !", agent.name)}</span>
        </div>
      ))}
    </div>
  );
}
