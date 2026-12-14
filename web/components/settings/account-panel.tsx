"use client";

import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import { Camera, Check, Copy, KeyRound, MonitorSmartphone, Pencil, X } from "lucide-react";
import { BadgeIcon, UserBadges } from "@/components/settings/user-badges";
import { UserAvatar } from "@/components/settings/user-avatar";
import { BADGES, BADGE_IDS } from "@/lib/badges";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { SectionTitle } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { Tip } from "@/components/ui/tip";
import { useTooltip } from "@/components/ui/chart-tip";
import { api } from "@/lib/client";
import { pushEndpoint } from "@/lib/push";
import { compact, integer, longDate, plural } from "@/lib/format";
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
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-card border border-border p-4">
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
    <div className="flex items-center gap-3 rounded-card border border-border p-4">
      <MonitorSmartphone size={18} className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 text-ui">
        {t("Autres appareils connectés")}
        <span className="block text-caption text-muted-foreground">{others ? plural(others, "session ouverte", "sessions ouvertes") : t("Aucun : seulement celui-ci.")}</span>
      </span>
      {others > 0 && <Button size="sm" onClick={close}>{t("Déconnecter")}</Button>}
    </div>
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
              <Tip label={t("Modifier le nom")}>
                <Button variant="ghost" icon size="sm" onClick={() => setEditing(true)} aria-label={t("Modifier le nom")}><Pencil size={14} /></Button>
              </Tip>
            </div>
          )}
          <p className="text-ui text-muted-foreground">{user.email}</p>
          <p className="mt-0.5 text-caption text-ink-3">
            {user.role === "admin" ? t("Administrateur") : t("Membre")} {t("· depuis le")} {longDate(user.createdAt)}
          </p>
          {user.avatar && <button onClick={() => save({ avatar: null }, t("Photo retirée"))} className="mt-1.5 text-caption text-muted-foreground hover:text-foreground hover:underline">{t("Retirer la photo")}</button>}
          {error && <p role="alert" className="mt-1 text-caption text-destructive">{error}</p>}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {password ? (
          <PasswordForm onDone={() => setPassword(false)} />
        ) : (
          <div className="flex items-center gap-3 rounded-card border border-border p-4">
            <KeyRound size={18} className="text-muted-foreground" />
            <span className="flex-1 text-ui">{t("Mot de passe")}</span>
            <Button size="sm" onClick={() => setPassword(true)}>{t("Modifier")}</Button>
          </div>
        )}
        {/* Changer de mot de passe ferme les autres sessions : on recompte ensuite. */}
        <OtherSessions key={String(password)} />
      </div>
    </div>
  );
}

// Ce que les Poks ont consommé depuis le début, et les badges.
export function ActivityPanel({ data }: { data?: any }) {
  const { user } = data;
  const stats = tokenStats(data.log, user.createdAt);
  const toast = useToast();
  const topAgent = data.agents.toSorted((a, b) => (stats.byAgent[b.id] ?? 0) - (stats.byAgent[a.id] ?? 0))[0];

  async function share() {
    const text = t("Mon activité Open-Pokko : {0}, {1}, pic à {2} par jour.", plural(stats.total, "token"), plural(stats.activeDays, "jour actif", "jours actifs"), integer(stats.peak));
    if (await copyText(text)) toast(t("Résumé copié"), { detail: text });
    else toast(t("Copie impossible"), { tone: "error" });
  }

  const cards = [
    [t("Tokens totaux"), stats.total],
    [t("Pic journalier"), stats.peak],
    [t("Jours actifs"), stats.activeDays],
    [t("Moyenne par jour"), Math.round(stats.average)],
  ];
  const io = stats.input + stats.output;

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="bg-background px-4 py-3.5">
            <div className="text-heading font-semibold tabular-nums">
              {Number(value) >= 10000 ? <NumberFlow value={Number(value)} locales="fr-FR" format={{ notation: "compact", maximumFractionDigits: 1 }} /> : integer(value)}
            </div>
            <div className="mt-0.5 text-caption text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      <BadgeCollection owned={user.badges ?? []} />

      <section className="mt-8">
        <SectionTitle action={<Button size="sm" variant="ghost" onClick={share} disabled={!stats.total}><Copy size={14} /> {t("Copier le résumé")}</Button>}>{t("Tokens consommés")}</SectionTitle>
        <div className="rounded-card border border-border p-4">
          <p className="mb-3 text-ui font-medium">{stats.total ? t("{0} sur les 12 derniers mois", plural(stats.total, "token")) : t("Aucun token consommé pour l’instant")}</p>
          <Heatmap byDay={stats.byDay} />
        </div>
      </section>

      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        <section>
          <SectionTitle>{t("En bref")}</SectionTitle>
          <dl className="divide-y divide-border border-y border-border text-ui">
            {[
              [t("Appels à l’IA"), integer(stats.calls)],
              [t("Pok le plus actif"), stats.byAgent[topAgent?.id] ? topAgent.name : "—"],
              [t("Total sur la période"), compact(stats.total)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <SectionTitle>{t("Entrée et sortie")}</SectionTitle>
          <div className="flex h-2 overflow-hidden rounded-full bg-accent">
            {io > 0 && (
              <>
                <span style={{ width: `${(stats.input / io) * 100}%`, background: "var(--chart-1)" }} />
                <span style={{ width: `${(stats.output / io) * 100}%`, background: "var(--chart-2)" }} className="border-l-2 border-background" />
              </>
            )}
          </div>
          <dl className="mt-2 text-ui">
            {[
              [t("Entrée (ta question, le contexte)"), stats.input, "var(--chart-1)"],
              [t("Sortie (les réponses)"), stats.output, "var(--chart-2)"],
            ].map(([label, value, color]) => (
              <div key={label} className="flex items-center gap-2 py-1.5">
                <span className="size-2 rounded-full" style={{ background: color }} />
                <dt className="flex-1 text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{compact(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

    </div>
  );
}

// Tous les badges : ceux obtenus en couleur, les autres grisés avec la façon de les obtenir.
function BadgeCollection({ owned }: { owned?: any }) {
  const have = new Set(owned);
  const ids = [...BADGE_IDS.filter((id) => have.has(id)), ...BADGE_IDS.filter((id) => !have.has(id) && BADGES[id].kind !== "role")];
  return (
    <section className="mt-8">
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
