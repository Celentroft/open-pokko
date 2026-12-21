"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, KeyRound, Plug, Plus, Search, Server, Zap } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ConnectorLogo } from "@/components/app/connector-logo";
import { HandOffButton, MISSING, useHandOff, whoCan } from "@/components/app/hand-off";
import { Hooks } from "@/components/app/hooks";
import { Servers } from "@/components/app/servers";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Page, SectionTitle } from "@/components/ui/page";
import { MarketHead } from "@/components/app/market-head";
import { Segmented } from "@/components/ui/segmented";
import { CATALOG, type Connector } from "@/lib/connectors";
import { api } from "@/lib/client";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

const CARD = "rounded-card border border-border";
const MODES = [
  { id: "auto", label: t("Libre") },
  { id: "ask", label: t("Me demander") },
  { id: "off", label: t("Jamais") },
];
const CATEGORIES = [...new Set(CATALOG.map((c) => c.category))];

const TABS = [
  { id: "services", label: t("Services"), icon: Plug },
  { id: "servers", label: t("Serveurs"), icon: Server },
  { id: "hooks", label: t("Déclencheurs"), icon: Zap },
];
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// On part se connecter chez le service ; il nous renverra ici (voir api/connectors/callback).
async function connect(body: any) {
  const result = await api("connectors", "POST", body);
  if (result.redirect) {
    location.assign(result.redirect);
    // La page va changer : le bouton reste occupé d'ici là.
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  return result.id as string | undefined;
}

// Tout ce qui relie les Poks au reste : des services, les serveurs de l'utilisateur, et des adresses qui les déclenchent.
type HandOff = { computers: any[]; email?: string; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void> };

// `market` : rangé dans le Marketplace (components/app/marketplace.tsx), qui choisit l'onglet et liste « Tes apps ».
export function Connectors({ agents, computers, email, onAsk, onAllow, market }: { agents: any[]; market?: { tab: string; openId: string | null; onOpen: (id: string | null) => void; onList: (list: any[]) => void; onTab: (tab: string) => void } } & HandOff) {
  const [list, setList] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [installing, setInstalling] = useState<Connector | "custom" | null>(null);
  const [ownOpen, setOwnOpen] = useState<string | null>(null);
  const openId = market ? market.openId : ownOpen;
  const setOpenId = market ? market.onOpen : setOwnOpen;
  const [ownTab, setOwnTab] = useState("services");
  const tab = market?.tab ?? ownTab;
  const setTab = market?.onTab ?? setOwnTab;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState("");
  const toast = useToast();

  const onListRef = useRef(market?.onList);
  onListRef.current = market?.onList;
  const load = useCallback(async () => {
    try {
      const found = (await api("connectors")).connectors;
      setList(found);
      onListRef.current?.(found);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
    // Retour d'un service après « Se connecter ».
    const back = sessionStorage.getItem("pokko-connected");
    sessionStorage.removeItem("pokko-connected");
    if (!back) return;
    const { id, error } = JSON.parse(back);
    if (id) setOpenId(id);
    else toast(t("Connexion impossible"), { tone: "error", detail: fromServer(error ?? "") });
  }, [load, toast]);

  async function install(c: Connector) {
    if (c.transport === "ssh") return setTab("servers");
    if (!c.login) return setInstalling(c);
    setBusy(c.id);
    try {
      const id = await connect({ catalog: c.id });
      await load();
      if (id) setOpenId(id);
    } catch (e) {
      toast(t("Connexion impossible"), { tone: "error", detail: e.message });
    }
    setBusy("");
  }

  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = CATALOG.filter((c) => (!category || c.category === category) && words.every((w) => fold(`${c.name} ${c.tagline} ${c.category}`).includes(w)));
  const open = list?.find((c) => c.id === openId);

  if (market)
    return (
      <>
        {tab === "servers" && <MarketHead title={t("Serveurs")} subtitle={t("Tes machines en SSH : tes Poks y lancent des commandes, avec ton accord.")} />}
        {tab === "servers" && <Servers onChange={load} onTools={() => setOpenId(list?.find((c) => c.catalog === "servers")?.id ?? null)} />}
        {tab === "hooks" && <MarketHead title={t("Déclencheurs")} subtitle={t("Des adresses qui réveillent un Pok quand un service les appelle.")} />}
        {tab === "hooks" && <Hooks agents={agents} />}
        {tab === "services" && (
          <>
            <MarketHead title={t("Apps")} subtitle={t("Branche un service, et tes Poks savent s’en servir.")} />
            {error && <p role="alert" className="mb-4 text-ui text-destructive">{error}</p>}
            <div className="sticky top-0 z-10 -mx-1 mb-2 flex items-center gap-2 bg-background px-1 pb-3 pt-1">
              <label className="relative min-w-0 flex-1">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input type="search" className="field w-full pl-9" aria-label={t("Chercher un service")} placeholder={t("Chercher parmi {0} services", CATALOG.length)} value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <Button onClick={() => setInstalling("custom")}><Plus size={15} /> {t("Ajout personnalisé")}</Button>
            </div>
            <div role="group" aria-label={t("Catégories")} className="mb-6 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {["", ...CATEGORIES].map((c) => (
                <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)} className={cn("h-8 shrink-0 rounded-full px-3 text-caption font-medium transition-colors", category === c ? "bg-foreground text-background" : "bg-accent text-muted-foreground hover:text-foreground")}>
                  {c ? t(c) : t("Tout")}
                </button>
              ))}
            </div>
            {!shown.length && (
              <EmptyState compact icon={Search} title={t("Aucun service trouvé")} action={<Button onClick={() => setInstalling("custom")}>{t("Brancher mon serveur MCP")}</Button>}>
                {t("Un serveur MCP ou une API web se branchent aussi par leur adresse.")}
              </EmptyState>
            )}
            <div className="flex flex-col gap-8">
              {CATEGORIES.filter((c) => shown.some((s) => s.category === c)).map((c) => (
                <section key={c}>
                  <h2 className="mb-1 text-ui font-semibold">{t(c)}</h2>
                  <ul className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
                    {shown.filter((s) => s.category === c).map((s) => {
                      const mine = list?.find((x) => x.catalog === s.id);
                      return (
                        <li key={s.id} className="flex items-center gap-3 border-b border-border py-3">
                          <ConnectorLogo id={s.id} size={36} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-ui font-medium">{s.name}</span>
                            <span className="block truncate text-caption text-muted-foreground">{s.tagline}</span>
                          </span>
                          {!mine && s.key && <Button size="sm" variant="ghost" icon aria-label={t("Brancher {0} avec une clé", s.name)} title={t("Avec une clé")} onClick={() => setInstalling(s)}><KeyRound size={14} /></Button>}
                          {mine && !s.many ? (
                            <Button size="sm" variant="ghost" onClick={() => setOpenId(mine.id)}><Check size={14} /> {t("Branché")}</Button>
                          ) : (
                            <Button size="sm" disabled={!list} busy={busy === s.id} aria-label={`${t("Connecter")} · ${s.name}`} onClick={() => install(s)}>
                              <Plus size={14} /> {mine ? t("Un autre") : s.transport === "ssh" ? t("Ajouter") : t("Connecter")}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      {installing && (
        <Install
          entry={installing === "custom" ? null : installing}
          agents={agents}
          computers={computers}
          email={email}
          onAsk={onAsk}
          onAllow={onAllow}
          onClose={() => setInstalling(null)}
          onDone={async (id) => {
            await load();
            setInstalling(null);
            setOpenId(id);
          }}
        />
      )}
      {open && <Manage connector={open} agents={agents} onClose={() => setOpenId(null)} onChange={load} />}
      </>
    );

  return (
    <Page wide title={t("Connecteurs")} subtitle={t("Branche un service, et tes Poks savent s’en servir.")} action={tab === "services" && <Button onClick={() => setInstalling("custom")}><Plus size={15} /> {t("Mon serveur MCP")}</Button>}>
      <Segmented label={t("Connecteurs")} options={TABS} value={tab} onChange={setTab} className="mb-6 max-w-full overflow-x-auto" />
      {tab === "servers" && <Servers onChange={load} onTools={() => setOpenId(list?.find((c) => c.catalog === "servers")?.id ?? null)} />}
      {tab === "hooks" && <Hooks agents={agents} />}
      {tab === "services" && (
      <div className="flex flex-col gap-8">
        {error && <p role="alert" className="text-ui text-destructive">{error}</p>}

        {!!list?.length && !words.length && !category && (
          <section>
            <SectionTitle>{t("Branchés")}</SectionTitle>
            <ul className={cn(CARD, "divide-y divide-border")}>
              {list.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3.5 py-3">
                  <ConnectorLogo id={c.catalog} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui font-medium">{t(c.name)}{c.account && <span className="font-normal text-ink-3"> · {c.account}</span>}</span>
                    {c.expired ? (
                      <span className="block truncate text-caption text-warning">{t("Accès expiré : reconnecte-toi.")}</span>
                    ) : c.outdated ? (
                      <span className="block truncate text-caption text-warning">{t("Mise à jour disponible")}</span>
                    ) : (
                      <span className="block truncate text-caption text-muted-foreground">
                        {plural(c.tools.filter((t) => t.mode !== "off").length, "outil")} · {c.agents ? (c.agents.length ? plural(c.agents.length, "Pok") : t("aucun Pok")) : t("toute la bande")}
                      </span>
                    )}
                  </span>
                  <Button size="sm" onClick={() => setOpenId(c.id)}>{t("Gérer")}</Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <div className="relative mb-3">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input type="search" className="field w-full pl-9" aria-label={t("Chercher un service")} placeholder={t("Chercher parmi {0} services", CATALOG.length)} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div role="group" aria-label={t("Catégories")} className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {["", ...CATEGORIES].map((c) => (
              <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)} className={cn("h-8 shrink-0 rounded-full border px-3 text-caption font-medium", category === c ? "border-border-strong bg-active" : "border-border text-muted-foreground hover:text-foreground")}>
                {c ? t(c) : t("Tout")}
              </button>
            ))}
          </div>
          {!shown.length && (
            <EmptyState compact icon={Search} title={t("Aucun service trouvé")} action={tab === "services" && <Button onClick={() => setInstalling("custom")}>{t("Brancher mon serveur MCP")}</Button>}>
              {t("Un serveur MCP ou une API web se branchent aussi par leur adresse.")}
            </EmptyState>
          )}
          <div className="flex flex-col gap-8">
            {CATEGORIES.filter((c) => shown.some((s) => s.category === c)).map((c) => (
              <section key={c}>
                <SectionTitle>{t(c)}</SectionTitle>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {shown.filter((s) => s.category === c).map((s) => {
                    const mine = list?.find((x) => x.catalog === s.id);
                    return (
                      <li key={s.id} className={cn(CARD, "flex items-start gap-3 p-4")}>
                        <ConnectorLogo id={s.id} />
                        <span className="flex min-w-0 flex-1 flex-col items-start self-stretch">
                          <span className="text-ui font-medium">{s.name}</span>
                          <span className="mb-3 mt-0.5 text-caption text-muted-foreground">{s.tagline}</span>
                          <span className="mt-auto flex flex-wrap gap-1">
                            {mine && <Button size="sm" variant="ghost" onClick={() => setOpenId(mine.id)}>{t("Branché ✓")}</Button>}
                            {(!mine || s.many) && (
                              <Button size="sm" disabled={!list} busy={busy === s.id} aria-label={`${s.login ? t("Se connecter") : t("Brancher")} · ${s.name}`} onClick={() => install(s)}>
                                {mine ? t("Un autre") : s.login ? t("Se connecter") : s.transport === "ssh" ? t("Ajouter") : t("Brancher")}
                              </Button>
                            )}
                            {!mine && s.key && <Button size="sm" variant="ghost" icon aria-label={t("Brancher {0} avec une clé", s.name)} title={t("Avec une clé")} onClick={() => setInstalling(s)}><KeyRound size={14} /></Button>}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </section>
      </div>
      )}

      {installing && (
        <Install
          entry={installing === "custom" ? null : installing}
          agents={agents}
          computers={computers}
          email={email}
          onAsk={onAsk}
          onAllow={onAllow}
          onClose={() => setInstalling(null)}
          onDone={async (id) => {
            await load();
            setInstalling(null);
            setOpenId(id);
          }}
        />
      )}
      {open && <Manage connector={open} agents={agents} onClose={() => setOpenId(null)} onChange={load} />}
    </Page>
  );
}

function Install({ entry, agents, computers, email, onAsk, onAllow, onClose, onDone }: { entry: Connector | null; agents: any[]; onClose: () => void; onDone: (id: string) => Promise<void> } & HandOff) {
  // Un service à connexion (OAuth) : un Pok le branche dans son navigateur, l'utilisateur choisit lequel.
  const { able, missing } = whoCan(agents, computers);
  const { agent, choose } = useHandOff(able);
  const [values, setValues] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", transport: "http", url: "", headers: "", command: "", env: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: string) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Avec une clé, quand on peut aussi se connecter avec son compte.
  const way = entry?.key ?? entry;
  const local = (way?.transport ?? form.transport) === "stdio";

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = await connect(entry ? { catalog: entry.id, values } : form);
      if (id) await onDone(id);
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
              <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-4 max-sm:flex-col max-sm:items-start">
                <p className="min-w-0 flex-1 text-ui text-muted-foreground">
                  {missing ? MISSING[missing] : agent.computer ? t("{0} fait toute la configuration devant toi. Tu n’as qu’à te connecter et autoriser.", agent.name) : t("{0} fait toute la configuration devant toi. Il aura accès à ton ordinateur, dans les limites choisies dans Pokko Nest.", agent.name)}
                </p>
                {agent && <HandOffButton able={able} agent={agent} choose={choose} text={t("Branche {0}", entry.name)} email={email} onAsk={onAsk} onAllow={onAllow} onDone={onClose} />}
              </div>
            )}
            {entry.steps && <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-caption text-muted-foreground">{entry.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
            {way.help && (
              // Une page d'ici (#/house) s'ouvre ici.
              <a href={way.help.url} {...(way.help.url.startsWith("#") ? {} : { target: "_blank", rel: "noreferrer" })} className="inline-flex items-center gap-1.5 self-start text-ui font-medium underline underline-offset-2">
                {way.help.text} {!way.help.url.startsWith("#") && <ExternalLink size={14} />}
              </a>
            )}
            {way.fields?.map((f) => (
              <Field key={f.key} label={f.optional ? t("{0} (facultatif)", f.label) : f.label} hint={f.hint}>
                {(props) => {
                  const common = { ...props, required: !f.optional, placeholder: f.placeholder, value: values[f.key] ?? "", onChange: (e) => setValues((v) => ({ ...v, [f.key]: e.target.value })) };
                  return f.secret ? <SecretInput {...common} autoComplete="off" /> : <input {...common} className="field" />;
                }}
              </Field>
            ))}
          </>
        ) : (
          <>
            <Field label={t("Nom")}>{(p) => <input {...p} required maxLength={40} className="field" placeholder={t("Ma maison")} value={form.name} onChange={set("name")} />}</Field>
            <Segmented label={t("Type de serveur")} className="self-start" value={form.transport} onChange={(transport) => setForm((f) => ({ ...f, transport }))} options={[{ id: "http", label: t("Par adresse") }, { id: "openapi", label: t("API web") }, { id: "stdio", label: t("Par commande") }]} />
            {form.transport !== "stdio" ? (
              <>
                <Field label={form.transport === "openapi" ? t("Description de l’API") : t("Adresse")} hint={form.transport === "openapi" ? t("Le fichier OpenAPI (JSON) du service : chaque opération devient un outil. Lire est libre, le reste te demande.") : undefined}>{(p) => <input {...p} required type="url" className="field" placeholder={form.transport === "openapi" ? "https://exemple.com/openapi.json" : "https://exemple.com/mcp"} value={form.url} onChange={set("url")} />}</Field>
                <Field label={t("En-têtes (facultatif)")} hint={form.transport === "http" ? t("Un par ligne. Laisse vide si le service te fait te connecter avec ton compte.") : t("Un par ligne.")}>{(p) => <textarea {...p} rows={2} className="field resize-y" placeholder={t("Authorization: Bearer ma-clé")} value={form.headers} onChange={set("headers")} />}</Field>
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
          <p className="rounded-card border border-warning/30 bg-warning-tint px-4 py-3 text-caption text-warning">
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
  async function reconnect() {
    try {
      const id = await connect({ reconnect: connector.id });
      if (id) await onChange();
    } catch (e) {
      toast(t("Connexion impossible"), { tone: "error", detail: e.message });
    }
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
    <Modal label={t(connector.name)} onClose={onClose} className="max-w-[620px]">
      <ModalHeader title={t(connector.name)} onClose={onClose} />
      <div className="flex max-h-[calc(92dvh-72px)] flex-col gap-5 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {connector.expired && (
          <div className="flex items-center justify-between gap-3 rounded-card border border-warning/30 bg-warning-tint px-4 py-3 text-ui text-warning">
            {t("L’accès a expiré : tes Poks ne peuvent plus s’en servir.")}
            <Button size="sm" onClick={reconnect}>{t("Se reconnecter")}</Button>
          </div>
        )}
        {connector.outdated && !connector.expired && (
          <div className="rounded-card border border-warning/30 bg-warning-tint px-4 py-3 text-ui text-warning">
            {t("Mise à jour disponible : plus d’outils, par le serveur MCP officiel de Google. Demande à un Pok « Mets à jour mes services Google » : une seule autorisation, et tes réglages restent.")}
          </div>
        )}
        <section>
          <h3 className="mb-2 font-semibold">{t("Qui peut s’en servir ?")}</h3>
          <div className="flex flex-wrap gap-2">
            {agents.map((a) => (
              <button key={a.id} onClick={() => toggle(a.id)} aria-pressed={allowed.includes(a.id)} className={cn("flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-ui font-medium", allowed.includes(a.id) ? "border-border-strong bg-active" : "border-border text-muted-foreground opacity-60 hover:opacity-100")}>
                <AgentAvatar agent={{ ...a, paused: false, offline: null }} size={24} />
                {a.name}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="font-semibold">{t("Ses outils")}</h3>
          <p className="mb-2 text-caption text-muted-foreground">{t("« Me demander » affiche une carte à valider avant chaque utilisation.")}</p>
          <ul className="flex flex-col divide-y divide-border">
            {connector.tools.map((tool) => (
              <li key={tool.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-52">
                  <span className="block font-medium first-letter:uppercase">{fromServer(tool.title)}</span>
                  <span className="line-clamp-2 text-caption text-muted-foreground" title={tool.description}>{tool.description}</span>
                </span>
                <Segmented size="sm" label={t("Mode de {0}", fromServer(tool.title))} options={MODES} value={tool.mode} onChange={(mode) => save({ modes: { [tool.name]: mode } })} />
              </li>
            ))}
          </ul>
        </section>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-caption text-muted-foreground">{t(connector.source)}</span>
          <Button variant="danger" onClick={remove}>{t("Débrancher")}</Button>
        </div>
      </div>
    </Modal>
  );
}
