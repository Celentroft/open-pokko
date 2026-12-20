"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy, Eye, EyeOff, ExternalLink, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { HookEditor, SHARE_IDEA } from "@/components/app/hooks";
import { Choice, SettingRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { ago } from "@/lib/format";
import { t } from "@/lib/i18n";
import { IPHONE_SHORTCUT } from "@/lib/share";
import { cn } from "@/lib/utils";

const TELEGRAM_DOC = "https://github.com/open-pokko/open-pokko/blob/main/docs/telegram.md";
const LOOK_EVERY = 2500;

type Test = "" | "asking" | "waiting" | "arrived" | "unreachable" | "unknown";

// Un iPhone ne laisse pas une app web recevoir un partage : un raccourci envoie ce qu'on partage à une adresse secrète.
// Trois gestes : choisir un Pok, copier l'adresse, ajouter le raccourci.
export function IphoneShare({ agents, origin, here }: { agents: any[]; origin: string; here: string }) {
  const [hook, setHook] = useState<any>(undefined);
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState(false);
  const [steps, setSteps] = useState(false);
  const [test, setTest] = useState<Test>("");
  const since = useRef(0);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const next = (await api("hooks")).hooks.find((h) => h.share) ?? null;
    setHook(next);
    return next;
  }, []);
  useEffect(() => {
    load().catch(() => setHook(null));
  }, [load]);

  // Pendant l'essai, on regarde si un partage arrive. De retour sur la page, on regarde tout de suite.
  const moves = (h: any) => Math.max(h?.lastAt ?? 0, h?.last?.at ?? 0);
  useEffect(() => {
    if (test !== "waiting") return;
    const look = () => {
      if (document.visibilityState !== "visible") return;
      load().then((h) => moves(h) > since.current && setTest("arrived"), () => {});
    };
    const timer = setInterval(look, LOOK_EVERY);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [test, load]);

  if (hook === undefined) return null;
  const able = agents.filter((a) => !a.offline && !a.shared);
  const pok = agents.find((a) => a.id === hook?.agentId);
  const url = hook ? `${origin}/api/hook/share/${hook.token}` : "";
  const onPhone = here === "iphone";
  const plain = !origin.startsWith("https://");
  // Un partage est déjà arrivé par cette adresse : le raccourci est en place, le mode d'emploi se replie.
  const renewed = !!hook?.last?.renewed;
  const settled = !!moves(hook) && !renewed && !steps;
  const telegram = agents.find((a) => !a.shared && a.telegram);

  async function run(kind: string, work: () => Promise<unknown>, done: string) {
    setBusy(kind);
    try {
      await work();
      await load();
      if (done) toast(done);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy("");
  }
  // Le premier choix crée l'adresse. Ensuite, changer de Pok la garde : le raccourci continue de marcher.
  const choose = (agentId: string) => run("choose", () => (hook ? api(`hooks/${hook.id}`, "PATCH", { name: hook.name, task: hook.task, agentId }) : api("hooks", "POST", { ...SHARE_IDEA, agentId, share: true })), "");
  const copy = async () => {
    if (!(await copyText(url))) return toast(t("Copie impossible"), { tone: "error" });
    setCopied(true);
    toast(t("Adresse copiée"));
  };
  const renew = () =>
    run("renew", async () => {
      await api(`hooks/${hook.id}`, "PATCH", { renew: true });
      setCopied(false);
      setTest("");
    }, t("Nouvelle adresse prête. L’ancienne ne marche plus."));

  async function tryIt() {
    setTest("asking");
    since.current = moves(hook);
    try {
      const response = await fetch(`${url}?test=1`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
      setTest(response.ok ? "waiting" : "unknown");
    } catch {
      setTest("unreachable");
    }
  }

  if (!able.length && !hook) return <SettingRow title={t("Aucun Pok disponible")} description={t("Réveille un Pok ou crée-en un, puis reviens ici.")} />;

  return (
    <>
      {!onPhone && <p className="px-4 py-3 text-caption text-muted-foreground">{t("Ouvre cette page sur ton iPhone pour copier l’adresse et ajouter le raccourci au même endroit.")}</p>}
      {plain && <Note tone="warning">{t("Cette adresse est en http : ton iPhone peut la refuser, et ton adresse secrète circule en clair sur le réseau. Active d’abord l’adresse sécurisée.")}</Note>}

      <Step n={1} done={!!hook} title={t("Choisis qui reçoit")} description={pok?.paused ? t("{0} est en pause : réveille-le pour qu’il reçoive tes partages.", pok.name) : t("Il regarde ce que tu partages et te répond par une notification.")}>
        <Choice className="w-full max-w-[440px]" label={t("Choisis qui reçoit")} value={hook?.agentId ?? ""} onChange={choose} options={[...(hook ? [] : [{ value: "", label: t("Choisir un Pok…") }]), ...able.map((a) => ({ value: a.id, label: a.name }))]} />
      </Step>

      <Step n={2} done={copied || settled} off={!hook} title={t("Copie ton adresse secrète")} description={t("Qui la connaît peut envoyer des choses à ce Pok. Ne la donne à personne.")}>
        {hook && (
          <>
            <div className="flex min-w-0 items-center gap-1 rounded-control bg-muted pl-3">
              <code data-secret className="min-w-0 flex-1 truncate py-2 font-mono text-caption">{shown ? url : `${origin}/••••••••`}</code>
              <Button variant="ghost" size="sm" icon aria-label={shown ? t("Cacher l’adresse") : t("Voir l’adresse")} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={14} /> : <Eye size={14} />}</Button>
            </div>
            <Button variant={copied || settled ? "secondary" : "primary"} className="max-sm:w-full" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? t("Copiée") : t("Copier l’adresse secrète")}</Button>
          </>
        )}
      </Step>

      <Step n={3} done={settled} off={!hook} title={settled ? t("Le raccourci est en place") : renewed ? t("Donne la nouvelle adresse au raccourci") : IPHONE_SHORTCUT ? t("Ajoute le raccourci") : t("Crée le raccourci, une seule fois")} description={settled ? t("Dans n’importe quelle app : Partager → Pokko.") : renewed ? (IPHONE_SHORTCUT ? t("Dans Raccourcis, touche ••• sur Pokko, puis ⓘ, Configuration et « Personnaliser le raccourci ». Colle la nouvelle adresse.") : t("Dans Raccourcis, touche ••• sur Pokko et remplace l’ancienne adresse par la nouvelle.")) : IPHONE_SHORTCUT ? t("Il te demande ton adresse : colle-la. C’est tout.") : t("Compte trois minutes. Ensuite, Pokko reste dans ton menu Partager.")}>
        {hook && (settled ? (
          <Button size="sm" onClick={() => setSteps(true)}>{t("Revoir les étapes")}</Button>
        ) : renewed ? (
          onPhone && <Button className="max-sm:w-full" asChild><a href="shortcuts://"><ExternalLink size={15} /> {t("Ouvrir Raccourcis")}</a></Button>
        ) : IPHONE_SHORTCUT ? (
          <Button variant={copied ? "primary" : "secondary"} className="max-sm:w-full" asChild><a href={IPHONE_SHORTCUT} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t("Ajouter le raccourci")}</a></Button>
        ) : (
          <>
            {onPhone && <Button variant={copied ? "primary" : "secondary"} className="max-sm:w-full" asChild><a href="shortcuts://create-shortcut"><ExternalLink size={15} /> {t("Ouvrir Raccourcis")}</a></Button>}
            <Recipe />
          </>
        ))}
      </Step>

      {hook && (
        <div className="flex flex-col gap-3 px-4 py-3.5">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-ui font-medium">{t("Vérifie que ça marche")}</div>
              <div className="mt-0.5 text-caption text-muted-foreground">{moves(hook) ? t("Dernier partage : {0}.", ago(moves(hook))) : t("Aucun partage reçu pour l’instant.")}</div>
            </div>
            <Button busy={test === "asking"} onClick={tryIt}>{test ? t("Recommencer") : t("Tester")}</Button>
          </div>
          <div role="status" className="empty:hidden">
            {test === "unreachable" ? (
              <Note tone="error">{origin.endsWith(".ts.net") ? t("Adresse injoignable d’ici. Ouvre l’app Tailscale et vérifie qu’elle est connectée, puis recommence.") : t("Adresse injoignable d’ici. Vérifie que cet appareil est sur le bon réseau et qu’Open-Pokko tourne, puis recommence.")}</Note>
            ) : test === "unknown" ? (
              <Note tone="error">{t("Quelque chose répond à cette adresse, mais ce n’est pas ton partage. Recharge la page, puis recommence.")}</Note>
            ) : test === "waiting" ? (
              <Note tone="wait">{t("L’adresse répond. Maintenant, dans Safari, touche Partager puis Pokko, et reviens ici.")}</Note>
            ) : test === "arrived" || hook.last?.text ? (
              <Note tone={hook.last?.ok === false ? "error" : "ok"}>{hook.last?.text ?? t("Ton partage est bien arrivé.")}</Note>
            ) : null}
          </div>
        </div>
      )}

      {hook && (
        <div className="flex items-center gap-1 px-2 py-2 max-sm:[&_button]:px-2">
          <Button variant="ghost" size="sm" busy={busy === "renew"} onClick={renew}><RefreshCw size={14} /> {t("Changer d’adresse")}</Button>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>{t("Consigne")}</Button>
          <Button variant="ghost" size="sm" icon className="ml-auto" aria-label={t("Supprimer l’adresse")} onClick={async () => (await confirm({ title: t("Supprimer l’adresse ?"), body: t("Le raccourci ne marchera plus."), action: t("Supprimer"), danger: true })) && run("delete", () => api(`hooks/${hook.id}`, "DELETE"), "")}><Trash2 size={14} /></Button>
        </div>
      )}

      <SettingRow title={t("Rien à installer, avec Telegram")} description={telegram ? t("{0} a son bot Telegram : Partager → Telegram → son bot, et c’est envoyé.", telegram.name) : t("Donne un bot Telegram à un Pok : Partager → Telegram → son bot, et c’est envoyé.")}>
        {!telegram && <Button size="sm" asChild><a href={TELEGRAM_DOC} target="_blank" rel="noreferrer">{t("Voir comment")}</a></Button>}
      </SettingRow>

      {editing && hook && (
        <HookEditor
          hook={hook}
          agents={agents}
          onClose={() => setEditing(false)}
          onChange={async () => {
            await load();
            setEditing(false);
          }}
        />
      )}
    </>
  );
}

function Step({ n, title, description, done, off, children }: { n: number; title: string; description: string; done?: boolean; off?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cn("flex gap-3 px-4 py-3.5", off && "opacity-50")}>
      <span aria-hidden className={cn("mt-px grid size-5 shrink-0 place-items-center rounded-full text-micro font-semibold", done ? "bg-success text-white dark:text-black" : "bg-accent text-foreground")}>{done ? <Check size={12} strokeWidth={3} /> : n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div>
          <div className="text-ui font-medium">{title}</div>
          <div className="mt-0.5 text-caption text-muted-foreground">{description}</div>
        </div>
        {children && <div className="flex flex-col items-start gap-2.5 [&>div]:w-full [&>div]:max-w-[440px]">{children}</div>}
      </div>
    </div>
  );
}

const TONES = {
  ok: { className: "bg-success/10 text-foreground", icon: <Check size={14} className="text-success" /> },
  wait: { className: "bg-muted text-foreground", icon: <LoaderCircle size={14} className="animate-spin text-ink-3" /> },
  warning: { className: "bg-warning-tint text-warning", icon: <CircleAlert size={14} /> },
  error: { className: "bg-destructive/10 text-destructive", icon: <CircleAlert size={14} /> },
};
const Note = ({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) => (
  <p className={cn("flex gap-2 rounded-control px-3 py-2 text-caption [&>svg]:mt-0.5 [&>svg]:shrink-0", tone === "warning" && "m-3", TONES[tone].className)}>{TONES[tone].icon}<span className="min-w-0 [overflow-wrap:anywhere]">{children}</span></p>
);

// Tant que le raccourci tout fait n'est pas publié : de quoi le créer soi-même, sans quitter la page.
function Recipe() {
  const fields = [
    [t("Texte"), "text"],
    [t("Fichier"), "file"],
  ];
  return (
    <div className="rounded-control border border-border p-3.5">
      <ol className="flex list-decimal flex-col gap-2 pl-4 text-caption text-muted-foreground marker:text-ink-3">
        <li>{t("Nomme-le Pokko. Touche ⓘ, puis active « Dans la feuille de partage ».")}</li>
        <li>{t("Ajoute l’action « Obtenir le contenu de l’URL » et colle ton adresse dans URL.")}</li>
        <li>
          {t("Touche « En afficher plus ». Méthode : POST. Corps : Formulaire. Puis ajoute deux champs :")}
          <dl className="mt-1.5 grid grid-cols-[auto_auto_1fr] gap-x-3 gap-y-1 rounded-[8px] bg-muted px-3 py-2 text-foreground">
            {fields.map(([kind, key]) => (
              <div key={key} className="contents">
                <dt>{kind}</dt>
                <dd className="font-mono">{key}</dd>
                <dd className="text-right">{t("Entrée de raccourci")}</dd>
              </div>
            ))}
          </dl>
        </li>
        <li>{t("Ajoute « Afficher la notification » avec « Contenu de l’URL » : Pokko te dit ce qu’il a reçu.")}</li>
      </ol>
    </div>
  );
}
