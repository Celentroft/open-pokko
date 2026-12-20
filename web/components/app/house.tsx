"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Brain, CircleArrowUp, Ellipsis, Laptop, MessagesSquare, Mic, Monitor, NotebookPen, Pause, Plus, RotateCw, Search, Trash2 } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { refreshVoice } from "@/components/agents/voice";
import { ConnectComputer, Copyable, Steps } from "@/components/app/connect-computer";
import { LogoMark } from "@/components/brand/logo";
import { POK_COLORS } from "@/components/brand/pok";
import { ServiceIcon } from "@/components/brand/services";
import { Button, Spinner } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Page, SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { fromServer, language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// La maison des Poks : tout ce qui tourne autour d'Open-Pokko, et si ça marche. D'ici s'installent
// la voix (Chirp) et les notes (Den). Le serveur décide de tout (lib/server/house.ts) : cette page
// n'envoie que le nom du service et celui de l'action.

// on : marche. busy : en cours. off : éteint exprès. problem : à régler. empty : pas encore là.
type Tone = "on" | "busy" | "off" | "problem" | "empty";
type Act = { label: string; run: () => void; primary?: boolean };
// `room` : le nom courant, quand `name` est celui du produit.
type Item = { id: string; icon: React.ReactNode; name: string; room?: string; tone: Tone; status: string; hint?: React.ReactNode; code?: string; action?: Act; menu?: MenuItem[]; progress?: number | null; children?: React.ReactNode };

const DOT: Record<Tone, string> = { on: "bg-success", busy: "animate-pulse bg-computer", off: "bg-ink-3", problem: "bg-warning", empty: "border border-current opacity-60" };
const WORD: Record<Tone, string> = { on: "text-muted-foreground", busy: "text-computer", off: "text-muted-foreground", problem: "text-warning", empty: "text-muted-foreground" };

const decimal = (n: number) => (language() === "fr" ? String(n).replace(".", ",") : String(n));
// Espace insécable : le nombre ne quitte pas son unité.
const weight = (mb: number) => (mb < 1000 ? t("{0} Mo", Math.round(mb)) : t("{0} Go", decimal(Math.round(mb / 100) / 10))).replace(" ", "\u00a0");

const SERVICE = {
  voice: {
    product: "Pokko Chirp",
    icon: Mic,
    name: t("La voix"),
    pitch: t("Donne une voix à tes Poks, et des oreilles pour t’écouter. Tout reste chez toi, gratuitement."),
    install: t("Installer la voix"),
    memory: (mb: number) => t("jusqu’à {0} de mémoire quand ils parlent, presque rien sinon", weight(mb)),
    works: t("Tes Poks parlent et t’écoutent."),
    remove: { title: t("Désinstaller la voix ?"), body: (volume: string) => t("Tes Poks ne parleront plus et n’entendront plus le micro. Les voix déjà téléchargées restent dans le volume « {0} » : la remettre sera rapide.", volume) },
    kept: t("Les voix téléchargées la dernière fois sont toujours là."),
    repo: "chirp",
    link: "http://chirp:8000/v1",
    direct: "http://127.0.0.1:8000/v1",
    up: "docker compose up -d",
  },
  notes: {
    product: "Pokko Den",
    icon: NotebookPen,
    name: t("Les notes"),
    pitch: t("Une mémoire longue pour tes Poks : ils notent ce qu’ils apprennent, et s’en souviennent avant de te répondre."),
    install: t("Installer les notes"),
    memory: (mb: number) => t("{0} de mémoire au plus", weight(mb)),
    works: t("Tes Poks se souviennent."),
    remove: { title: t("Désinstaller les notes ?"), body: (volume: string) => t("Tes Poks n’auront plus cette mémoire. Tes notes, elles, ne sont pas effacées : elles restent dans le volume « {0} ». Réinstalle, et tes Poks les retrouvent.", volume) },
    kept: t("Tes notes d’avant sont toujours là : elles reviendront avec."),
    repo: "den",
    link: "http://den:7777",
    direct: "http://127.0.0.1:7777",
    up: 'echo "DEN_TOKEN=$(openssl rand -hex 24)" > .env\ndocker compose up -d',
  },
};
type Service = keyof typeof SERVICE;

const STEP: Record<string, string> = {
  queue: t("Attend son tour…"),
  download: t("Téléchargement…"),
  unpack: t("Rangement des fichiers…"),
  start: t("Démarrage…"),
  prepare: t("Prépare ses voix…"),
  link: t("Présentation à tes Poks…"),
};

// Pourquoi on ne peut pas installer. Les chiffres s'écrivent ici, dans la langue de la page.
function why({ code, text, have, need }: any) {
  if (code === "small") return t("Cette machine a {0} de mémoire : il en faut au moins {1}.", weight(have), weight(need));
  if (code === "memory") return t("Il reste {0} de mémoire libre : il en faut au moins {1}. Ferme autre chose, puis reviens.", weight(have), weight(need));
  if (code === "disk") return t("Il reste {0} sur le disque : il en faut au moins {1}.", weight(have), weight(need));
  return fromServer(text);
}

// Relu souvent pendant une installation, rarement sinon, jamais onglet caché.
function useHouse() {
  const [house, setHouse] = useState<any>(null);
  const [lost, setLost] = useState(false);
  const load = useCallback(() => api("house").then((h) => (setHouse(h), setLost(false)), () => setLost(true)), []);
  const busy = !!house?.voice.job || !!house?.notes.job;
  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), busy ? 1200 : 12_000);
    return () => clearInterval(timer);
  }, [load, busy]);
  return { house, setHouse, lost, load };
}

export function House({ data, onGo, onSettings, onChange }: { data: any; onGo: (id: string) => void; onSettings: (tab: string, agentId?: string) => void; onChange: () => Promise<void> }) {
  const { house, setHouse, lost, load } = useHouse();
  const [update, setUpdate] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [asking, setAsking] = useState("");
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => {
    api("update").then((u) => setUpdate((u.status?.check?.behind ?? 0) > 0), () => {});
  }, []);

  // La voix vient d'arriver ou de partir : le micro apparaît ou disparaît tout de suite dans les conversations.
  const speaks = house && house.voice.link === "ours" && house.voice.answer === "ok";
  const before = useRef(speaks);
  useEffect(() => {
    if (before.current !== null && before.current !== speaks) void refreshVoice();
    before.current = speaks;
  }, [speaks]);

  async function ask(service: Service, action: "install" | "restart" | "stop" | "remove") {
    setAsking(`${service}:${action}`);
    try {
      setHouse(await api("house", "POST", { service, action }));
    } catch (e) {
      toast(t("Ça n’a pas marché"), { tone: "error", detail: e.message });
      await load();
    }
    setAsking("");
  }
  async function remove(service: Service) {
    const { title, body } = SERVICE[service].remove;
    if (await confirm({ title, body: body(house[service].volume), action: t("Désinstaller"), danger: true })) await ask(service, "remove");
  }

  const rooms: { id: string; label: string; short?: string; items: Item[]; add?: { label: string; run: () => void }; empty?: string }[] = [
    { id: "app", label: t("L’app"), items: appItems(data, house, update, onSettings) },
    { id: "voice", label: SERVICE.voice.name, items: house ? [serviceItem("voice", house, ask, remove, () => onSettings("voice"))] : [] },
    { id: "notes", label: SERVICE.notes.name, items: house ? [serviceItem("notes", house, ask, remove, () => onGo("connectors"))] : [] },
    { id: "burrows", label: t("Les terriers"), short: t("Terriers"), items: computerItems(data.computers.filter((c) => c.burrow), house, onGo), add: { label: t("Voir les ordinateurs"), run: () => onGo("computers") }, empty: t("Un terrier est un bureau rien qu’à un Pok, sur ton serveur : il y navigue et y travaille sans toucher à tes affaires.") },
    { id: "computers", label: t("Tes ordinateurs"), short: t("Ordinateurs"), items: computerItems(data.computers.filter((c) => !c.burrow), house, onGo), add: { label: t("Relier un ordinateur"), run: () => setConnecting(true) }, empty: t("Avec Pokko Nest, un Pok peut travailler sur ton ordinateur, avec ton accord.") },
    { id: "channels", label: t("Les messageries"), short: t("Messageries"), items: channelItems(data.agents, onSettings), add: { label: t("Brancher une messagerie"), run: () => onSettings("applications") }, empty: t("Parle à un Pok depuis Telegram, Discord, Slack ou Teams.") },
  ];
  const installing = !!house?.voice.job || !!house?.notes.job;
  const problems = house ? rooms.flatMap((r) => r.items).filter((i) => i.tone === "problem") : [];

  return (
    <Page title={t("La maison des Poks")} subtitle={t("Tout ce qui tourne pour eux, et si ça marche.")}>
      <Facade
        agents={data.agents}
        rooms={rooms.map((r) => ({ id: r.id, label: r.short ?? r.label, tone: !house && (r.id === "voice" || r.id === "notes") ? "busy" : toneOf(r.items) }))}
        summary={lost ? t("La maison ne répond pas. Nouvel essai dans un instant…") : !house ? t("Un instant, je fais le tour…") : !problems.length ? (installing ? t("Installation en cours…") : t("Tout marche.")) : problems.length === 1 ? t("Une chose à régler : {0}.", problems[0].room ?? problems[0].name) : t("{0} choses à régler : {1}.", problems.length, problems.map((p) => p.room ?? p.name).join(", "))}
        tone={lost || problems.length ? "problem" : !house || installing ? "busy" : "on"}
      />
      {rooms.map((room) => (
        <section key={room.id} id={`room-${room.id}`} className="mt-8 scroll-mt-4">
          <SectionTitle action={room.add && room.items.length > 0 && <Button size="sm" variant="ghost" className="-mr-3" onClick={room.add.run}>{room.add.label}</Button>}>{room.label}</SectionTitle>
          <div className="divide-y divide-border rounded-card border border-border">
            {room.items.map((item) => <Row key={item.id} item={item} asking={asking} />)}
            {!room.items.length && (room.empty ? (
              <div className="flex items-center gap-4 px-4 py-3.5 max-sm:flex-col max-sm:items-start">
                <p className="min-w-0 flex-1 text-ui text-muted-foreground">{room.empty}</p>
                <Button size="sm" onClick={room.add!.run}>{room.add!.label}</Button>
              </div>
            ) : (
              <div className="grid h-16 place-items-center"><Spinner /></div>
            ))}
          </div>
        </section>
      ))}
      {connecting && <ConnectComputer onClose={() => (setConnecting(false), void onChange())} />}
    </Page>
  );
}

// Une pièce vaut ce que vaut ce qu'elle a de moins bien.
const toneOf = (items: Item[]): Tone => (["problem", "busy", "on", "off", "empty"] as Tone[]).find((tone) => items.some((i) => i.tone === tone)) ?? "empty";

// ── La façade : une fenêtre par pièce, un Pok derrière chaque fenêtre allumée ──
const MASCOTS = Object.values(POK_COLORS).map((color, i) => ({ id: `m${i}`, name: "", color, shape: "pebble", eyes: "capsules", mouth: "smile" }));
const MOOD: Record<Tone, string> = { on: "available", busy: "working", off: "offline", problem: "blocked", empty: "offline" };
const SAYS: Record<Tone, string> = { on: t("Marche"), busy: t("En cours"), off: t("En pause"), problem: t("À régler"), empty: t("Pas installé") };

function Facade({ agents, rooms, summary, tone }: { agents: any[]; rooms: { id: string; label: string; tone: Tone }[]; summary: string; tone: Tone }) {
  return (
    <div className="house">
      <svg aria-hidden viewBox="0 0 680 92" preserveAspectRatio="none" className="house-roof"><path d="M486 60V14h44v62z" className="house-chimney" /><path d="M14 92 320 8q20-5.500 40 0l306 84z" /></svg>
      <div className="house-walls">
        <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:gap-x-6">
          {rooms.map((room, i) => {
            const agent = agents[i % Math.max(1, agents.length)] ?? MASCOTS[i % MASCOTS.length];
            return (
              <button key={room.id} type="button" onClick={() => document.getElementById(`room-${room.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" })} aria-label={`${room.label} : ${SAYS[room.tone]}`} className="group flex min-w-0 flex-col items-center gap-2 rounded-control">
                <span className="house-window" data-tone={room.tone}>
                  {room.tone === "empty" ? <Plus size={20} className="m-auto text-ink-3" /> : <AgentAvatar key={room.tone} agent={agent} size={44} mood={MOOD[room.tone]} tone={undefined} className={cn("house-pok", room.tone === "off" && "opacity-60")} />}
                  {room.tone === "problem" && <span aria-hidden className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-[#F59E0B] text-micro font-bold text-black">!</span>}
                </span>
                <span className="max-w-full truncate text-caption font-medium">{room.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p role="status" className="px-4 pt-4 text-center text-title font-semibold text-balance">
        <span aria-hidden className={cn("mr-2 inline-block size-2 rounded-full align-middle", DOT[tone])} />
        {summary}
      </p>
    </div>
  );
}

// ── Une ligne : ce que c'est, si ça marche, et quoi faire sinon ──
function Row({ item, asking }: { item: Item; asking: string }) {
  const { action } = item;
  const waiting = asking.startsWith(`${item.id}:`);
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-control bg-muted text-muted-foreground", item.tone === "on" && "text-foreground")}>{item.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <h3 className="min-w-0 text-ui font-semibold [overflow-wrap:anywhere]">{item.name}</h3>
            <span className={cn("text-caption", WORD[item.tone])}>
              <span aria-hidden className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", DOT[item.tone])} />
              {item.status}
            </span>
          </div>
          {item.hint && <div className="mt-0.5 text-caption text-muted-foreground [overflow-wrap:anywhere]">{item.hint}</div>}
          {item.progress !== undefined && (
            <div role="progressbar" aria-label={item.status} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress ?? undefined} className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <span className={cn("block h-full rounded-full bg-computer transition-[width] duration-700", item.progress === null && "house-wait")} style={{ width: item.progress === null ? "35%" : `${Math.max(3, item.progress)}%` }} />
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action && <Button size="sm" variant={action.primary ? "primary" : "secondary"} busy={waiting} className="max-sm:hidden" onClick={action.run}>{action.label}</Button>}
          {item.menu && <Menu label={item.name} width={200} items={item.menu} trigger={<Button size="sm" variant="ghost" icon aria-label={t("Plus d’options pour {0}", item.name)}><Ellipsis size={16} /></Button>} />}
        </div>
      </div>
      {(item.code || item.children) && <div className="sm:pl-12">{item.code && <Copyable text={item.code} label={t("Copier la commande")} />}{item.children}</div>}
      {/* Sur téléphone, le bouton passe sous tout le reste : après la commande à copier, s'il y en a une. */}
      {action && <Button size="sm" variant={action.primary ? "primary" : "secondary"} busy={waiting} className="ml-12 mt-3 sm:hidden" onClick={action.run}>{action.label}</Button>}
    </div>
  );
}

// ── L'app elle-même ──
function appItems(data: any, house: any, update: boolean, onSettings: (tab: string) => void): Item[] {
  const main = data.providers.find((p) => p.active);
  const covered = data.providers.some((p) => p.backup > 0 && !p.trouble);
  const look = { label: t("Voir les fournisseurs"), run: () => onSettings("providers") };
  const brain: Pick<Item, "tone" | "status" | "hint" | "action"> = !main
    ? { tone: "problem", status: t("Pas branché"), hint: t("Sans modèle d’IA, tes Poks ne peuvent pas répondre."), action: { label: t("Brancher un modèle"), run: look.run, primary: true } }
    : main.trouble
      ? covered
        ? { tone: "on", status: t("Marche"), hint: t("{0} est en panne : un secours répond à sa place.", main.name), action: look }
        : { tone: "problem", status: t("En panne"), hint: t("{0} ne répond plus : regarde ce qu’il dit, ou ajoute un secours.", main.name), action: look }
      : { tone: "on", status: t("Marche"), hint: [main.name, main.defaultModel].filter(Boolean).join(" · ") };
  return [
    { id: "pokko", icon: <LogoMark size={18} />, name: data.instance.name, tone: "on", status: update ? t("Mise à jour prête") : t("Marche"), hint: t("Version {0}", process.env.NEXT_PUBLIC_COMMIT || "dev"), ...(update ? { action: { label: t("Mettre à jour"), run: () => onSettings("updates") } } : {}) },
    { id: "brain", icon: <Brain size={18} />, name: t("Le modèle d’IA"), ...brain },
    ...(house && house.search !== null
      ? [
          house.search
            ? ({ id: "search", icon: <Search size={18} />, name: t("La recherche web"), tone: "on", status: t("Marche") } as Item)
            : ({ id: "search", icon: <Search size={18} />, name: t("La recherche web"), tone: "problem", status: t("Ne répond pas"), hint: t("Tes Poks ne peuvent plus chercher sur le web. Relance-la, dans le dossier d’Open-Pokko sur ton serveur :"), code: "docker compose up -d searxng" } as Item),
        ]
      : []),
  ];
}

// ── La voix et les notes ──
function serviceItem(service: Service, house: any, ask: (service: Service, action: "install" | "restart" | "stop" | "remove") => void, remove: (service: Service) => void, connect: () => void): Item {
  const s = SERVICE[service];
  const r = house[service];
  const install = () => ask(service, "install");
  const base = { id: service, icon: <s.icon size={18} />, name: s.product, room: s.name };
  if (r.job) {
    const step = r.job.step === "download" && r.job.percent === null ? "unpack" : r.job.step;
    return { ...base, tone: "busy", status: r.job.percent === null ? STEP[step] : t("Téléchargement… {0} %", r.job.percent), hint: r.job.step === "prepare" ? t("Ses voix et son oreille arrivent : quelques minutes la première fois. Tu peux fermer cette page, ça continue.") : t("Tu peux fermer cette page : ça continue."), progress: r.job.percent, action: { label: t("Annuler"), run: () => ask(service, "remove") } };
  }
  const menu: MenuItem[] = [
    ...(r.running ? [{ label: t("Relancer"), icon: RotateCw, onSelect: () => ask(service, "restart") }, { label: t("Arrêter"), icon: Pause, onSelect: () => ask(service, "stop") }] : []),
    ...(r.update ? [{ label: t("Mettre à jour"), icon: CircleArrowUp, onSelect: install }] : []),
    { label: t("Désinstaller"), icon: Trash2, danger: true, onSelect: () => remove(service) },
  ];
  const hand = <ByHand service={service} house={house} connect={connect} />;
  const failed = r.error && <span className="text-warning">{fromServer(r.error)}</span>;

  if (r.installed) {
    const here = { ...base, menu };
    if (failed) return { ...here, tone: "problem", status: t("Pas terminé"), hint: failed, action: { label: t("Réessayer"), run: install, primary: true } };
    if (!r.running && !r.restarting) return { ...here, tone: "off", status: t("Arrêté"), hint: service === "voice" ? t("Tes Poks ne parlent plus et n’entendent plus le micro.") : t("Tes Poks répondent sans leurs notes."), action: { label: t("Rallumer"), run: () => ask(service, "restart"), primary: true } };
    if (!r.link) return { ...here, tone: "problem", status: t("Pas relié"), hint: t("Il tourne, mais tes Poks ne s’en servent pas."), action: { label: t("Relier"), run: install, primary: true } };
    if (r.answer === "refused") return { ...here, tone: "problem", status: t("Mot de passe refusé"), hint: t("Désinstalle-le puis réinstalle-le : rien n’est effacé.") };
    if (r.answer !== "ok" && r.link === "ours") return { ...here, tone: "problem", status: t("Ne répond pas"), hint: t("Relance-le. S’il s’arrête encore, la mémoire de la machine est peut-être pleine."), action: { label: t("Relancer"), run: () => ask(service, "restart"), primary: true } };
    return { ...here, tone: "on", status: r.update ? t("Marche, nouvelle version prête") : t("Marche"), hint: r.owner ? t("Relié au compte de {0}.", r.owner) : s.works, ...(r.update ? { action: { label: t("Mettre à jour"), run: install } } : {}) };
  }
  if (r.link === "yours") {
    const check = { label: t("Vérifier l’adresse"), run: connect };
    if (r.answer === "ok") return { ...base, tone: "on", status: t("Marche"), hint: `${s.works} ${t("Branché par toi : {0}", r.at)}` };
    return { ...base, tone: "problem", status: r.answer === "refused" ? t("Mot de passe refusé") : t("Ne répond pas"), hint: r.answer === "refused" ? t("{0} n’accepte plus le jeton enregistré.", r.at) : t("Branché par toi, mais {0} ne répond plus. Vérifie qu’il tourne, et son adresse.", r.at), action: check };
  }
  // Le branchement est resté, le conteneur est parti.
  if (r.link === "ours" && r.answer === "ok") return { ...base, tone: "on", status: t("Marche"), hint: s.works };
  if (r.link === "ours") return { ...base, tone: "problem", status: t("Conteneur disparu"), hint: r.blocked ? why(r.blocked) : t("Quelqu’un l’a retiré du serveur. Réinstalle-le : rien n’est perdu."), ...(r.blocked ? { children: hand } : { action: { label: t("Réinstaller"), run: install, primary: true } }) };
  if (failed) return { ...base, tone: "problem", status: t("Pas installé"), hint: failed, menu: [{ label: t("Oublier cette installation"), icon: Trash2, onSelect: () => ask(service, "remove") }], action: { label: t("Réessayer"), run: install, primary: true } };
  if (r.blocked?.code === "found") return { ...base, tone: "problem", status: t("À relier"), hint: fromServer(r.blocked.text), children: hand };

  const need = t("{0} à télécharger, {1} sur le disque, {2}.", weight(r.needs.download), weight(r.needs.disk), s.memory(r.needs.memory));
  const about = <>{s.pitch}{r.kept && <span className="mt-1 block">{s.kept}</span>}</>;
  if (r.blocked)
    return { ...base, tone: "empty", status: t("Pas installé"), hint: <>{about}<span className="mt-1 block font-medium text-foreground">{why(r.blocked)}</span>{["small", "memory", "disk"].includes(r.blocked.code) && <span className="mt-1 block">{need}</span>}</>, children: ["small", "memory", "disk", "name", "volume"].includes(r.blocked.code) ? undefined : hand };
  return { ...base, tone: "empty", status: t("Pas installé"), hint: <>{about}<span className="mt-1 block">{need}</span></>, action: { label: s.install, run: install, primary: true } };
}

// Sans l'accès à Docker, ou quand il y en a déjà un : les commandes, prêtes à copier.
function ByHand({ service, house, connect }: { service: Service; house: any; connect: () => void }) {
  const s = SERVICE[service];
  const { blocked, found, network } = house[service];
  const inDocker = house.inDocker;
  const code = blocked?.code;
  const container = found[0]?.name ?? `${s.repo}-${s.repo}-1`;
  const link = (
    <>
      {service === "voice" ? t("Dans Réglages → Voix, colle cette adresse, et ton jeton si tu en as mis un :") : t("Dans Apps → Den, colle cette adresse, et le jeton écrit dans le fichier .env de Den :")}
      <Copyable text={inDocker ? s.link : s.direct} label={t("Copier l’adresse")} />
      <Button size="sm" className="mt-2" onClick={connect}>{service === "voice" ? t("Ouvrir les réglages de la voix") : t("Ouvrir les Apps")}</Button>
    </>
  );
  const join = <>{t("Mets-le sur le même réseau qu’Open-Pokko :")}<Copyable text={`docker network connect --alias ${s.repo} ${network ?? "open-pokko_default"} ${container}`} label={t("Copier la commande")} /></>;
  if (code === "found") return <div className="mt-3"><Steps steps={inDocker ? [join, link] : [link]} /></div>;
  if (code === "networks")
    return (
      <div className="mt-2 text-caption text-muted-foreground">
        {t("Une seule fois, dans le dossier d’Open-Pokko sur ton serveur :")}
        <Copyable text={"git pull\ndocker compose up -d"} label={t("Copier la commande")} />
      </div>
    );
  return (
    <div className="mt-2 flex flex-col gap-1">
      {code === "docker" && inDocker && (
        <Fold title={t("Autoriser l’installation d’ici")}>
          <Steps
            steps={[
              <>{t("Dans le fichier .env d’Open-Pokko, sur ton serveur, ajoute cette ligne (ou « burrows » à celle qui existe) :")}<Copyable text="COMPOSE_PROFILES=burrows" label={t("Copier la ligne")} /></>,
              <>{t("Puis, dans le même dossier :")}<Copyable text="docker compose up -d" label={t("Copier la commande")} /></>,
              t("Recharge cette page. À savoir : qui contrôle Docker contrôle la machine. Ne le fais que si ton compte administrateur est bien protégé."),
            ]}
          />
        </Fold>
      )}
      <Fold title={t("L’installer à la main")}>
        <Steps steps={[<>{t("Sur ton serveur, avec Docker :")}<Copyable text={`git clone https://github.com/open-pokko/${s.repo}.git\ncd ${s.repo}\n${s.up}`} label={t("Copier la commande")} /></>, ...(inDocker ? [join] : []), link]} />
      </Fold>
    </div>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="cursor-pointer rounded-chip py-1 text-caption font-medium underline-offset-2 hover:underline">{title}</summary>
      <div className="pb-2 pt-3">{children}</div>
    </details>
  );
}

// ── Les terriers et les ordinateurs ──
function computerItems(computers: any[], house: any, onGo: (id: string) => void): Item[] {
  return computers.map((c): Item => {
    const base = { id: c.id, icon: c.burrow ? <Monitor size={18} /> : <Laptop size={18} />, name: c.name };
    if (c.online) return c.paused ? { ...base, tone: "off", status: t("En pause"), hint: t("Mis en pause dans Pokko Nest.") } : { ...base, tone: "on", status: t("Marche") };
    if (!c.burrow) return { ...base, tone: "off", status: t("Éteint"), hint: t("Allume-le et ouvre Pokko Nest : il se relie tout seul.") };
    // Un terrier vit sur un serveur : éteint, ce n'est pas normal.
    const made = house?.burrows[c.id];
    return { ...base, tone: "problem", status: t("Éteint"), hint: t("Rallume-le sur ton serveur :"), code: made ? `docker start ${made}` : "./burrow list", action: { label: t("Voir"), run: () => onGo("computers") } };
  });
}

// ── Les messageries ──
const PLATFORMS = { telegram: "Telegram", discord: "Discord", slack: "Slack", teams: "Teams" };
function channelItems(agents: any[], onSettings: (tab: string, agentId?: string) => void): Item[] {
  return agents.flatMap((agent) =>
    Object.entries(PLATFORMS)
      .filter(([platform]) => agent[platform])
      .map(([platform, label]): Item => {
        const { live, botName, target } = agent[platform];
        const base = { id: `${agent.id}-${platform}`, icon: <ServiceIcon service={platform} size={17} />, name: `${agent.name} · ${label}` };
        const open = () => onSettings("agents", agent.id);
        switch (live?.status) {
          case "online":
          case "ok":
            return { ...base, tone: "on", status: t("Marche"), hint: botName };
          case "connecting":
          case "reconnecting":
            return { ...base, tone: "busy", status: live.status === "connecting" ? t("Connexion…") : t("Reconnexion…"), hint: botName };
          case "waiting":
            return { ...base, tone: "problem", status: t("Attend ton premier message"), hint: t("Écris-lui un premier message dans Teams") };
          case "refused":
            return { ...base, tone: "problem", status: t("Connexion refusée"), hint: live.error ? fromServer(live.error) : undefined, action: { label: t("Réparer"), run: open } };
          default:
            // Sans connexion ouverte : le Pok est en pause, ou le canal ne sert qu'à envoyer.
            return agent.paused ? { ...base, tone: "off", status: t("En pause"), hint: t("Comme {0}.", agent.name) } : { ...base, tone: "on", status: t("Envoie seulement"), hint: target };
        }
      }),
  );
}
