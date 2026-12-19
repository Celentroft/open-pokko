"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, ExternalLink, Play, ShieldAlert, TriangleAlert, Upload } from "lucide-react";
import { Cage } from "@/components/agents/cage";
import { MiniAppIcon } from "@/components/agents/mini-app-cards";
import { Button, Spinner } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { num, plural } from "@/lib/format";
import { MAX_FILE, type Finding } from "@/lib/pokapp";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export const GUIDE = "https://github.com/open-pokko/mini-apps/blob/main/CONTRIBUTING.md";
export const weight = (bytes: number) => (bytes < 1_000_000 ? t("{0} Ko", num(Math.max(1, Math.round(bytes / 1000)))) : t("{0} Mo", num(bytes / 1_000_000, { maximumFractionDigits: 1 })));

// ── Ce que le contrôle du code a vu (lint, lib/pokapp.ts) ──
const WHY: Record<string, string> = {
  invisible: t("Des caractères invisibles sont cachés dans le code."),
  external: t("Elle cite une adresse Internet."),
  network: t("Elle essaie de joindre Internet."),
  leave: t("Elle essaie d’ouvrir une autre page."),
  code: t("Elle fabrique du code à partir d’un texte."),
  escaped: t("Une partie du code est écrite pour ne pas être lue."),
  buried: t("Du code est caché là où personne ne fait défiler : très loin à droite, ou après des pages vides."),
  lookalike: t("Un mot mélange deux alphabets qui se ressemblent."),
  blob: t("Un long bloc de données illisible est caché dans le code."),
  minified: t("Une partie du code est compressée : personne ne peut la relire."),
  password: t("Elle parle de mot de passe, de clé ou de carte bancaire. Ne lui en donne jamais."),
  login: t("Elle parle de se connecter à un compte. Une mini-app n’en a jamais besoin."),
  brand: t("Elle cite une marque."),
  clear: t("Elle peut effacer toutes ses données d’un coup."),
};

export function Findings({ findings, blocked }: { findings: Finding[]; blocked?: boolean }) {
  if (!findings.length) return null;
  const Icon = blocked ? ShieldAlert : TriangleAlert;
  return (
    <div role={blocked ? "alert" : undefined} className={cn("rounded-card border p-4", blocked ? "border-destructive/30" : "border-warning/30")}>
      <p className={cn("flex items-center gap-2 font-semibold", blocked ? "text-destructive" : "text-warning")}><Icon size={18} /> {blocked ? t("Je ne l’installe pas") : t("À regarder avant de l’ajouter")}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {findings.map((f) => <li key={f.code} className="text-ui">{WHY[f.code] ?? f.code}<code className="mt-0.5 block truncate text-caption text-ink-3">{f.excerpt}</code></li>)}
      </ul>
    </div>
  );
}

// ── Essayer ── La même cage, sans rien qui relie l'app au compte : tout s'efface en fermant.
export function TryApp({ app, action, onClose }: { app: { name: string; icon: string; html: string }; action?: React.ReactNode; onClose: () => void }) {
  return (
    <Modal label={t("Essayer {0}", app.name)} onClose={onClose} dismissable={false} className="flex h-[min(780px,92dvh)] max-w-[430px] flex-col max-sm:pt-[var(--safe-top)]">
      <header className="flex h-13 shrink-0 items-center gap-2.5 border-b border-border pl-4 pr-2">
        <MiniAppIcon icon={app.icon} size={28} />
        <h2 className="min-w-0 flex-1 truncate text-ui font-semibold">{app.name}</h2>
        <Button variant="ghost" size="sm" data-autofocus onClick={onClose}>{t("Fermer")}</Button>
        {action}
      </header>
      <p className="shrink-0 border-b border-border bg-muted px-4 py-2 text-caption text-muted-foreground">{t("C’est un essai : ce que tu y écris s’efface en fermant.")}</p>
      <Cage focus html={app.html} title={app.name} className="min-h-0 w-full flex-1" />
      <div aria-hidden className="h-[var(--safe-bottom)] shrink-0" />
    </Modal>
  );
}

// ── Emporter une app ──
export function ExportApp({ app, author: me, onClose }: { app: any; author: string; onClose: () => void }) {
  // Installée et jamais changée ici : elle garde son auteur.
  const theirs = app.origin && app.release;
  const [author, setAuthor] = useState(me);
  const [description, setDescription] = useState("");
  const [data, setData] = useState(false);
  const link = `/api/mini-apps/${app.id}/export?${new URLSearchParams({ ...(theirs ? {} : { author, description }), ...(data && { data: "1" }) })}`;
  return (
    <Modal label={t("Exporter {0}", app.name)} onClose={onClose} className="max-w-md max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={t("Exporter en .pokapp")} onClose={onClose} />
      <div className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
        <div className="flex items-center gap-3.5">
          <MiniAppIcon icon={app.icon} color={app.maker.color} size={52} />
          <p className="min-w-0 text-ui text-muted-foreground"><strong className="block truncate text-foreground">{app.name}</strong>{t("Un fichier à donner à qui tu veux. Il s’ouvre dans n’importe quel Open-Pokko.")}</p>
        </div>
        {theirs ? (
          <p className="text-caption text-ink-3">{t("Son auteur reste {0}.", app.origin.author || t("sans auteur"))}</p>
        ) : (
          <>
            <Field label={t("Signée")} hint={t("Le nom que verront les autres. Tu peux le laisser vide.")}>{(p) => <input {...p} className="field" maxLength={40} value={author} onChange={(e) => setAuthor(e.target.value)} />}</Field>
            <Field label={t("À quoi elle sert")}>{(p) => <input {...p} className="field" maxLength={200} value={description} placeholder={t("En une phrase, si tu veux")} onChange={(e) => setDescription(e.target.value)} />}</Field>
          </>
        )}
        <SwitchRow title={t("Y mettre mes données")} description={t("Tout ce que tu as noté dans l’app.")} checked={data} onChange={setData} />
        {data && <p role="alert" className="flex gap-2.5 rounded-card bg-warning-tint px-3.5 py-3 text-caption font-medium text-warning"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {t("Qui a ce fichier lira tout ce que tu as noté. Garde-le pour toi, ou pour changer de serveur.")}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Annuler")}</Button>
          <Button asChild variant="primary"><a href={link} download onClick={() => setTimeout(onClose, 300)}><Download size={15} /> {t("Exporter")}</a></Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Proposer une app au catalogue ── Rien ne part tout seul : la personne reçoit un dossier, et le guide.
export function ProposeApp({ app, onClose }: { app: any; onClose: () => void }) {
  const steps = [t("Télécharge les sources : un dossier rangé comme dans le catalogue."), t("Lis le guide, complète la fiche et dessine l’icône."), t("Propose-le sur GitHub. Un humain de l’équipe la relit avant de la publier.")];
  return (
    <Modal label={t("Proposer « {0} »", app.name)} onClose={onClose} className="max-w-md max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={t("Proposer « {0} »", app.name)} onClose={onClose} />
      <div className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
        <p className="text-ui text-muted-foreground">{t("Elle peut servir à d’autres. Rien n’est envoyé d’ici, c’est toi qui décides.")}</p>
        <ol className="flex flex-col gap-2.5">
          {steps.map((step, i) => <li key={i} className="flex gap-3 text-ui"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-caption font-semibold tabular-nums">{i + 1}</span><span className="pt-0.5">{step}</span></li>)}
        </ol>
        <p className="rounded-card bg-muted px-3.5 py-3 text-caption text-muted-foreground">{t("Tes données n’y sont pas. Vérifie quand même le code : un nom ou une adresse écrits dedans seraient publics.")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild><a href={GUIDE} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t("Lire le guide")}</a></Button>
          <Button asChild variant="primary"><a href={`/api/mini-apps/${app.id}/sources`} download><Download size={15} /> {t("Télécharger les sources")}</a></Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Recevoir un fichier ──

const read = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(t("Fichier illisible.")));
    reader.readAsDataURL(file);
  });

// Un bouton, ou un fichier lâché n'importe où sur l'écran. `drop` se pose sur la page, `input` n'importe où dedans.
export function useImport(onAdded: (id: string) => Promise<void> | void) {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const files = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");
  const drop = {
    onDragOver: (e: React.DragEvent) => files(e) && (e.preventDefault(), setDragging(true)),
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false),
    onDrop: (e: React.DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      setDragging(false);
      if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
    },
  };
  const dialogs = (
    <>
      {/* Pas de filtre : sur iPhone, une extension inconnue grise tous les fichiers. Le serveur vérifie. */}
      <input ref={input} type="file" hidden onChange={(e) => { if (e.target.files?.[0]) setFile(e.target.files[0]); e.target.value = ""; }} />
      {dragging && (
        <div aria-hidden className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-panel border-2 border-dashed border-border-strong bg-background/90">
          <p className="flex items-center gap-2 text-title font-semibold"><Upload size={20} /> {t("Lâche ton .pokapp ici")}</p>
        </div>
      )}
      {file && <Received key={`${file.name}${file.lastModified}`} file={file} onClose={() => setFile(null)} onAdded={async (id) => { await onAdded(id); setFile(null); }} />}
    </>
  );
  return { drop, dialogs, pick: () => input.current?.click() };
}

// Le fichier reçu : ce que c'est, d'où ça vient, et de quoi l'essayer avant de l'ajouter.
function Received({ file, onClose, onAdded }: { file: File; onClose: () => void; onAdded: (id: string) => Promise<void> }) {
  const [found, setFound] = useState<any>(null);
  const [error, setError] = useState("");
  const [data, setData] = useState(false);
  const [trying, setTrying] = useState(false);
  const [busy, setBusy] = useState("");
  const content = useRef("");
  const toast = useToast();

  const open = useCallback(async () => {
    try {
      if (file.size > MAX_FILE) throw new Error(t("Ce .pokapp est trop gros : je ne l’ouvre pas."));
      content.current = await read(file);
      setFound(await api("mini-apps/import", "POST", { file: content.current, preview: true }));
    } catch (e) {
      setError(e.message);
    }
  }, [file]);
  useEffect(() => void open(), [open]);

  async function add(into?: { id: string; name: string }) {
    setBusy(into?.id ?? "new");
    try {
      const { id } = await api("mini-apps/import", "POST", { file: content.current, data, into: into?.id });
      await onAdded(id);
      toast(into ? t("« {0} » est à jour", into.name) : t("« {0} » est dans tes mini-apps", found.name), into && !data ? { detail: t("Ses données n’ont pas bougé.") } : undefined);
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  }

  const older = found?.older[0];
  const buttons = (
    <>
      {older && <Button variant="primary" busy={busy === older.id} disabled={!!busy} onClick={() => add(older)}>{t("Mettre à jour « {0} »", older.name)}</Button>}
      <Button variant={older ? "secondary" : "primary"} busy={busy === "new"} disabled={!!busy} onClick={() => add()}>{older ? t("Ajouter à part") : t("Ajouter")}</Button>
    </>
  );
  return (
    <>
      <Modal label={t("Une app reçue")} onClose={onClose} dismissable={!busy} className="max-w-md max-sm:pt-[var(--safe-top)]">
        <ModalHeader title={t("Une app reçue")} onClose={busy ? undefined : onClose} />
        <div className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-1 max-sm:px-4">
          {!found && !error && <p className="flex items-center gap-2 text-muted-foreground"><Spinner /> {t("Ouverture du fichier…")}</p>}
          {error && <p role="alert" className="flex gap-2.5 text-destructive [overflow-wrap:anywhere]"><ShieldAlert size={18} className="mt-0.5 shrink-0" /> {error}</p>}
          {found && (
            <>
              <div className="flex items-center gap-4">
                <MiniAppIcon icon={found.icon} size={64} />
                <div className="min-w-0">
                  <p className="truncate text-title font-semibold">{found.name}</p>
                  <p className="truncate text-caption text-ink-3">{found.author ? t("auteur annoncé : {0}", found.author) : t("sans auteur")} · {weight(found.bytes)}</p>
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-warning-tint px-2 py-0.5 text-micro font-medium text-warning"><ShieldAlert size={12} /> {t("Non vérifiée")}</span>
                </div>
              </div>
              {found.description && <p className="text-ui [overflow-wrap:anywhere]">{found.description}</p>}
              <p className="text-caption text-muted-foreground">{t("Ce fichier ne vient pas du catalogue : personne ne l’a relu, et le nom de l’auteur n’est pas prouvé. L’app tournera enfermée, sans Internet et sans accès à ton compte.")}</p>
              <Findings findings={found.findings} />
              {found.notes > 0 && <SwitchRow title={t("Prendre aussi les données du fichier")} description={older ? t("Elles remplacent les tiennes si tu mets à jour.") : t("Sinon, l’app arrive vide.")} checked={data} onChange={setData} />}
              <div className="flex flex-wrap justify-end gap-2">
                <Button className="mr-auto" onClick={() => setTrying(true)}><Play size={14} /> {t("Essayer")}</Button>
                {buttons}
              </div>
            </>
          )}
        </div>
      </Modal>
      {trying && <TryApp app={found} onClose={() => setTrying(false)} />}
    </>
  );
}
