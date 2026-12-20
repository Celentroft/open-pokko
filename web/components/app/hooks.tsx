"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Plus, RefreshCw, Trash2, Zap } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SectionTitle } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { WhichPok } from "@/components/app/agenda-editors";
import { api } from "@/lib/client";
import { ago, plural } from "@/lib/format";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Des idées pour démarrer : un clic remplit le formulaire.
const IDEAS = [
  { name: t("Raccourci iPhone"), task: t("Réponds à ce que je te dicte, en une ou deux phrases.") },
  { name: t("Nouveau mail important"), task: t("Résume ce mail en deux lignes et dis-moi si je dois répondre aujourd’hui.") },
  { name: t("Alerte du serveur"), task: t("Regarde l’alerte reçue, vérifie l’état du serveur et dis-moi ce qui se passe.") },
  { name: t("Nouvelle commande"), task: t("Note cette commande et préviens-moi si elle sort de l’ordinaire.") },
];

// Partager depuis un iPhone (voir aussi Réglages → Téléphone).
export const SHARE_IDEA = { name: t("Partage iPhone"), task: t("Regarde ce que je viens de partager depuis mon téléphone. Un lien : ouvre-le et résume-le. Un document ou une photo : dis-moi l’essentiel. Trois phrases au plus.") };

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[)|\.(local|ts\.net)$/;

// Les déclencheurs : une adresse secrète qu'un autre service appelle, et un Pok s'y met.
export function Hooks({ agents }: { agents: any[] }) {
  const [hooks, setHooks] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const next = (await api("hooks")).hooks;
      setHooks(next);
      setError("");
      return next;
    } catch (e) {
      setError(e.message);
      return [];
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p role="alert" className="text-ui text-destructive">{error}</p>;
  if (!hooks) return null;
  const create = (idea?: any) => setOpen({ hook: null, idea });

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionTitle action={!!hooks.length && <Button size="sm" onClick={() => create()}><Plus size={14} /> {t("Nouveau")}</Button>}>{t("Déclencheurs")}</SectionTitle>
        {hooks.length ? (
          <ul className={"divide-y divide-border rounded-card border border-border"}>
            {hooks.map((h) => {
              const agent = agents.find((a) => a.id === h.agentId);
              return (
                <li key={h.id} className="flex items-center gap-3 px-3.5 py-3">
                  {agent && <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={32} />}
                  <span className={cn("min-w-0 flex-1", h.paused && "opacity-60")}>
                    <span className="block truncate text-ui font-medium">{h.name}</span>
                    <span className="block truncate text-caption text-muted-foreground">
                      {[agent?.name, h.paused ? t("en pause") : h.count ? `${plural(h.count, "appel")} · ${ago(h.lastAt)}` : t("pas encore appelé")].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Button size="sm" onClick={() => setOpen({ hook: h })}>{t("Gérer")}</Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-card border border-border">
            <EmptyState compact icon={Zap} title={t("Aucun déclencheur")} action={<Button variant="primary" onClick={() => create()}><Plus size={15} /> {t("Nouveau déclencheur")}</Button>}>
              {t("Zapier, Make, n8n, Home Assistant, GitHub ou un raccourci iPhone préviennent un Pok, et il fait ce que tu as demandé.")}
            </EmptyState>
          </div>
        )}
      </section>
      {!hooks.length && (
        <section>
          <SectionTitle>{t("Des idées")}</SectionTitle>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {IDEAS.map((idea) => (
              <li key={idea.name}>
                <button onClick={() => create(idea)} className="h-full w-full rounded-card border border-border p-4 text-left hover:bg-hover">
                  <span className="block text-ui font-medium">{idea.name}</span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">{idea.task}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {open && (
        <HookEditor
          key={open.hook?.id ?? "new"}
          hook={open.hook}
          idea={open.idea}
          agents={agents}
          onClose={() => setOpen(null)}
          onChange={async (id) => {
            const next = await load();
            setOpen(id ? { hook: next.find((h) => h.id === id) } : null);
          }}
        />
      )}
    </div>
  );
}

const EXAMPLES = [
  { id: "iphone", label: t("iPhone : dicter") },
  { id: "share", label: t("iPhone : partager") },
  { id: "app", label: t("Zapier, Make, n8n") },
  { id: "curl", label: t("Commande") },
];

// origin : l'adresse d'Open-Pokko à donner, si ce n'est pas celle de la page. start : le mode d'emploi montré d'abord.
export function HookEditor({ hook, idea, agents, origin, start, onClose, onChange }: { hook: any; idea?: any; agents: any[]; origin?: string; start?: string; onClose: () => void; onChange: (id?: string) => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const able = agents.filter((a) => !a.offline && !a.shared);
  const [form, setForm] = useState({ name: hook?.name ?? idea?.name ?? "", task: hook?.task ?? idea?.task ?? "", agentId: hook?.agentId ?? able[0]?.id ?? "" });
  const [busy, setBusy] = useState("");
  const [example, setExample] = useState(start ?? (hook?.name === SHARE_IDEA.name ? "share" : "iphone"));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const url = hook ? `${origin ?? location.origin}/api/hook/${hook.token}` : "";

  async function run(kind: string, work: () => Promise<any>, done: string, id?: string | ((result: any) => string)) {
    setBusy(kind);
    try {
      const result = await work();
      await onChange(typeof id === "function" ? id(result) : id);
      if (done) toast(done);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy("");
  }
  const patch = (body: any) => () => api(`hooks/${hook.id}`, "PATCH", body);
  const copy = async (text: string) => ((await copyText(text)) ? toast(t("Adresse copiée")) : toast(t("Copie impossible"), { tone: "error" }));

  return (
    <Modal label={hook ? hook.name : t("Nouveau déclencheur")} onClose={onClose} dismissable={!!hook} className="max-w-[560px]">
      <ModalHeader title={hook ? hook.name : t("Nouveau déclencheur")} onClose={onClose} />
      <div className="flex max-h-[calc(92dvh-72px)] flex-col gap-5 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {hook && (
          <section className="flex flex-col gap-3 rounded-card border border-border p-4">
            <div className="flex items-center gap-2">
              <input readOnly aria-label={t("Adresse secrète")} value={url} onFocus={(e) => e.target.select()} className="field min-w-0 flex-1 font-mono text-caption" />
              <Button variant="primary" onClick={() => copy(url)}><Copy size={14} /> {t("Copier")}</Button>
            </div>
            <p className="text-caption text-muted-foreground">{t("Garde-la pour toi : qui la connaît peut faire travailler ce Pok. 30 appels par heure au plus.")}</p>
            <Segmented size="sm" label={t("Comment s’en servir")} options={EXAMPLES} value={example} onChange={setExample} className="max-w-full self-start overflow-x-auto" />
            {example === "iphone" && (
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-caption text-muted-foreground">
                <li>{t("Dans l’app Raccourcis : ajoute « Dicter du texte », puis « Obtenir le contenu de l’URL ».")}</li>
                <li>{t("Colle l’adresse en ajoutant ?wait=1 à la fin. Méthode : POST. Corps : Formulaire, avec un champ « texte » = Texte dicté.")}</li>
                <li>{t("Termine par « Énoncer le texte » : ton Pok te répond à voix haute, même depuis Siri.")}</li>
              </ol>
            )}
            {example === "share" && (
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-caption text-muted-foreground">
                <li>{t("Copie l’adresse sur ton iPhone. Dans l’app Raccourcis, crée un raccourci, touche ⓘ et active « Afficher dans la feuille de partage ».")}</li>
                <li>{t("Ajoute « Obtenir le contenu de l’URL » et colle l’adresse. Méthode : POST. Corps : Formulaire.")}</li>
                <li>{t("Ajoute deux champs : un Texte nommé « texte » et un Fichier nommé « fichier ». Dans les deux, mets « Entrée de raccourci ».")}</li>
                <li>{t("C’est prêt : Partager → ton raccourci. La réponse arrive en notification et dans la conversation.")}</li>
              </ol>
            )}
            {example === "app" && <p className="text-caption text-muted-foreground">{t("Choisis l’action « Webhook » (ou « HTTP »), méthode POST, et colle l’adresse. Envoie ce que tu veux, en JSON ou en formulaire : le Pok lit tout.")}</p>}
            {example === "curl" && <code className="rounded-control bg-muted p-3 font-mono text-caption [overflow-wrap:anywhere]">{`curl -d '${t("Le disque est presque plein")}' ${url}`}</code>}
            {example !== "share" && PRIVATE.test(location.hostname) && <p className="rounded-control bg-warning-tint px-3 py-2 text-caption text-warning">{t("Cette adresse ne marche que sur ton réseau. Pour un service sur Internet (Zapier…), ouvre Open-Pokko par une adresse publique en https.")}</p>}
          </section>
        )}
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (hook) run("save", patch(form), t("Déclencheur modifié"));
            else run("save", () => api("hooks", "POST", form), "", (r) => r.id);
          }}
        >
          <Field label={t("Nom")}>{(p) => <input {...p} data-autofocus={!hook || undefined} required maxLength={60} className="field" placeholder={t("Nouveau mail important")} value={form.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
          <Field label={t("Ce qu’il doit faire")}>{(p) => <textarea {...p} required rows={3} maxLength={2000} className="field" placeholder={t("Résume ce que tu reçois et dis-moi si c’est urgent.")} value={form.task} onChange={(e) => set({ task: e.target.value })} />}</Field>
          <WhichPok label={t("Qui s’en charge")} agents={able} value={form.agentId} onChange={(agentId) => set({ agentId })} />
          <div className="flex flex-wrap items-center gap-2">
            {hook && (
              <>
                <label className="mr-auto flex items-center gap-2 text-ui"><Switch checked={!hook.paused} onChange={(on) => run("pause", patch({ paused: !on }), "", hook.id)} aria-label={t("Actif")} /> {hook.paused ? t("En pause") : t("Actif")}</label>
                <Button variant="ghost" busy={busy === "renew"} onClick={async () => (await confirm({ title: t("Changer l’adresse ?"), body: t("L’ancienne ne marchera plus."), action: t("Changer") })) && run("renew", patch({ renew: true }), t("Nouvelle adresse prête"), hook.id)}><RefreshCw size={14} /> {t("Nouvelle adresse")}</Button>
                <Button variant="ghost" icon aria-label={t("Supprimer {0}", hook.name)} onClick={async () => (await confirm({ title: t("Supprimer {0} ?", hook.name), body: t("Son adresse ne marchera plus."), action: t("Supprimer"), danger: true })) && run("delete", () => api(`hooks/${hook.id}`, "DELETE"), "")}><Trash2 size={15} /></Button>
              </>
            )}
            <Button type="submit" variant="primary" className={hook ? undefined : "ml-auto"} busy={busy === "save"} disabled={!form.agentId}>{hook ? t("Enregistrer") : t("Créer l’adresse")}</Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
