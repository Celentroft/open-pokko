"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, Pencil, Plus, Server, SlidersHorizontal, X } from "lucide-react";
import { ConnectorLogo } from "@/components/app/connector-logo";
import { OsLogo } from "@/components/app/os-logo";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { plural } from "@/lib/format";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const CARD = "rounded-card border border-border";

// Les serveurs que les Poks peuvent surveiller et dépanner, et le réseau Tailscale qui y mène.
export function Servers({ onTools, onChange }: { onTools: () => void; onChange: () => Promise<void> }) {
  const [data, setData] = useState<{ hosts: any[]; tailscale: any } | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<any>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    try {
      const now = await api("servers");
      setData(now);
      setError("");
      // Un serveur dont on ne connaît pas encore le système : la réponse peut prendre quelques secondes.
      if (now.hosts.some((h) => !h.os)) api("servers?systems=1").then(setData, () => {});
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function remove(host) {
    if (!(await confirm({ title: t("Retirer {0} ?", host.name), body: t("Tes Poks n’y auront plus accès. Sur le serveur, la clé d’Open-Pokko reste dans ~/.ssh/authorized_keys : tu peux l’effacer."), action: t("Retirer"), danger: true }))) return;
    try {
      await api("servers", "DELETE", { name: host.name });
      await Promise.all([load(), onChange()]);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  if (error) return <p role="alert" className="text-ui text-destructive">{error}</p>;
  if (!data) return null;
  const { hosts, tailscale } = data;
  const known = new Set(hosts.map((h) => h.host));
  // Un téléphone ou une télé ne se pilote pas en SSH.
  const machines = tailscale.machines.filter((m) => !/^(ios|android|tvos)$/i.test(m.os) && ![m.ip, m.name, m.dns].some((x) => known.has(x)));

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionTitle action={!!hosts.length && <Button size="sm" variant="ghost" onClick={onTools}><SlidersHorizontal size={14} /> {t("Régler les droits")}</Button>}>{t("Mes serveurs")}</SectionTitle>
        {hosts.length ? (
          <ul className={cn(CARD, "divide-y divide-border")}>
            {hosts.map((h) => (
              <li key={h.name} className="flex items-center gap-3 px-3.5 py-3">
                <OsLogo id={h.os?.id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ui font-medium">{h.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{h.user}@{h.host}{h.port !== 22 && `:${h.port}`}{h.os?.label && ` · ${h.os.label}`}</span>
                </span>
                <Button variant="ghost" size="sm" icon aria-label={t("Modifier {0}", h.name)} onClick={() => setAdding({ ...h, replace: h.name })} className="text-ink-3"><Pencil size={14} /></Button>
                <Button variant="ghost" size="sm" icon aria-label={t("Retirer {0}", h.name)} onClick={() => remove(h)} className="text-ink-3"><X size={15} /></Button>
              </li>
            ))}
            <li className="px-3.5 py-3">
              <Button size="sm" onClick={() => setAdding({})}><Plus size={14} /> {t("Ajouter un serveur")}</Button>
            </li>
          </ul>
        ) : (
          <div className={CARD}>
            <EmptyState compact icon={Server} title={t("Aucun serveur")} action={<Button variant="primary" onClick={() => setAdding({})}><Plus size={15} /> {t("Ajouter un serveur")}</Button>}>
              {t("Un Pok peut voir l’état d’une machine, lire ses journaux, et lancer des commandes après ton accord.")}
            </EmptyState>
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Tailscale</SectionTitle>
        <Tailscale status={tailscale} onStatus={(next) => setData((d) => ({ ...d, tailscale: next }))} />
        {tailscale.state === "on" && !!machines.length && (
          <ul className={cn(CARD, "mt-3 divide-y divide-border")}>
            {machines.map((m) => (
              <li key={m.dns || m.ip} className="flex items-center gap-3 px-3.5 py-2.5">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", m.online ? "bg-success" : "bg-border-strong")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ui font-medium">{m.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{[m.ip, m.os, m.ssh && "Tailscale SSH", !m.online && t("éteinte")].filter(Boolean).join(" · ")}</span>
                </span>
                <Button size="sm" disabled={!m.online} aria-label={t("Ajouter {0}", m.name)} onClick={() => setAdding({ name: m.name, host: m.ip })}>{t("Ajouter")}</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adding && (
        <AddServer
          start={adding}
          onClose={() => setAdding(null)}
          onDone={async (name) => {
            await Promise.all([load(), onChange()]);
            setAdding(null);
            toast(t("{0} est branché", name), { detail: t("Demande à un Pok : « Comment va {0} ? »", name) });
          }}
        />
      )}
    </div>
  );
}

export function Tailscale({ status, onStatus }: { status: any; onStatus: (status: any) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const waiting = status.managed && !!status.authUrl && status.state === "login";

  // L'utilisateur se connecte dans un autre onglet : on guette la fin.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => api("tailscale").then(onStatus, () => {}), 3000);
    return () => clearInterval(timer);
  }, [waiting, onStatus]);

  async function act(method: string) {
    if (method === "DELETE" && !(await confirm({ title: t("Quitter Tailscale ?"), body: t("Les serveurs joints par Tailscale ne répondront plus à tes Poks."), action: t("Quitter"), danger: true }))) return;
    setBusy(true);
    try {
      onStatus(await api("tailscale", method));
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  const { state, managed } = status;
  const online = status.machines.filter((m) => m.online).length;
  const text =
    state === "on"
      ? managed
        ? t("Relié. {0} en ligne.", plural(online, "machine"))
        : t("Tes Poks passent par le Tailscale de cette machine. {0} en ligne.", plural(online, "machine"))
      : state === "approval"
        ? t("Il reste à approuver l’appareil « pokko » dans ta console Tailscale.")
        : state === "absent"
          ? managed
            ? t("Tu peux déjà ajouter un serveur par son adresse. Pour voir tes machines ici, mets COMPOSE_PROFILES=tailscale dans le fichier .env, puis lance docker compose up -d.")
            : t("Pas de Tailscale sur cette machine. Tu peux quand même ajouter un serveur par son adresse.")
          : managed
            ? t("Relie Open-Pokko à ton réseau privé : tes serveurs restent invisibles d’Internet.")
            : t("Le Tailscale de cette machine est arrêté : lance « tailscale up ».");

  return (
    <div className={cn(CARD, "flex flex-wrap items-center gap-3 p-4")}>
      <ConnectorLogo id="tailscale" />
      <p className="min-w-0 flex-1 basis-56 text-ui text-muted-foreground" role="status">{text}</p>
      {managed && state === "on" && <Button size="sm" busy={busy} onClick={() => act("DELETE")}>{t("Quitter")}</Button>}
      {waiting ? (
        <a href={status.authUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-ui font-medium text-brand-foreground">{t("Ouvrir Tailscale")} <ExternalLink size={14} /></a>
      ) : (
        managed && (state === "login" || state === "off") && <Button variant="primary" busy={busy} onClick={() => act("POST")}>{t("Se connecter")}</Button>
      )}
    </div>
  );
}

function AddServer({ start, onClose, onDone }: { start: any; onClose: () => void; onDone: (name: string) => Promise<void> }) {
  const [form, setForm] = useState({ name: start.name ?? "", host: start.host ?? "", user: start.user ?? "", port: String(start.port ?? 22), password: "", replace: start.replace });
  const title = start.replace ? t("Modifier {0}", start.replace) : t("Ajouter un serveur");
  const [help, setHelp] = useState<{ reason: string; command: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const set = (key: string) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("servers", "POST", form);
      if (!result.needsKey) return await onDone(form.name || form.host);
      // La première fois, il est normal que la clé manque : on l'explique, sans erreur.
      if (form.password) setError(t(result.reason));
      else if (help) setError(t("La clé n’est toujours pas acceptée pour « {0} » sur {1}. Colle la commande sur ce serveur, vérifie qu’elle affiche « OK », puis réessaie.", form.user, form.host));
      setHelp(result);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <Modal label={title} onClose={onClose} dismissable={false} className="max-w-[520px]">
      <ModalHeader title={title} onClose={busy ? undefined : onClose} />
      <form onSubmit={submit} className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {!help ? (
          <>
            <Field label={t("Adresse")} hint={t("Adresse Tailscale, adresse locale ou nom de domaine.")}>{(p) => <input {...p} required data-autofocus={!start.host || undefined} className="field" autoCapitalize="none" spellCheck={false} placeholder="100.64.0.1" value={form.host} onChange={set("host")} />}</Field>
            <div className="grid grid-cols-[1fr_88px] gap-3">
              <Field label={t("Utilisateur")} hint={t("Celui avec lequel tu te connectes au serveur.")}>{(p) => <input {...p} required data-autofocus={!!start.host || undefined} className="field" autoCapitalize="none" spellCheck={false} placeholder="ubuntu" value={form.user} onChange={set("user")} />}</Field>
              <Field label={t("Port")}>{(p) => <input {...p} required type="number" min={1} max={65535} className="field" value={form.port} onChange={set("port")} />}</Field>
            </div>
            <Field label={t("Nom")} hint={t("C’est comme ça que tu en parleras à tes Poks.")}>{(p) => <input {...p} maxLength={40} className="field" placeholder={t("maison")} value={form.name} onChange={set("name")} />}</Field>
            <p className="text-caption text-muted-foreground">{t("Un utilisateur sans droits d’administrateur limite ce qu’un Pok peut faire.")}</p>
          </>
        ) : (
          <>
            <p>{t("{0} répond. Il reste à lui présenter la clé d’Open-Pokko pour « {1} », d’une de ces deux façons.", form.name || form.host, form.user)}</p>
            <Field label={t("Avec ton mot de passe, une seule fois")} hint={t("Open-Pokko ajoute sa clé, puis l’oublie : il n’est jamais enregistré.")}>
              {(p) => <SecretInput {...p} data-autofocus autoComplete="off" placeholder={t("Mot de passe de {0}", form.user)} value={form.password} onChange={set("password")} />}
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-ui font-medium">{t("Ou en collant ceci dans le terminal du serveur")}</span>
              <span className="text-caption text-muted-foreground">{t("Depuis n’importe quel compte : la clé ira à « {0} ». Laisse le mot de passe vide, puis clique sur Vérifier.", form.user)}</span>
              <div className="flex items-start gap-2 rounded-control bg-muted p-3">
                <code className="max-h-24 min-w-0 flex-1 overflow-y-auto font-mono text-caption [overflow-wrap:anywhere]">{help.command}</code>
                <Button size="sm" onClick={async () => setCopied(await copyText(help.command))}><Copy size={13} /> {copied ? t("Copié") : t("Copier")}</Button>
              </div>
            </div>
          </>
        )}
        {error && <Linked text={error} />}
        <div className="flex justify-end gap-2">
          {help && <Button variant="ghost" onClick={() => { setHelp(null); setError(""); setForm((f) => ({ ...f, password: "" })); }}>{t("Changer d’utilisateur")}</Button>}
          <Button type="submit" variant="primary" busy={busy}>{help ? t("Vérifier") : t("Continuer")}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Tailscale donne parfois une adresse à ouvrir pour confirmer : elle doit se cliquer.
function Linked({ text }: { text: string }) {
  return (
    <p role="alert" className="text-ui text-destructive [overflow-wrap:anywhere]">
      {text.split(/(https:\/\/\S+)/).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer" className="underline underline-offset-2">{part}</a> : part))}
    </p>
  );
}
