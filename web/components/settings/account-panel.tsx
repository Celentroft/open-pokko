"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, KeyRound, Pencil, Share, X } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { SettingRow, SettingsGroup } from "@/components/settings/rows";
import { costOf } from "@/lib/pricing";
import { BadgeIcon, UserBadges } from "@/components/settings/user-badges";
import { UserAvatar } from "@/components/settings/user-avatar";
import { BADGES, BADGE_IDS } from "@/lib/badges";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { SectionTitle } from "@/components/ui/page";
import { useLog } from "@/lib/use-log";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/ui/tip";
import { useTooltip } from "@/components/ui/chart-tip";
import { api } from "@/lib/client";
import { pushEndpoint } from "@/lib/push";
import { compact, integer, longDate, plural, shortDate } from "@/lib/format";
import { dayKey, tokenLabel, tokenStats } from "@/lib/stats";
import { t } from "@/lib/i18n";

// Recadre et réduit l'image avant l'envoi.
async function resize(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

const level = (count, max) => (count ? `color-mix(in oklab, var(--brand) ${30 + (count / max) * 70}%, var(--accent))` : undefined);

function Heatmap({ byDay }: { byDay?: any }) {
  const tooltip = useTooltip();
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 52 * 7 - ((today.getDay() + 6) % 7));
  const weeks = [];
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    if ((d.getDay() + 6) % 7 === 0) weeks.push([]);
    weeks.at(-1).push(new Date(d));
  }
  const max = Math.max(1, ...(Object.values(byDay) as number[]));

  return (
    <div ref={tooltip.box} className="relative">
      <div className="flex gap-2">
        <div className="mt-4 flex shrink-0 flex-col gap-[3px] text-[10px] leading-[10px] text-ink-3" aria-hidden>
          {[t("lun."), "", t("mer."), "", t("ven."), "", ""].map((d, i) => <span key={i} className="h-[10px]">{d}</span>)}
        </div>
        <div className="overflow-x-auto pb-1" dir="rtl">
          <div className="flex w-max gap-[3px] pr-4" dir="ltr">
            {weeks.map((week, i) => {
              const month = week[0].getMonth();
              const newMonth = i > 0 && weeks[i - 1][0].getMonth() !== month;
              return (
                <div key={i} className="flex w-[10px] flex-col gap-[3px]">
                  <span className="h-4 whitespace-nowrap text-[10px] text-ink-3">{newMonth ? week[0].toLocaleDateString("fr-FR", { month: "short" }) : ""}</span>
                  {week.map((d) => {
                    const count = byDay[dayKey(d)] ?? 0;
                    return (
                      <span
                        key={d.getTime()}
                        {...tooltip.bind(tokenLabel(count, d))}
                        aria-hidden
                        className="size-[10px] rounded-[2px] bg-accent"
                        style={{ background: level(count, max) }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-ink-3" aria-hidden>
        {t("Moins")}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} className="size-[10px] rounded-[2px] bg-accent" style={{ background: level(f * max, max) }} />)}
        {t("Plus")}
      </div>
      {tooltip.node}
      {/* Équivalent lisible au lecteur d'écran : les jours avec activité. */}
      <ul className="sr-only">
        {Object.entries(byDay).map(([key, count]) => {
          const [y, m, d] = key.split("-").map(Number);
          return <li key={key}>{tokenLabel(count, new Date(y, m - 1, d))}</li>;
        })}
      </ul>
    </div>
  );
}

function PasswordForm({ onDone }: { onDone?: (...args: any[]) => any }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(e) {
    e.preventDefault();
    if (next.length < 8) return setError(t("8 caractères minimum."));
    setBusy(true);
    setError("");
    try {
      await api("account", "PATCH", { password: next, currentPassword: current, endpoint: await pushEndpoint() });
      toast(t("Mot de passe modifié"), { detail: t("Les autres appareils sont déconnectés.") });
      onDone();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 p-4">
      <Field label={t("Mot de passe actuel")}>{(p) => <SecretInput {...p} autoComplete="current-password" required autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
      <Field label={t("Nouveau mot de passe")} hint={error ? undefined : t("8 caractères minimum.")} error={error}>
        {(p) => <SecretInput {...p} autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t("Annuler")}</Button>
        <Button type="submit" variant="primary" busy={busy}>{t("Changer le mot de passe")}</Button>
      </div>
    </form>
  );
}

// Les autres navigateurs où le compte est ouvert.
function OtherSessions() {
  const [others, setOthers] = useState(0);
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => {
    api("sessions").then((r) => setOthers(r.others), () => {});
  }, []);

  async function close() {
    if (!(await confirm({ title: t("Déconnecter les autres appareils ?"), body: t("Il faudra y remettre ton mot de passe. Ils ne recevront plus de notifications."), action: t("Déconnecter"), danger: true }))) return;
    try {
      await api("sessions", "DELETE", { endpoint: await pushEndpoint() });
      setOthers(0);
      toast(t("Autres appareils déconnectés"));
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
  }

  return (
    <SettingRow title={t("Autres appareils connectés")} description={others ? plural(others, "session ouverte", "sessions ouvertes") : t("Aucun : seulement celui-ci.")}>
      {others > 0 && <Button size="sm" onClick={close}>{t("Déconnecter")}</Button>}
    </SettingRow>
  );
}

export function AccountPanel({ data, onChange }: { data?: any; onChange?: (...args: any[]) => any }) {
  const { user } = data;
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState(false);
  const [name, setName] = useState(user.name);
  const [error, setError] = useState("");
  const file = useRef(null);
  const toast = useToast();
  const log = useLog(data);

  async function save(patch, message) {
    setError("");
    try {
      await api("account", "PATCH", patch);
      await onChange();
      setEditing(false);
      if (message) toast(message);
    } catch (e) {
      setError(e.message);
    }
  }

  async function share() {
    const stats = tokenStats(log ?? [], user.createdAt);
    const text = t("Mon activité Open-Pokko : {0}, {1}, pic à {2} par jour.", plural(stats.total, "token"), plural(stats.activeDays, "jour actif", "jours actifs"), integer(stats.peak));
    if (await copyText(text)) toast(t("Résumé copié"), { detail: text });
    else toast(t("Copie impossible"), { tone: "error" });
  }

  async function upload(event) {
    const picked = event.target.files[0];
    event.target.value = "";
    if (!picked) return;
    try {
      await save({ avatar: await resize(picked) }, t("Photo mise à jour"));
    } catch {
      setError(t("Impossible de lire cette image."));
    }
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Tip label={t("Changer la photo")}>
            <button onClick={() => file.current.click()} aria-label={t("Changer la photo de profil")} className="group relative block rounded-full">
              <UserAvatar user={user} size={64} />
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera size={20} />
              </span>
            </button>
          </Tip>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={upload} />
        </div>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                save({ name }, t("Nom mis à jour"));
              }}
            >
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={t("Nom")} autoFocus />
              <Button type="submit" variant="primary" icon aria-label={t("Enregistrer")}><Check size={16} /></Button>
              <Button icon variant="ghost" aria-label={t("Annuler")} onClick={() => { setEditing(false); setName(user.name); }}><X size={16} /></Button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="truncate text-heading font-semibold">{user.name}</h3>
              <UserBadges ids={user.badges} size={18} max={6} />
              <span className="ml-auto flex shrink-0 gap-2 max-sm:hidden">
                <Button size="sm" disabled={!log} onClick={share}><Share size={14} /> {t("Partager")}</Button>
                <Button size="sm" onClick={() => setEditing(true)}><Pencil size={14} /> {t("Modifier le profil")}</Button>
              </span>
              <Button variant="ghost" icon size="sm" className="sm:hidden" onClick={() => setEditing(true)} aria-label={t("Modifier le nom")}><Pencil size={14} /></Button>
            </div>
          )}
          <p className="mt-0.5 text-caption text-ink-3">
            {user.role === "admin" ? t("Administrateur") : t("Membre")} {t("· depuis le")} {longDate(user.createdAt)}
          </p>
          {user.avatar && <button onClick={() => save({ avatar: null }, t("Photo retirée"))} className="mt-1.5 text-caption text-muted-foreground hover:text-foreground hover:underline">{t("Retirer la photo")}</button>}
          {error && <p role="alert" className="mt-1 text-caption text-destructive">{error}</p>}
        </div>
      </div>

      <SettingsGroup title={t("Compte")} className="mt-8">
        <SettingRow title={t("E-mail")} description={t("Celui qui sert à te connecter.")}>
          <span className="text-ui font-medium">{user.email}</span>
        </SettingRow>
        {password ? (
          <PasswordForm onDone={() => setPassword(false)} />
        ) : (
          <SettingRow title={t("Mot de passe")} description={t("Le changer déconnecte tes autres appareils.")}>
            <Button size="sm" onClick={() => setPassword(true)}><KeyRound size={14} /> {t("Modifier")}</Button>
          </SettingRow>
        )}
        {/* Changer de mot de passe ferme les autres sessions : on recompte ensuite. */}
        <OtherSessions key={String(password)} />
      </SettingsGroup>

      {log && <ProfileStats data={data} log={log} />}

      <BadgeCollection owned={user.badges ?? []} />
    </div>
  );
}

const WEEKDAYS = [t("dimanche"), t("lundi"), t("mardi"), t("mercredi"), t("jeudi"), t("vendredi"), t("samedi")];
const keyDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// Séries de jours actifs : la série en cours (aujourd'hui ou hier compris) et la plus longue de l'année.
function streaks(byDay: Record<string, number>) {
  const day = new Date();
  day.setHours(12, 0, 0, 0);
  const days: boolean[] = [];
  const dates: Date[] = [];
  for (let i = 0; i < 366; i++) {
    const d = new Date(day);
    d.setDate(d.getDate() - i);
    days.push(!!byDay[dayKey(d)]);
    dates.push(d);
  }
  let current = 0;
  for (let i = days[0] ? 0 : 1; i < days.length && days[i]; i++) current++;
  let best = 0;
  let bestEnd = 0;
  let run = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    run = days[i] ? run + 1 : 0;
    if (run > best) [best, bestEnd] = [run, i];
  }
  return { current, best, since: current ? dates[(days[0] ? 0 : 1) + current - 1] : null, from: best ? dates[bestEnd + best - 1] : null, to: best ? dates[bestEnd] : null };
}

// Le profil en chiffres : tokens, jour record, messages, séries, l'année d'activité, et qui consomme quoi.
function ProfileStats({ data, log }: { data: any; log: any[] }) {
  const stats = tokenStats(log, data.user.createdAt);
  const tooltip = useTooltip();
  const messages = log.filter((e) => e.kind === "message").length;
  const record = Object.entries(stats.byDay as Record<string, number>).sort((a, b) => b[1] - a[1])[0];
  const streak = streaks(stats.byDay);
  const models = Object.entries(stats.byModel as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const modelTotal = models.reduce((sum, [, n]) => sum + n, 0) || 1;
  const providers: Record<string, number> = {};
  for (const [model, n] of models) {
    const who = model.includes("/") ? model.split("/")[0] : model.split(/[-:]/)[0];
    providers[who] = (providers[who] ?? 0) + n;
  }
  const provider = Object.entries(providers).sort((a, b) => b[1] - a[1])[0];
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  for (const [key, n] of Object.entries(stats.byDay as Record<string, number>)) weekdays[keyDate(key).getDay()] += n;
  const busiest = stats.total ? WEEKDAYS[weekdays.indexOf(Math.max(...weekdays))] : "—";
  const cost = log.filter((e) => e.kind === "tokens" && e.tokens).reduce((sum, e) => sum + costOf(e), 0);
  const agents = [...data.agents, ...(data.shared ?? [])];
  const top = Object.entries(stats.byAgent as Record<string, number>)
    .map(([id, n]) => [agents.find((a) => a.id === id), n] as const)
    .filter(([a]) => a)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const short = (d: Date | null) => (d ? shortDate(d.getTime()) : "—");
  const cards = [
    [t("Tokens"), compact(stats.total), t("Sur un an")],
    [t("Jour record"), record ? compact(record[1]) : "—", record ? short(keyDate(record[0])) : "—"],
    [t("Messages"), compact(messages), t("Sur un an")],
    [t("Série actuelle"), plural(streak.current, "jour"), streak.since ? t("Depuis le {0}", short(streak.since)) : t("Pas d’activité aujourd’hui")],
    [t("Plus longue série"), plural(streak.best, "jour"), streak.from ? `${short(streak.from)} – ${short(streak.to)}` : "—"],
  ];
  const PALETTE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

  return (
    <div className="mt-6 flex flex-col gap-8">
      <div className="grid grid-cols-5 gap-2 max-lg:grid-cols-3 max-sm:grid-cols-2">
        {cards.map(([label, value, hint]) => (
          <div key={label} className="rounded-[14px] bg-surface px-3.5 py-3 ring-1 ring-border">
            <div className="text-caption text-muted-foreground">{label}</div>
            <div className="mt-1 text-heading font-semibold tabular-nums">{value}</div>
            <div className="mt-0.5 truncate text-micro text-ink-3">{hint}</div>
          </div>
        ))}
      </div>

      <section>
        <h3 className="text-ui font-semibold">{t("Activité sur {0}", data.instance?.name ?? "Open-Pokko")}</h3>
        <p className="mb-3 text-caption text-muted-foreground">{plural(stats.activeDays, "jour actif", "jours actifs")} {t("sur un an")}</p>
        <div className="rounded-[14px] bg-surface p-4 ring-1 ring-border">
          <Heatmap byDay={stats.byDay} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <SettingsGroup title={t("Aperçu")} className="mb-0">
          {[
            [t("Fournisseur principal"), provider ? `${provider[0]} · ${Math.round((provider[1] / modelTotal) * 100)} %` : "—"],
            [t("Modèle principal"), models[0] ? models[0][0].split("/").pop() : "—"],
            [t("Jour le plus actif"), busiest],
            [t("Coût estimé"), cost ? `${cost.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: cost < 10 ? 2 : 0 })}` : "—"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 px-4 py-3 text-ui">
              <span className="shrink-0 text-muted-foreground">{k}</span>
              <span className="min-w-0 truncate font-medium tabular-nums" title={String(v)}>{v}</span>
            </div>
          ))}
        </SettingsGroup>
        <SettingsGroup title={t("Poks les plus actifs")} className="mb-0">
          {top.length ? (
            top.map(([a, n]) => (
              <div key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-ui">
                <AgentAvatar agent={a} size={24} />
                <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
                <span className="tabular-nums text-muted-foreground">{compact(n)}</span>
              </div>
            ))
          ) : (
            <p className="px-4 py-3 text-caption text-muted-foreground">{t("Aucun token consommé pour l’instant")}</p>
          )}
        </SettingsGroup>
      </div>

      {models.length > 0 && (
        <SettingsGroup title={t("Utilisation des modèles")} className="mb-0">
          <div ref={tooltip.box} className="relative flex flex-col gap-3 px-4 py-4">
            {models.slice(0, 6).map(([model, n], i) => {
              const share = Math.round((n / modelTotal) * 100);
              return (
                <div key={model} className="grid grid-cols-[minmax(0,200px)_1fr_44px] items-center gap-4 text-ui max-sm:grid-cols-[minmax(0,1fr)_44px]">
                  <span className="truncate font-medium" title={model}>{model.split("/").pop()}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-accent max-sm:hidden" {...tooltip.bind(`${model} · ${plural(n, "token")}`)}>
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(2, share)}%`, background: PALETTE[i % PALETTE.length] }} />
                  </span>
                  <span className="text-right tabular-nums text-muted-foreground">{share} %</span>
                </div>
              );
            })}
            {tooltip.node}
          </div>
        </SettingsGroup>
      )}
    </div>
  );
}

// Tous les badges : ceux obtenus en couleur, les autres grisés avec la façon de les obtenir.
function BadgeCollection({ owned }: { owned?: any }) {
  const have = new Set(owned);
  const ids = [...BADGE_IDS.filter((id) => have.has(id)), ...BADGE_IDS.filter((id) => !have.has(id) && BADGES[id].kind !== "role")];
  return (
    <section>
      <SectionTitle>{t("Badges ·")} {owned.length} {t("sur")} {BADGE_IDS.length}</SectionTitle>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {ids.map((id) => {
          const ok = have.has(id);
          const b = BADGES[id];
          return (
            <li key={id} className={cn("flex items-start gap-2.5 rounded-card border p-3", ok ? "border-border" : "border-dashed border-border")}>
              <BadgeIcon id={id} size={22} locked={!ok} className="mt-0.5" />
              <span className="min-w-0">
                <span className={cn("block text-ui font-medium", !ok && "text-muted-foreground")}>{b.label}</span>
                <span className="block text-micro leading-snug text-ink-3">{ok ? b.description : b.kind === "manual" ? t("Décerné par un admin.") : b.description}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
