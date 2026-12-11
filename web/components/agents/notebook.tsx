"use client";

import { SwitchRow } from "@/components/ui/switch";
import { AGENT_TYPES } from "@/lib/agents";
import { clock, dayLabel, longDate, of } from "@/lib/format";
import { t } from "@/lib/i18n";

const CAN = [t("Chercher sur le web"), t("Lire une page web"), "Retenir", "Te rappeler", t("Réunir la bande")];
const CARD = "rounded-[16px] bg-muted px-3.5 py-3 text-body";
const TITLE = "text-body font-semibold text-muted-foreground";

// Le carnet : ce que le Pok sait, ce qu'il doit te rappeler, ce qu'il peut faire.
export function Notebook({ agent, memories, reminders, onAgenda, menu, onBrowser, onComputer, computers = [], onPickComputer }: { computers?: any[]; onPickComputer?: (id: string) => void; onComputer?: () => void; onBrowser?: () => void; agent: any; memories: any[]; reminders: any[]; onAgenda?: () => void; menu: React.ReactNode }) {
  const tools = AGENT_TYPES[agent.type]?.tools !== "none";
  return (
    <aside aria-label={t("Carnet {0}", of(agent.name))} className="hidden w-[300px] shrink-0 flex-col gap-[22px] overflow-y-auto rounded-[30px] border-2 border-border bg-surface p-[22px] lg:flex">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[21px] font-bold leading-7">{t("Le carnet")} {of(agent.name)}</h2>
        {menu}
      </div>
      {!agent.shared && (
        <>
          <section className="flex flex-col gap-2">
            <h3 className={TITLE}>{t("Il sait que…")}</h3>
            {memories.slice(0, 6).map((m) => (
              <p key={m.id} className={CARD}>{m.text}</p>
            ))}
            {!memories.length && <p className="text-ui text-ink-3">{tools ? t("Rien pour l’instant. Dis-lui « retiens que… »") : t("Il ne prend pas de notes.")}</p>}
          </section>
          <section className="flex flex-col gap-2">
            <h3 className={TITLE}>{t("À te rappeler")}</h3>
            {reminders.slice(0, 4).map((r) => (
              <button key={r.id} onClick={onAgenda} className={`${CARD} text-left hover:bg-accent`}>
                {r.text} · {dayLabel(r.at) === "Aujourd’hui" ? clock(r.at) : longDate(r.at)}
              </button>
            ))}
            {!reminders.length && <p className="text-ui text-ink-3">{t("Rien de prévu.")}</p>}
          </section>
        </>
      )}
      {onBrowser && tools && (
        <SwitchRow className="shrink-0" title={t("Navigateur")} description={t("Il va sur le web et tu vois son écran.")} checked={agent.browser} onChange={onBrowser} />
      )}
      {onComputer && tools && (
        <SwitchRow className="shrink-0" title={t("Ordinateur")} description={t("Il travaille sur ton PC ou dans son propre terrier.")} checked={agent.computer} onChange={onComputer} />
      )}
      {onPickComputer && tools && agent.computer && computers.length > 1 && (
        <label className="flex shrink-0 flex-col gap-1.5 text-ui font-medium">
          {t("Quel ordinateur ?")}
          <select className="field" value={agent.computerId ?? ""} onChange={(e) => onPickComputer(e.target.value)}>
            <option value="">{t("Tous")}</option>
            {computers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.burrow ? t(" (terrier)") : ""}</option>
            ))}
          </select>
        </label>
      )}
      <section className="flex flex-col gap-2">
        <h3 className={TITLE}>{t("Il peut")}</h3>
        <div className="flex flex-wrap gap-2 text-ui">
          {(tools ? [...(agent.computer && onComputer ? [t("Utiliser un ordinateur")] : []), ...(agent.browser ? [t("Naviguer sur le web")] : []), ...CAN] : ["Discuter"]).map((label) => (
            <span key={label} className="rounded-full border-2 border-border px-3 py-1.5">{label}</span>
          ))}
        </div>
      </section>
    </aside>
  );
}
