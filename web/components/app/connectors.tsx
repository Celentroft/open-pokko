"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FolderOpen, Plug, Plus } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { CATALOG, type Connector } from "@/lib/connectors";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import brave from "./logos/brave-search.png";
import context7 from "./logos/context7.png";
import deepwiki from "./logos/deepwiki.png";
import github from "./logos/github.png";
import gmail from "./logos/gmail.png";
import googleCalendar from "./logos/google-calendar.png";
import googleDrive from "./logos/google-drive.png";
import huggingface from "./logos/huggingface.png";
import linear from "./logos/linear.jpg";
import microsoft from "./logos/microsoft-learn.png";
import notion from "./logos/notion.png";
import { t } from "@/lib/i18n";

const CARD = "rounded-[26px] border-2 border-border bg-surface shadow-[0_6px_0_var(--edge)]";
const MODES = [
  { id: "auto", label: t("Libre") },
  { id: "ask", label: t("Me demander") },
  { id: "off", label: t("Jamais") },
];
const CATEGORIES = [...new Set(CATALOG.map((c) => c.category))];

// Logos des services de la marketplace. `full` : l'image remplit déjà tout son carré.
const LOGOS: Record<string, { image: { src: string }; full?: boolean }> = {
  deepwiki: { image: deepwiki, full: true },
  context7: { image: context7, full: true },
  "microsoft-learn": { image: microsoft },
  huggingface: { image: huggingface },
  github: { image: github },
  notion: { image: notion },
  linear: { image: linear, full: true },
  "brave-search": { image: brave },
  "google-calendar": { image: googleCalendar },
  gmail: { image: gmail },
  "google-drive": { image: googleDrive },
};

// Le logo du service ; une icône pour les fichiers et les serveurs personnalisés.
function Logo({ id, size = 48 }: { id?: string | null; size?: number }) {
  const logo = id ? LOGOS[id] : null;
  const Icon = id === "files" ? FolderOpen : Plug;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center overflow-hidden rounded-[16px] bg-[#F8ECE2] text-[#2B1D16]" style={{ width: size, height: size }}>
      {logo ? <img src={logo.image.src} alt="" className={cn("size-full object-contain", !logo.full && "p-[7px]")} /> : <Icon size={size * 0.5} />}
    </span>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

// La marketplace : brancher des services (serveurs MCP) pour donner de nouveaux outils aux Poks.
export function Connectors({ agents }: { agents: any[] }) {
  const [list, setList] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [installing, setInstalling] = useState<Connector | "custom" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList((await api("connectors")).connectors);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = list?.find((c) => c.id === openId);
  const installed = new Set(list?.map((c) => c.catalog));

  return (
    <div className="animate-page h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[900px] flex-col gap-4 px-4 pb-12 pt-4 sm:px-6">
        <div>
          <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">{t("Donne des pouvoirs à ta bande")}</h1>
          <p className="mt-1 text-body text-muted-foreground">{t("Branche un service, et tes Poks savent s’en servir.")}</p>
        </div>
        {error && <p role="alert" className="text-ui text-destructive">{error}</p>}

        {!!list?.length && (
          <section className="flex flex-col gap-3">
            <h2 className="mt-2.5 text-[17px] font-semibold text-muted-foreground">{t("Branchés")}</h2>
            <ul className="flex flex-col gap-4">
              {list.map((c) => (
                <li key={c.id} className={cn(CARD, "flex items-center gap-4 px-5 py-4")}>
                  <Logo id={c.catalog} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] font-semibold leading-6">{c.name}</span>
                    <span className="block truncate text-ui text-muted-foreground">
                      {plural(c.tools.filter((t) => t.mode !== "off").length, "outil")} · {c.agents ? (c.agents.length ? plural(c.agents.length, "Pok") : t("aucun Pok")) : t("toute la bande")}
                    </span>
                  </span>
                  <Button onClick={() => setOpenId(c.id)}>{t("Gérer")}</Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {CATEGORIES.map((category) => (
          <section key={category} className="flex flex-col gap-3">
            <h2 className="mt-2.5 text-[17px] font-semibold text-muted-foreground">{category}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CATALOG.filter((c) => c.category === category).map((c) => (
                <li key={c.id} className={cn(CARD, "flex flex-col items-start gap-3 p-5")}>
                  <Logo id={c.id} />
                  <span className="flex-1">
                    <span className="block text-[18px] font-semibold leading-6">{c.name}</span>
                    <span className="mt-1 block text-ui text-muted-foreground">{c.tagline}</span>
                  </span>
                  {installed.has(c.id) ? (
                    <Button onClick={() => setOpenId(list.find((x) => x.catalog === c.id).id)}>{t("Branché ✓")}</Button>
                  ) : (
                    <Button variant="primary" disabled={!list} onClick={() => setInstalling(c)}>{t("Brancher")}</Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <button onClick={() => setInstalling("custom")} className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-[26px] border-[3px] border-dashed border-border-strong p-5 text-[17px] font-medium hover:border-brand">
          <Plus size={20} /> {t("Brancher mon propre serveur MCP")}
        </button>
      </div>

      {installing && (
        <Install
          entry={installing === "custom" ? null : installing}
          onClose={() => setInstalling(null)}
          onDone={async (id) => {
            await load();
            setInstalling(null);
            setOpenId(id);
          }}
        />
      )}
      {open && <Manage connector={open} agents={agents} onClose={() => setOpenId(null)} onChange={load} />}
    </div>
  );
}

function Install({ entry, onClose, onDone }: { entry: Connector | null; onClose: () => void; onDone: (id: string) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", transport: "http", url: "", headers: "", command: "", env: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: string) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const local = (entry?.transport ?? form.transport) === "stdio";

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await api("connectors", "POST", entry ? { catalog: entry.id, values } : form);
      await onDone(id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal label={entry ? t("Brancher {0}", entry.name) : t("Brancher un serveur MCP")} onClose={onClose} dismissable={!busy} className="max-w-[500px]">
      <ModalHeader title={entry ? t("Brancher {0}", entry.name) : t("Mon serveur MCP")} onClose={busy ? undefined : onClose} />
      <form onSubmit={submit} className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {entry ? (
          <>
            <p className="text-muted-foreground">{entry.tagline}</p>
            {entry.transport === "oauth" && (
              <p>
                {t("Tes Poks s’en chargent : ouvre la discussion avec un Pok qui a un ordinateur (navigateur activé dans Pokko Nest) et dis-lui")} <strong>{t("« Branche")} {entry.name} »</strong>.
              </p>
            )}
            {entry.fields?.map((f) => (
              <Field key={f.key} label={f.label}>
                {(props) => {
                  const common = { ...props, required: true, placeholder: f.placeholder, value: values[f.key] ?? "", onChange: (e) => setValues((v) => ({ ...v, [f.key]: e.target.value })) };
                  return f.secret ? <SecretInput {...common} autoComplete="off" /> : <input {...common} className="field" />;
                }}
              </Field>
            ))}
            {entry.help && (
              <a href={entry.help.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start text-ui font-medium text-brand hover:underline">
                {entry.help.text} <ExternalLink size={14} />
              </a>
            )}
          </>
        ) : (
          <>
            <Field label={t("Nom")}>{(p) => <input {...p} required maxLength={40} className="field" placeholder={t("Ma maison")} value={form.name} onChange={set("name")} />}</Field>
            <Segmented label={t("Type de serveur")} className="self-start" value={form.transport} onChange={(transport) => setForm((f) => ({ ...f, transport }))} options={[{ id: "http", label: t("Par adresse") }, { id: "openapi", label: t("API web") }, { id: "stdio", label: t("Par commande") }]} />
            {form.transport !== "stdio" ? (
              <>
                <Field label={form.transport === "openapi" ? t("Description de l’API") : t("Adresse")} hint={form.transport === "openapi" ? t("Le fichier OpenAPI (JSON) du service : chaque opération devient un outil. Lire est libre, le reste te demande.") : undefined}>{(p) => <input {...p} required type="url" className="field" placeholder={form.transport === "openapi" ? "https://exemple.com/openapi.json" : "https://exemple.com/mcp"} value={form.url} onChange={set("url")} />}</Field>
                <Field label={t("En-têtes (facultatif)")} hint={t("Un par ligne.")}>{(p) => <textarea {...p} rows={2} className="field resize-y" placeholder={t("Authorization: Bearer ma-clé")} value={form.headers} onChange={set("headers")} />}</Field>
              </>
            ) : (
              <>
                <Field label={t("Commande")}>{(p) => <input {...p} required className="field" placeholder={t("npx -y mon-serveur-mcp")} value={form.command} onChange={set("command")} />}</Field>
                <Field label={t("Variables (facultatif)")} hint={t("Une par ligne.")}>{(p) => <textarea {...p} rows={2} className="field resize-y" placeholder={t("API_KEY=ma-clé")} value={form.env} onChange={set("env")} />}</Field>
              </>
            )}
          </>
        )}
        {local && (
          <p className="rounded-card border-2 border-warning/40 bg-warning-tint px-4 py-3 text-caption text-warning">
            {t("Ce connecteur lance un programme sur ton serveur. N’en branche que si tu fais confiance à son auteur.")}
          </p>
        )}
        {error && <p role="alert" className="text-ui text-destructive [overflow-wrap:anywhere]">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {busy && local && <span className="text-caption text-muted-foreground">{t("La première fois peut prendre une minute.")}</span>}
          {entry?.transport !== "oauth" && <Button type="submit" variant="primary" busy={busy}>{t("Brancher")}</Button>}
        </div>
      </form>
    </Modal>
  );
}

function Manage({ connector, agents, onClose, onChange }: { connector: any; agents: any[]; onClose: () => void; onChange: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const allowed: string[] = connector.agents ?? agents.map((a) => a.id);

  async function save(change: any) {
    try {
      await api(`connectors/${connector.id}`, "PATCH", change);
      await onChange();
    } catch (e) {
      toast(t("Réglage non enregistré"), { tone: "error", detail: e.message });
    }
  }
  function toggle(id: string) {
    const next = allowed.includes(id) ? allowed.filter((x) => x !== id) : [...allowed, id];
    // Toute la bande cochée : les futurs Poks l'auront aussi.
    save({ agents: agents.every((a) => next.includes(a.id)) ? null : next });
  }
  async function remove() {
    if (!(await confirm({ title: t("Débrancher {0} ?", connector.name), body: t("Tes Poks perdront ses outils et sa clé sera effacée."), action: t("Débrancher"), danger: true }))) return;
    try {
      await api(`connectors/${connector.id}`, "DELETE");
      onClose();
      await onChange();
    } catch (e) {
      toast(t("Impossible de le débrancher"), { tone: "error", detail: e.message });
    }
  }

  return (
    <Modal label={connector.name} onClose={onClose} className="max-w-[620px]">
      <ModalHeader title={connector.name} onClose={onClose} />
      <div className="flex max-h-[calc(92dvh-72px)] flex-col gap-5 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        <section>
          <h3 className="mb-2 font-semibold">{t("Qui peut s’en servir ?")}</h3>
          <div className="flex flex-wrap gap-2">
            {agents.map((a) => (
              <button key={a.id} onClick={() => toggle(a.id)} aria-pressed={allowed.includes(a.id)} className={cn("flex items-center gap-2 rounded-full border-2 py-1 pl-1 pr-3.5 font-medium", allowed.includes(a.id) ? "border-brand bg-brand/10" : "border-border text-muted-foreground opacity-60 hover:opacity-100")}>
                <AgentAvatar agent={{ ...a, paused: false, offline: null }} size={30} />
                {a.name}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="font-semibold">{t("Ses outils")}</h3>
          <p className="mb-2 text-caption text-muted-foreground">{t("« Me demander » affiche une carte à valider avant chaque utilisation.")}</p>
          <ul className="flex flex-col divide-y-2 divide-border">
            {connector.tools.map((tool) => (
              <li key={tool.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-52">
                  <span className="block font-medium first-letter:uppercase">{tool.title}</span>
                  <span className="line-clamp-2 text-caption text-muted-foreground" title={tool.description}>{tool.description}</span>
                </span>
                <Segmented size="sm" label={t("Mode de {0}", tool.title)} options={MODES} value={tool.mode} onChange={(mode) => save({ modes: { [tool.name]: mode } })} />
              </li>
            ))}
          </ul>
        </section>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-caption text-muted-foreground">{connector.source}</span>
          <Button variant="danger" onClick={remove}>{t("Débrancher")}</Button>
        </div>
      </div>
    </Modal>
  );
}
