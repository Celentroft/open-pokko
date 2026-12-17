"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Minus } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { BehaviourFields, IdentityFields } from "@/components/agents/agent-form";
import { LivePok } from "@/components/brand/live-pok";
import { POK_COLORS, Pok, Wordmark, type PokMood } from "@/components/brand/pok";
import { Channel } from "@/components/settings/agents-panel";
import { RegistrationToggle } from "@/components/settings/instance-panel";
import { ProvidersPanel } from "@/components/settings/providers-panel";
import { ThemePicker } from "@/components/settings/theme-picker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { DEFAULT_CONFIG, randomLook } from "@/lib/agents";
import { api } from "@/lib/client";
import { randomName } from "@/lib/names";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Chaque étape a son Pok : il change de couleur et de tête.
const BOT_PLATFORMS = ["telegram", "discord", "slack", "teams"];
const BOT_LABELS = { telegram: "Telegram", discord: "Discord", slack: "Slack", teams: "Teams" };

const STEPS: { id: string; label: string; title: string; text: string; color: string; mood: PokMood }[] = [
  { id: "instance", label: t("Identité"), title: t("Salut, moi c’est Pip !"), text: t("Tu es l’admin de cette instance. On fait les présentations ?"), color: POK_COLORS.coral, mood: "smile" },
  { id: "theme", label: t("Apparence"), title: t("Mets-toi à l’aise"), text: t("Choisis tes couleurs. Tout change en direct."), color: POK_COLORS.amber, mood: "happy" },
  { id: "ai", label: t("Cerveau"), title: t("Il nous faut un cerveau"), text: t("N’importe quel service compatible OpenAI. Tu pourras en ajouter d’autres."), color: POK_COLORS.mint, mood: "wow" },
  { id: "agent", label: t("Pok"), title: t("Fais éclore ton premier Pok"), text: t("Un nom, une tête, un rôle. Il vivra sur ce serveur."), color: POK_COLORS.sky, mood: "happy" },
  { id: "bots", label: t("Bots"), title: t("On papote où ?"), text: t("Telegram, Discord, Slack, Teams, ou simplement dans l’app. Facultatif."), color: POK_COLORS.amber, mood: "smile" },
  { id: "access", label: t("C’est parti"), title: t("Tout le monde est prêt !"), text: t("Un dernier réglage, et tu entres chez toi."), color: POK_COLORS.coral, mood: "happy" },
];
const KEY = "pokko-onboarding-step";
// Apparition échelonnée : chaque bloc arrive un peu après le précédent.
const enter = (i) => ({ animation: `fade-up 450ms var(--ease-out) ${80 + i * 70}ms both` });

function Summary({ items }: { items?: any }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
      {items.map(({ label, value, done }, i) => (
        <li key={label} className="flex items-center gap-3 px-4 py-3.5 text-ui" style={enter(i + 2)}>
          <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", done ? "bg-success/15 text-success" : "bg-muted text-ink-3")}>
            {done ? <Check size={12} strokeWidth={2.5} /> : <Minus size={12} />}
          </span>
          <span className="flex-1 text-muted-foreground">{label}</span>
          <span className="min-w-0 truncate text-right font-medium">{value}</span>
        </li>
      ))}
    </ul>
  );
}

export function Onboarding({ data, reload, onTheme, onDone }: { data?: any; reload?: any; onTheme?: (...args: any[]) => any; onDone?: (...args: any[]) => any }) {
  const [index, setIndex] = useState(() => (typeof window === "undefined" ? 0 : Math.min(STEPS.length - 1, Number(sessionStorage.getItem(KEY) ?? 0))));
  const first = data.agents[0];
  const [name, setName] = useState(data.instance.name);
  const [userName, setUserName] = useState(data.user.name);
  // Aucun Pok n'est créé d'office : cette étape crée le premier (nom et apparence tirés au sort).
  const [agent, setAgent] = useState(() => first ?? { ...DEFAULT_CONFIG, ...randomLook(), shape: "pebble", name: randomName() });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const optional = (step.id === "ai" && !data.ai.ready) || (step.id === "bots" && !BOT_PLATFORMS.some((p) => first?.[p]));

  function goTo(i) {
    setIndex(i);
    setError("");
    sessionStorage.setItem(KEY, String(i));
  }

  async function next(event) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step.id === "instance") {
        if (!name.trim() || !userName.trim()) throw new Error(t("Les deux noms sont nécessaires."));
        await api("instance", "PATCH", { name });
        await api("account", "PATCH", { name: userName });
      }
      if (step.id === "agent") {
        if (!agent.name.trim()) throw new Error(t("Donne un nom à ton Pok."));
        if (first) await api(`agents/${first.id}`, "PATCH", { config: agent });
        else await api("agents", "POST", { config: agent });
      }
      if (last) {
        await api("instance", "PATCH", { setupDone: true });
        sessionStorage.removeItem(KEY);
        // Sortie en fondu avant d'entrer dans l'app.
        setLeaving(true);
        await new Promise((r) => setTimeout(r, 650));
        await reload();
        return onDone();
      }
      await reload();
      goTo(index + 1);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-background text-foreground" style={leaving ? { animation: "onb-out 650ms var(--ease-out) both" } : { animation: "fade-in 600ms ease-out both" }}>
      {/* En-tête : logo et fil des étapes */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-4 px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5">
          <Pok size={24} />
          <Wordmark className="text-title max-sm:hidden" />
        </div>
        <ol className="flex items-center gap-1.5" aria-label={t("Étape {0} sur {1}", index + 1, STEPS.length)}>
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                disabled={i >= index}
                onClick={() => goTo(i)}
                aria-label={s.label}
                aria-current={i === index ? "step" : undefined}
                className="grid h-6 place-items-center px-0.5"
              >
                <span
                  className={cn("block h-1.5 rounded-full transition-all duration-500", i === index ? "w-6" : "w-1.5", i <= index ? "bg-foreground" : "bg-border-strong")}
                />
              </button>
            </li>
          ))}
        </ol>
      </header>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-4 sm:px-10">
        <div key={step.id} className="m-auto flex w-full max-w-2xl shrink-0 flex-col items-center py-6">
          {/* Le Pok de l'étape */}
          <div style={{ animation: "hop 600ms var(--ease-out) both" }}>
            <LivePok color={step.color} mood={step.mood} size={84} />
          </div>
          <h1 className="mt-4 text-center text-hero font-semibold tracking-[-0.025em]" style={enter(1)}>{step.title}</h1>
          <p className="mt-1.5 max-w-md text-center text-muted-foreground" style={enter(2)}>{step.text}</p>

          <section className="mt-8 w-full" style={enter(3)}>
            <div className="rounded-panel border border-border bg-sidebar p-5 sm:p-7">
              {step.id === "instance" && (
                <form onSubmit={next} className="flex flex-col gap-6">
                  <Field label={t("Ton prénom ou pseudo")}>
                    {(p) => <input {...p} className="field h-11 text-body" value={userName} maxLength={40} autoFocus onChange={(e) => setUserName(e.target.value)} />}
                  </Field>
                  <Field label={t("Nom de l’instance")} hint={t("Affiché sous le logo, pour toi et les autres membres.")}>
                    {(p) => <input {...p} className="field h-11 text-body" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}
                  </Field>
                  <button type="submit" hidden />
                </form>
              )}
              {step.id === "theme" && <ThemePicker theme={data.user.theme} onChange={onTheme} compact />}
              {step.id === "ai" && <ProvidersPanel data={data} onChange={reload} />}
              {step.id === "agent" &&
                <div className="flex flex-col gap-10">
                  <IdentityFields config={agent} onChange={setAgent} />
                  <BehaviourFields config={agent} onChange={setAgent} ai={data.ai} compact />
                </div>}
              {step.id === "bots" &&
                (first ? (
                  <div className="flex flex-col gap-3">
                    {BOT_PLATFORMS.map((p) => <Channel key={p} agent={first} platform={p} onChange={reload} />)}
                  </div>
                ) : (
                  <p className="text-muted-foreground">{t("Crée d’abord un Pok.")}</p>
                ))}
              {step.id === "access" && (
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col items-center gap-3 text-center" style={enter(1)}>
                    <div className="flex -space-x-3">
                      {data.agents.map((a, i) => (
                        <span key={a.id} className="rounded-full ring-2 ring-sidebar" style={{ animation: `pop-in 500ms var(--ease-out) ${300 + i * 120}ms both` }}>
                          <AgentAvatar agent={a} size={48} />
                        </span>
                      ))}
                    </div>
                    <p className="text-ui text-muted-foreground">{t("Tes Poks sont en place.")}</p>
                  </div>
                  <Summary
                    items={[
                      { label: t("Instance"), value: data.instance.name, done: true },
                      { label: t("Fournisseur IA"), value: data.ai.ready ? `${data.ai.name} · ${data.ai.defaultModel}` : t("Plus tard"), done: data.ai.ready },
                      { label: t("Premier Pok"), value: agent?.name ?? "—", done: !!agent },
                      { label: t("Bots"), value: BOT_PLATFORMS.filter((p) => first?.[p]).map((p) => BOT_LABELS[p]).join(", ") || t("Aucun"), done: BOT_PLATFORMS.some((p) => first?.[p]) },
                    ]}
                  />
                  <RegistrationToggle
                    open={data.instance.registrationOpen}
                    onChange={async (registrationOpen) => {
                      await api("instance", "PATCH", { registrationOpen });
                      await reload();
                    }}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Pied : actions, centrées */}
      <footer className="relative z-10 flex shrink-0 flex-col items-center gap-2 px-6 pb-[calc(24px+var(--safe-bottom))] pt-3">
        <p role="alert" className="text-caption text-destructive empty:hidden">{error}</p>
        <div className="flex items-center gap-3">
          {index > 0 && (
            <Button variant="ghost" onClick={() => goTo(index - 1)} size="lg">
              <ArrowLeft size={18} /> {t("Retour")}
            </Button>
          )}
          {optional ? (
            <Button onClick={() => goTo(index + 1)} size="lg">{t("Passer cette étape")}</Button>
          ) : (
            <Button variant="primary" busy={busy} onClick={next} size="lg" className="group min-w-40">
              {last ? t("Lancer Open-Pokko") : t("Continuer")}
              <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-0.5" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
