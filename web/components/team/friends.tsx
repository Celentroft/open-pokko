"use client";

import { useState } from "react";
import { Copy, Link2, Search, TriangleAlert, UserPlus } from "lucide-react";
import { ServiceIcon } from "@/components/brand/services";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SectionTitle } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/client";
import { fromServer, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const friends = (action: string, body?: object) => api("friends", "POST", { action, ...body });

type Person = { id: string; agentId: string; handle: string; name: string };
type Invite = { name: string; pok: string; code: string; link: string };

// Les amis joints par Discord (page Équipe) : ils n'ont pas d'Open-Pokko.
export function Friends({ state, onBots, onChange }: { state: any; onBots: () => void; onChange: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);

  async function act(action: string, body: object) {
    try {
      await friends(action, body);
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
  }
  async function remove(friend: any) {
    if (await confirm({ title: t("Retirer {0} de tes amis ?", friend.name), body: t("Tes questions sans réponse sont effacées de Discord. Rien d’autre n’est envoyé."), action: t("Retirer"), danger: true })) await act("remove", { id: friend.id });
  }

  return (
    <section className="mt-10">
      <SectionTitle>{t("Amis sur Discord")}</SectionTitle>
      <p className="mb-3 text-ui text-muted-foreground">
        {t("Dis à un Pok « demande à mes potes si resto ce soir » : il leur écrit en privé, discute avec eux et te rapporte les réponses. Ou « trouve une soirée ciné avec Léa », pour une date. Ils n’ont pas besoin d’Open-Pokko, et rien ne part sans ton accord.")}
      </p>
      {state.bots.length ? (
        <Button variant={state.list.length ? undefined : "primary"} onClick={() => setAdding(true)}><UserPlus size={16} /> {t("Ajouter un ami")}</Button>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-border px-4 py-3">
          <ServiceIcon service="discord" size={18} />
          <p className="min-w-0 flex-1 basis-48 text-ui">{t("Il faut d’abord un Pok relié à Discord : c’est son bot qui écrira à tes amis.")}</p>
          <Button size="sm" onClick={onBots}>{t("Relier un Pok")}</Button>
        </div>
      )}
      {(state.list.length > 0 || state.invites.length > 0) && (
        <ul className="mt-5 divide-y divide-border border-y border-border">
          {state.list.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-3">
              <UserAvatar user={f} size={32} className={cn(f.refused && "opacity-50")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ui font-medium">{f.name}</span>
                <span className="block truncate text-caption text-muted-foreground">@{f.handle}{f.pok && ` · ${t("par {0}", f.pok)}`}</span>
                {f.refused && <span className="mt-0.5 block text-caption text-ink-2">{t("Ne veut plus de messages. Tes Poks ne lui écriront plus.")}</span>}
                {f.problem && <Problem>{fromServer(f.problem)}</Problem>}
                {!f.pok && <Problem>{t("Le Pok qui lui écrivait n’existe plus. Ajoute cette personne à nouveau.")}</Problem>}
              </span>
              <Button size="sm" variant="ghost" onClick={() => remove(f)}>{t("Retirer")}</Button>
            </li>
          ))}
          {state.invites.map((i) => (
            <li key={`i${i.id}`} className="flex items-center gap-3 py-3">
              <UserAvatar user={i} size={32} className="opacity-60" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ui font-medium">{i.name}</span>
                <span className="block truncate text-caption text-muted-foreground">{t("Invitation envoyée, code pas encore reçu")}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => act("uninvite", { id: i.id })}>{t("Annuler")}</Button>
            </li>
          ))}
        </ul>
      )}
      {adding && <AddFriend bots={state.bots} onClose={() => setAdding(false)} onChange={onChange} />}
    </section>
  );
}

export function Problem({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("mt-1 flex items-start gap-1.5 text-caption text-warning", className)}><TriangleAlert size={13} className="mt-[3px] shrink-0" aria-hidden /> <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span></span>;
}

function AddFriend({ bots, onClose, onChange }: { bots: any[]; onClose: () => void; onChange: () => Promise<void> }) {
  const toast = useToast();
  const online = bots.filter((b) => b.online);
  const [name, setName] = useState("");
  const [where, setWhere] = useState<"server" | "away">("server");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [bot, setBot] = useState(online[0]?.id ?? "");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const named = !!name.trim();

  async function act(key: string, work: () => Promise<void>) {
    setBusy(key);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }
  const search = (event) => {
    event.preventDefault();
    void act("search", async () => setPeople((await friends("search", { query })).people));
  };
  const add = (person: Person) =>
    act(person.id, async () => {
      const added = await friends("add", { agentId: person.agentId, discordId: person.id, name });
      await onChange();
      toast(t("{0} est dans tes amis", added.name), { detail: t("Demande à un Pok : « demande à {0} si resto ce soir ».", added.name) });
      onClose();
    });
  const create = () =>
    act("invite", async () => {
      setInvite(await friends("invite", { agentId: bot, name }));
      await onChange();
    });
  const message = invite && `${t("Salut ! Pour que mon Pok puisse t’écrire sur Discord :")}\n1. ${t("Ouvre ce lien et choisis « Ajouter à mes applications » :")}\n${invite.link}\n2. ${t("Envoie ce code en message privé à {0} :", invite.pok)}\n${invite.code}`;

  return (
    <Modal label={t("Ajouter un ami")} onClose={onClose} className="max-w-[520px]">
      <ModalHeader title={invite ? t("Invite {0}", invite.name) : t("Ajouter un ami")} onClose={onClose} />
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {!online.length ? (
          <p className="text-ui">{t("Aucun de tes Poks n’est connecté à Discord en ce moment. Vérifie son bot dans Réglages → Poks, puis reviens ici.")}</p>
        ) : invite ? (
          <>
            <p className="text-ui text-muted-foreground">{t("Envoie-lui ce message, par le moyen que tu veux. Son nom apparaîtra dans ta liste dès que le code arrive.")}</p>
            <p className="select-all whitespace-pre-wrap rounded-[14px] bg-muted px-4 py-3 text-ui [overflow-wrap:anywhere]">{message}</p>
            <div className="flex items-center justify-between gap-3">
              <p className="text-caption text-ink-3">{t("Valable 7 jours, pour une seule personne.")}</p>
              <Button variant="primary" onClick={async () => (await copyText(message)) && toast(t("Message copié"))}><Copy size={16} /> {t("Copier")}</Button>
            </div>
          </>
        ) : (
          <>
            <Field label={t("Son prénom")} hint={t("C’est le nom que tu diras à tes Poks.")}>
              {(props) => <input {...props} data-autofocus value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Léa" className="field" autoComplete="off" />}
            </Field>
            <div>
              <p className="mb-2 text-ui font-medium">{t("Où est ton ami ?")}</p>
              <Segmented label={t("Où est ton ami ?")} value={where} onChange={(id) => { setWhere(id); setError(""); }} options={[{ id: "server", label: t("Sur mon serveur") }, { id: "away", label: t("Ailleurs sur Discord") }]} />
            </div>
            {where === "server" ? (
              <div className="flex flex-col gap-3">
                <form onSubmit={search} className="flex gap-2">
                  <input required minLength={2} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Son pseudo Discord")} aria-label={t("Son pseudo Discord")} className="field min-w-0 flex-1" autoComplete="off" autoCapitalize="none" />
                  <Button type="submit" busy={busy === "search"}><Search size={16} /> {t("Chercher")}</Button>
                </form>
                {people && (people.length ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-[14px] border border-border">
                    {people.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                        <UserAvatar user={{ name: p.name || p.handle }} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ui font-medium">{p.name || p.handle}</span>
                          <span className="block truncate text-caption text-muted-foreground">@{p.handle}</span>
                        </span>
                        <Button size="sm" variant="primary" disabled={!named || !!busy} busy={busy === p.id} onClick={() => add(p)}>{t("Ajouter")}</Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-caption text-muted-foreground">{t("Personne avec ce pseudo sur le serveur de tes Poks. Écris le début exact, ou envoie une invitation.")}</p>
                ))}
                {people && people.length > 0 && !named && <p className="text-caption text-warning">{t("Écris d’abord son prénom, plus haut.")}</p>}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-ui text-muted-foreground">{t("Ton ami ajoute le bot à son compte Discord, puis lui envoie un code. Pas besoin de venir sur ton serveur.")}</p>
                {online.length > 1 && <Segmented label={t("Quel Pok écrira ?")} value={bot} onChange={setBot} options={online.map((b) => ({ id: b.id, label: b.name }))} className="max-w-full overflow-x-auto" />}
                <Button variant="primary" className="self-start" disabled={!named} busy={busy === "invite"} onClick={create}><Link2 size={16} /> {t("Créer l’invitation")}</Button>
              </div>
            )}
            {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
            <p className="border-t border-border pt-4 text-caption text-ink-3">{t("En privé, tes Poks ne parlent à cette personne que pour tes questions. Dans les salons de ton serveur, rien ne change.")}</p>
          </>
        )}
      </div>
    </Modal>
  );
}
