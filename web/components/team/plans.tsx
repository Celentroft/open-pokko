"use client";

import { useState } from "react";
import { CalendarCheck, CalendarPlus, CalendarSearch } from "lucide-react";
import { Problem } from "@/components/team/friends";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { clock, list } from "@/lib/format";
import { fromServer, language, t } from "@/lib/i18n";
import { icsFile } from "@/lib/ics";
import { cn } from "@/lib/utils";

// Les dates demandées à des amis (lib/server/friends.ts) : qui a répondu, choisir, voir ce qui est calé.
// `day` (ce qu'il y a dans mon agenda ce jour-là) ne sort jamais d'ici.

type Guest = { id: string; name: string; answer: number[] | null; refused: boolean; problem: string | null };
type Plan = { id: string; what: string; minutes: number; status: "open" | "set"; chosen: number | null; expiresAt: number; expired: boolean; slots: { start: number; past: boolean; day?: string; send?: string }[]; guests: Guest[]; cancel: { to: string[]; text: string } };

const date = (start: number) => {
  const label = new Date(start).toLocaleDateString(language() === "fr" ? "fr-FR" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const duration = (minutes: number) => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && (minutes >= 60 ? String(minutes % 60).padStart(2, "0") : `${minutes} min`)].filter(Boolean).join(" ");
const hours = (plan: Plan, start: number) => `${clock(start)} – ${clock(start + plan.minutes * 60_000)}`;
const who = (plan: Plan) => list(plan.guests.map((g) => g.name));
const waiting = (plan: Plan) => (plan.expired ? [] : plan.guests.filter((g) => g.answer === null && !g.problem));

function save(plan: Plan) {
  const url = URL.createObjectURL(new Blob([icsFile({ id: plan.id, title: `${plan.what} (${who(plan)})`, start: plan.slots[plan.chosen].start, minutes: plan.minutes })], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: `${plan.what.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "rendez-vous"}.ics` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Ce qui va partir, mot pour mot.
export function Letter({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <span className="mt-1 block rounded-[14px] bg-muted px-3.5 py-2.5 text-foreground">
      <span className="block text-caption text-ink-3">{t("À {0}, sur Discord", to)}</span>
      <span className="mt-0.5 block whitespace-pre-line [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}

function PlanCard({ plan, onChange }: { plan: Plan; onChange: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState("");

  async function act(action: string, body: object, key = action) {
    setBusy(key);
    try {
      const { problems = [] } = await api("friends", "POST", { action, id: plan.id, ...body });
      if (problems.length) toast(t("Un message n’est pas arrivé"), { tone: "error", detail: problems.map(fromServer).join(" ") });
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
    setBusy("");
  }
  async function choose(i: number) {
    const told = plan.guests.filter((g) => g.answer?.includes(i));
    const others = plan.guests.filter((g) => !told.includes(g));
    const ok = await confirm({
      title: t("{0}, c’est bon ?", date(plan.slots[i].start)),
      body: <><Letter to={list(told.map((g) => g.name))}>{plan.slots[i].send}</Letter>{others.length > 0 && <span className="mt-2 block text-caption">{t("{0} ne recevra rien : ce moment n’est pas coché.", list(others.map((g) => g.name)))}</span>}</>,
      action: t("Envoyer"),
      cancel: t("Retour"),
    });
    if (ok) await act("choose", { slot: i }, `s${i}`);
  }
  async function cancel() {
    const { to, text } = plan.cancel;
    const ok = await confirm({
      title: t("Annuler « {0} » ?", plan.what),
      body: to.length ? <Letter to={list(to)}>{text}</Letter> : t("Les questions sans réponse sont effacées de Discord. Rien d’autre n’est envoyé."),
      action: to.length ? t("Annuler et envoyer") : t("Annuler la date"),
      cancel: t("Garder"),
      danger: true,
    });
    if (ok) await act("drop", {});
  }

  const problems = plan.guests.filter((g) => g.problem);
  const head = "grid size-9 shrink-0 place-items-center rounded-full";
  if (plan.status === "set") {
    const { start } = plan.slots[plan.chosen];
    const coming = plan.guests.filter((g) => g.answer?.includes(plan.chosen));
    return (
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
        <span className={cn(head, "bg-green-tint text-green")}><CalendarCheck size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-ui font-semibold [overflow-wrap:anywhere]">{t("{0} avec {1}", plan.what, list(coming.map((g) => g.name)))}</p>
          <p className="text-caption text-ink-2">{date(start)}, {hours(plan, start)}</p>
          {coming.filter((g) => g.problem).map((g) => <Problem key={g.id}>{fromServer(g.problem)}</Problem>)}
        </div>
        <span className="flex gap-1.5 max-sm:w-full max-sm:justify-end">
          <Button size="sm" variant="ghost" busy={busy === "drop"} onClick={cancel}>{t("Annuler")}</Button>
          <Button size="sm" onClick={() => save(plan)}><CalendarPlus size={14} /> {t("Mettre dans mon agenda")}</Button>
        </span>
      </div>
    );
  }

  const left = waiting(plan);
  const fits = (i: number) => plan.guests.filter((g) => g.answer?.includes(i));
  const shown = plan.slots.map((slot, i) => ({ slot, i, yes: fits(i) })).filter((x) => !x.slot.past);
  const best = Math.max(0, ...shown.map((x) => x.yes.length));
  const some = plan.guests.some((g) => g.answer?.length);
  const replied = plan.guests.some((g) => g.answer);
  const detail = left.length
    ? t("On attend {0}, jusqu’au {1} à {2}", list(left.map((g) => g.name)), date(plan.expiresAt).toLowerCase(), clock(plan.expiresAt))
    : best ? t("À toi de choisir.")
    : some ? t("Les moments qui allaient sont passés.")
    : replied ? t("Aucun moment ne va. Redemande à ton Pok avec d’autres dates.")
    : plan.expired ? t("Pas de réponse à temps.") : "";
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className={cn(head, "bg-active text-ink-2")}><CalendarSearch size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-ui [overflow-wrap:anywhere]"><span className="font-semibold">{plan.what}</span> {t("avec {0}", who(plan))} <span className="whitespace-nowrap text-ink-3">· {duration(plan.minutes)}</span></p>
          {detail && <p className="text-caption text-ink-2">{detail}</p>}
          {problems.map((g) => <Problem key={g.id}>{fromServer(g.problem)}</Problem>)}
        </div>
      </div>
      {/* Quand plus personne ne doit répondre, seuls les moments qui vont aident à choisir. */}
      {(left.length > 0 || best > 0) && (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[14px] bg-muted">
          {shown.filter((x) => left.length || x.yes.length).map(({ slot, i, yes }) => (
            <li key={i} className="flex min-h-11 items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1">
                <span className={cn("block text-ui", yes.length || !replied ? "font-medium" : "text-ink-3")}>{date(slot.start)}</span>
                <span className="block text-caption tabular-nums text-ink-3">{hours(plan, slot.start)}{slot.day !== undefined && <span className="text-warning"> · {slot.day || t("Journée prise")}</span>}</span>
              </span>
              {plan.guests.length > 1 && yes.length > 0 && <span className="shrink-0 text-right text-caption text-ink-3 max-sm:max-w-[84px]">{yes.length === plan.guests.length ? t("Tout le monde peut") : list(yes.map((g) => g.name))}</span>}
              {yes.length > 0 && <Button size="sm" variant={yes.length === best ? "primary" : undefined} disabled={!!busy} busy={busy === `s${i}`} onClick={() => choose(i)}>{t("Choisir")}</Button>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex justify-end">
        <Button size="sm" variant="ghost" busy={busy === "drop"} onClick={cancel}>{t("Annuler")}</Button>
      </div>
    </div>
  );
}

// À moi de jouer : plus personne à attendre.
export const needsMe = (plan: Plan) => plan.status === "open" && !waiting(plan).length;

// Sur l'accueil et dans l'agenda. Rien à montrer : rien du tout.
export function Plans({ plans, className, onChange }: { plans: Plan[]; className?: string; onChange: () => Promise<void> }) {
  if (!plans.length) return null;
  return (
    <section className={cn("w-full", className)} style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <SectionTitle>{t("Entre amis")}</SectionTitle>
      <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
        {plans.map((plan) => <PlanCard key={`${plan.id}${plan.status}`} plan={plan} onChange={onChange} />)}
      </div>
    </section>
  );
}
