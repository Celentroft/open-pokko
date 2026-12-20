"use client";

import { useEffect, useState } from "react";
import { Copy, Link2, UserPlus } from "lucide-react";
import { Friends } from "@/components/team/friends";
import { ServiceIcon } from "@/components/brand/services";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Page, SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

const team = (action, body?) => api("team", "POST", { action, ...body });

// Invitation à accepter ou refuser (page Équipe et bandeau en haut de l'app).
export function Invitation({ from, onAccept, onDecline, className }: { from?: any; onAccept?: (...args: any[]) => any; onDecline?: (...args: any[]) => any; className?: string }) {
  const [busy, setBusy] = useState(null);
  const run = async (name, action) => {
    setBusy(name);
    await action();
    setBusy(null);
  };
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-card border border-border-strong bg-surface px-4 py-3 ${className ?? ""}`}>
      <UserAvatar user={from} size={32} />
      <p className="min-w-0 flex-1 text-ui">
        <span className="font-semibold">{from.name}</span> {t("t’invite dans son équipe : tu pourras discuter avec ses Poks.")}
      </p>
      <span className="flex gap-2">
        <Button size="sm" variant="ghost" busy={busy === "decline"} onClick={() => run("decline", onDecline)}>{t("Refuser")}</Button>
        <Button size="sm" variant="primary" busy={busy === "accept"} onClick={() => run("accept", onAccept)}>{t("Accepter")}</Button>
      </span>
    </div>
  );
}

// Actions communes sur une invitation reçue.
export function useInvitations(onChange) {
  const toast = useToast();
  const act = async (action, body, message?) => {
    try {
      await team(action, body);
      if (message) toast(message);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
  };
  return {
    accept: (invite) => act("accept", { id: invite.id }, t("Tu as rejoint l’équipe de {0}", invite.from.name)),
    decline: (invite) => act("decline", { id: invite.id }),
    act,
  };
}

function Person({ user, detail, children }: { user?: any; detail?: any; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <UserAvatar user={user} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium">{user.name}</span>
        {detail && <span className="block truncate text-caption text-muted-foreground">{detail}</span>}
      </span>
      {children}
    </li>
  );
}

export function TeamView({ data, joinToken, onJoinDone, onBots, onChange }: { onBots: () => void; data?: any; joinToken?: any; onJoinDone?: (...args: any[]) => any; onChange?: (...args: any[]) => any }) {
  const { members, joined, invitations, sent } = data.team;
  const { accept, decline, act } = useInvitations(onChange);
  const toast = useToast();
  const confirm = useConfirm();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(null);
  const [link, setLink] = useState("");
  const [fromLink, setFromLink] = useState(null); // qui a envoyé le lien ouvert
  const [discord, setDiscord] = useState({}); // ownerId → invitation Discord

  useEffect(() => {
    if (!joinToken) return;
    let cancelled = false;
    team("preview", { token: joinToken })
      .then(({ from }) => !cancelled && setFromLink(from))
      .catch((e) => {
        if (cancelled) return;
        toast(t("Invitation impossible"), { tone: "error", detail: e.message });
        onJoinDone();
      });
    return () => {
      cancelled = true;
    };
  }, [joinToken, onJoinDone, toast]);

  async function invite(event) {
    event.preventDefault();
    setBusy("invite");
    try {
      const { name } = await team("invite", { email });
      setEmail("");
      toast(t("Invitation envoyée à {0}", name));
    } catch (e) {
      toast(t("Invitation non envoyée"), { tone: "error", detail: e.message });
    }
    await onChange();
    setBusy(null);
  }

  async function createLink() {
    setBusy("link");
    try {
      const { token } = await team("link");
      const url = `${window.location.origin}/#/join/${token}`;
      setLink(url);
      if (await copyText(url)) toast(t("Lien copié"));
    } catch (e) {
      toast(t("Lien non créé"), { tone: "error", detail: e.message });
    }
    await onChange();
    setBusy(null);
  }

  async function joinDiscord(owner) {
    setBusy(`discord-${owner.id}`);
    try {
      const { url } = await team("discord", { userId: owner.id });
      setDiscord((d) => ({ ...d, [owner.id]: url }));
    } catch (e) {
      toast(t("Invitation Discord impossible"), { tone: "error", detail: e.message });
    }
    setBusy(null);
  }

  async function remove(user) {
    if (await confirm({ title: t("Retirer {0} de ton équipe ?", user.name), body: t("Cette personne n’aura plus accès à tes Poks sur le site. Pour Discord, retire-la aussi du serveur."), action: "Retirer", danger: true })) {
      act("remove", { userId: user.id }, t("{0} a été retiré", user.name));
    }
  }

  async function leave(user) {
    if (await confirm({ title: t("Quitter l’équipe de {0} ?", user.name), body: t("Tu n’auras plus accès à ses Poks."), action: "Quitter", danger: true })) {
      act("leave", { userId: user.id }, t("Tu as quitté l’équipe"));
    }
  }

  return (
    <Page title={t("Équipe")} subtitle={t("Partage tes Poks avec des amis.")}>
      {fromLink && joinToken && (
        <Invitation
          className="mb-4"
          from={fromLink}
          onAccept={async () => {
            await act("accept", { token: joinToken }, t("Tu as rejoint l’équipe de {0}", fromLink.name));
            onJoinDone();
          }}
          onDecline={async () => onJoinDone()}
        />
      )}
      {invitations.map((i) => (
        <Invitation key={i.id} className="mb-4" from={i.from} onAccept={() => accept(i)} onDecline={() => decline(i)} />
      ))}

      <SectionTitle>{t("Inviter quelqu’un")}</SectionTitle>
      <p className="mb-3 text-ui text-muted-foreground">
        {t("La personne invitée peut discuter avec tous tes Poks (et consomme ton fournisseur IA), et peut demander une invitation à ton serveur Discord. Elle ne voit pas tes conversations, et ne peut rien modifier.")}
      </p>
      <form onSubmit={invite} className="flex flex-wrap gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("E-mail de son compte")} aria-label={t("E-mail de son compte")} className="field min-w-0 flex-1 basis-60" />
        <Button type="submit" variant="primary" busy={busy === "invite"}><UserPlus size={16} /> {t("Inviter")}</Button>
        <Button busy={busy === "link"} onClick={createLink}><Link2 size={16} /> {t("Créer un lien")}</Button>
      </form>
      {link && (
        <div className="mt-3 flex items-center gap-2">
          <input readOnly value={link} aria-label={t("Lien d’invitation")} onFocus={(e) => e.target.select()} className="field min-w-0 flex-1 font-mono text-caption" />
          <Button icon aria-label={t("Copier le lien")} onClick={async () => (await copyText(link)) && toast(t("Lien copié"))}><Copy size={16} /></Button>
        </div>
      )}
      {link && <p className="mt-1.5 text-caption text-ink-3">{t("Valable 7 jours, pour une seule personne.")}</p>}

      {(members.length > 0 || sent.length > 0) && (
        <section className="mt-10">
          <SectionTitle>{t("Mon équipe")}</SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {members.map((m) => (
              <Person key={m.id} user={m} detail={t("Membre")}>
                <Button size="sm" variant="ghost" onClick={() => remove(m)}>{t("Retirer")}</Button>
              </Person>
            ))}
            {sent.map((s) => (
              <Person key={`s-${s.id}`} user={{ name: s.to ?? t("Lien d’invitation") }} detail={t("En attente")}>
                <Button size="sm" variant="ghost" onClick={() => act("cancel", { id: s.id })}>{t("Annuler")}</Button>
              </Person>
            ))}
          </ul>
        </section>
      )}

      {joined.length > 0 && (
        <section className="mt-10">
          <SectionTitle>{t("Équipes rejointes")}</SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {joined.map((owner) => {
              const count = data.shared.filter((a) => a.shared.ownerId === owner.id).length;
              return (
                <Person key={owner.id} user={owner} detail={t("{0} Pok{1}", count, count > 1 ? "s" : "")}>
                  {discord[owner.id] ? (
                    <Button asChild size="sm" variant="primary"><a href={discord[owner.id]} target="_blank" rel="noreferrer">{t("Ouvrir l’invitation Discord")}</a></Button>
                  ) : (
                    <Button size="sm" busy={busy === `discord-${owner.id}`} onClick={() => joinDiscord(owner)}><ServiceIcon service="discord" size={14} /> {t("Rejoindre le Discord")}</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => leave(owner)}>{t("Quitter")}</Button>
                </Person>
              );
            })}
          </ul>
        </section>
      )}

      <Friends state={data.friends} onBots={onBots} onChange={async () => onChange()} />
    </Page>
  );
}
