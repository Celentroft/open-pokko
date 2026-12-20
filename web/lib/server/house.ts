import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, statfsSync } from "node:fs";
import os from "node:os";
import { Agent, fetch as patientFetch } from "undici";
import { db, getSetting, setSetting } from "./db";
import { listComputers } from "./devices";
import { docker, dockerReady, lookup, pull, self } from "./docker";
import images from "./house-images.json" with { type: "json" };
import { addConnector, addressOf, denRows, removeConnector } from "./mcp";
import { dataDir, decrypt, encrypt } from "./secret";
import { privateFetch } from "./tailnet";
import { removeVoice, saveVoice, voiceConfig } from "./voice";

// La maison des Poks : ce qui tourne autour d'Open-Pokko, et l'installation de la voix (Chirp) et des notes (Den).
//
// Qui contrôle Docker contrôle la machine. Donc :
// - seule la route app/api/house (administrateur) et le démarrage du serveur appellent ce fichier : jamais un outil ;
// - du navigateur n'arrivent que deux mots, pris dans deux listes : quel service, quoi faire. Tout le reste est ici ;
// - deux images, à l'empreinte écrite dans house-images.json (scripts/pin-house.mjs la met à jour) ;
// - on ne touche qu'à un conteneur qui porte notre nom ET l'étiquette secrète de cette instance, par son identifiant ;
// - aucun chemin de ce fichier n'efface un volume : les notes survivent à tout.

export type Service = "voice" | "notes";
type Image = { image: string; commit: string; digest: string | null; arch: string[]; download: number; disk: number };
const IMAGES = images as Record<Service, Image>;
const DIGEST = /^sha256:[0-9a-f]{64}$/;

// À augmenter quand les réglages ci-dessous changent : la page propose alors la mise à jour.
const REVISION = 1;
const MB = 1024 ** 2;

const SERVICES = {
  voice: {
    suffix: "chirp",
    network: "_voice",
    port: 8000,
    volume: ["chirp-models", "/models"],
    // Toutes les voix et l'écoute chargées en même temps : 2 Go mesurés. Presque rien au repos.
    memory: 2560,
    cpus: 4,
    pids: 256,
    env: (token: string) => [`CHIRP_TOKEN=${token}`],
    // Chirp charge une bibliothèque depuis /tmp : il faut « exec ».
    tmpfs: { "/tmp": "rw,exec,nosuid,nodev,size=64m" },
    // Ce qu'il faut à la machine : mémoire en tout, et libre maintenant.
    total: 3000,
    free: 1500,
    by: (c: any) => /server\.py/.test(c.Command) && (/(^|[/-])chirp([:@]|$)/.test(c.Image) || c.Labels?.["com.docker.compose.service"] === "chirp"),
  },
  notes: {
    suffix: "den",
    network: "_notes",
    port: 7777,
    volume: ["den-notes", "/notes"],
    memory: 64,
    cpus: 1,
    pids: 32,
    env: (token: string) => [`DEN_TOKEN=${token}`],
    tmpfs: {},
    total: 256,
    free: 100,
    by: (c: any) => /^\/pokko-den\b/.test(c.Command),
  },
};
const ALL = Object.keys(SERVICES) as Service[];
export const isService = (name: unknown): name is Service => ALL.includes(name as Service);

// ── Ce qu'on retient ──
// `by` : qui l'a demandée. `going` : en cours, à reprendre si le serveur redémarre.
type Saved = { by?: number; token?: string; going?: boolean; tries?: number; error?: string; names?: { container: string; volume: string } };
const saved = (service: Service): Saved => getSetting(`house_${service}`, null) ?? {};
const save = (service: Service, change: Saved) => setSetting(`house_${service}`, { ...saved(service), ...change });

type Step = "queue" | "download" | "start" | "prepare" | "link";
type Job = { step: Step; percent: number | null; abort: AbortController; done: Promise<void> };
const jobs = (): Map<Service, Job> => ((globalThis as any).__pokkoHouse ??= new Map());

// L'étiquette de cette instance : un conteneur créé à la main ne peut pas la porter.
function houseId(): string {
  const known = getSetting("house_id", null);
  if (known) return known;
  const id = randomBytes(16).toString("hex");
  setSetting("house_id", id);
  return id;
}

// Une phrase écrite pour l'utilisateur. Les autres erreurs passent par plain().
class Told extends Error {}

// ── Regarder Docker ──
const namesOf = (me: { name: string } | null, service: Service) => {
  const base = me?.name ?? "pokko";
  return { container: `${base}-${SERVICES[service].suffix}`, volume: `${base}-${SERVICES[service].volume[0]}` };
};
// Les noms du nôtre : ceux que donne Docker, sinon ceux retenus à l'installation (Docker injoignable un moment).
const ourNames = (seen: Survey | null, service: Service) => (seen?.me ? namesOf(seen.me, service) : (saved(service).names ?? namesOf(null, service)));
const version = (service: Service) => `${IMAGES[service].digest}#${REVISION}`;
const ours = (labels: any, service: Service) => labels?.["pokko.house"] === service && labels?.["pokko.house-id"] === houseId();

type Survey = { me: { name: string; networks: string[] } | null; all: any[] };
async function look(): Promise<Survey | null> {
  if (!(await dockerReady())) return null;
  const [me, all] = await Promise.all([self(), docker("GET", "/containers/json?all=1")]);
  return { me, all };
}
const named = (seen: Survey, service: Service) => seen.all.find((c) => c.Names.includes(`/${namesOf(seen.me, service).container}`));
const mine = (seen: Survey, service: Service) => {
  const found = named(seen, service);
  return found && ours(found.Labels, service) ? found : null;
};
// Installés à la main, d'une façon ou d'une autre. Ceux d'une autre instance d'Open-Pokko ne comptent pas.
const handmade = (seen: Survey, service: Service) =>
  seen.all.filter((c) => !c.Labels?.["pokko.house"] && SERVICES[service].by(c)).map((c) => ({ name: String(c.Names[0]).replace(/^\//, ""), running: c.State === "running" }));

// ── Le branchement : l'adresse dont se servent les Poks ──
type Link = { url: string; headers: Record<string, string>; owner?: number; id?: string };
const address = (container: string, service: Service) => machine.address(container, SERVICES[service].port);
function links(service: Service): Link[] {
  if (service === "notes") return denRows().map((row) => ({ ...addressOf(row), owner: row.user_id, id: row.id }));
  const voice = voiceConfig();
  return voice ? [{ url: voice.url, headers: voice.token ? { Authorization: `Bearer ${voice.token}` } : {} }] : [];
}
const isOurs = (link: Link, container: string, service: Service) => link.url.startsWith(`${address(container, service)}/`);

// Qui répond se revérifie toutes les 10 secondes au plus, une seule fois pour toutes les pages ouvertes : chercher
// le nom d'un conteneur arrêté prend des secondes, et ces recherches font attendre tout le reste. Oublié à chaque action.
const asked = new Map<string, { at: number; answer: Promise<any> }>();
function recently<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const known = asked.get(key);
  if (known && Date.now() - known.at < 10_000) return known.answer;
  const answer = ask();
  asked.set(key, { at: Date.now(), answer });
  return answer;
}

// Le service répond-il vraiment, avec ce jeton ?
const answers = (service: Service, link: Link) => recently(`${service} ${link.url} ${JSON.stringify(link.headers)}`, () => ask(service, link));
async function ask(service: Service, link: Link): Promise<"ok" | "refused" | "silent"> {
  const ask =
    service === "voice"
      ? privateFetch(`${link.url}/voices`, { headers: link.headers, signal: AbortSignal.timeout(4000) })
      : privateFetch(link.url, { method: "POST", headers: { ...link.headers, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }), signal: AbortSignal.timeout(4000) });
  const status = await ask.then(async (r) => (await r.body?.cancel(), r.status), () => 0);
  // Un autre serveur de voix peut ne pas avoir de liste (404) : il répond quand même.
  return status === 401 || status === 403 ? "refused" : status && status < 500 ? "ok" : "silent";
}

// ── Peut-on installer ? ──
const free = () => {
  try {
    return Number(/MemAvailable:\s+(\d+)/.exec(readFileSync("/proc/meminfo", "utf8"))![1]) / 1024;
  } catch {
    return os.freemem() / MB;
  }
};
const disk = () => {
  const { bavail, bsize } = statfsSync(dataDir());
  return (bavail * bsize) / 1e6;
};
// Ce qui dépend de la machine. Les tests le remplacent.
export const machine = { arch: () => process.arch as string, total: () => os.totalmem() / MB, free, disk, address: (container: string, port: number) => `http://${container}:${port}` };

type Blocked = { code: "docker" | "outside" | "networks" | "linked" | "found" | "unpublished" | "arch" | "name" | "volume" | "small" | "memory" | "disk"; text: string; have?: number; need?: number } | null;
// Ce qui empêche d'installer, dans l'ordre où il faut le régler. null : tout va bien. `have`, `need` : en Mo.
async function blocked(service: Service, seen: Survey | null, userId: number): Promise<Blocked> {
  const { image, digest, arch, disk: needed } = IMAGES[service];
  const { total, free: wanted, network } = SERVICES[service];
  if (!seen) return { code: "docker", text: "Open-Pokko n’a pas le droit d’installer lui-même sur ce serveur." };
  if (!seen.me) return { code: "outside", text: "Open-Pokko ne tourne pas dans ce Docker : il ne peut rien installer à côté de lui." };
  const { container, volume } = namesOf(seen.me, service);
  if (links(service).some((link) => !isOurs(link, container, service) && (link.owner ?? userId) === userId)) return { code: "linked", text: "Tu en as déjà branché un toi-même." };
  const there = named(seen, service);
  // Le nôtre est déjà là : un autre à côté n'empêche pas de le mettre à jour.
  const [hand] = there && ours(there.Labels, service) ? [] : handmade(seen, service);
  if (hand) return { code: "found", text: `Tu en as déjà un, installé à la main : « ${hand.name} ». Open-Pokko n’y touche pas.` };
  if (!digest || !DIGEST.test(digest)) return { code: "unpublished", text: "L’image officielle n’est pas encore publiée : l’installation en un clic arrive." };
  if (!arch.includes(machine.arch())) return { code: "arch", text: "L’image officielle n’existe que pour les processeurs x86-64, et cette machine n’en a pas un." };
  if (!seen.me.networks.some((n) => n.endsWith(network))) return { code: "networks", text: "Il manque un réseau à part, que les versions récentes créent au démarrage." };
  if (there && !ours(there.Labels, service)) return { code: "name", text: `Un conteneur « ${container} » existe déjà et ne vient pas d’ici. Open-Pokko n’y touche pas : renomme-le toi-même, puis reviens.` };
  const kept = await lookup(`/volumes/${encodeURIComponent(volume)}`);
  if (kept && !ours(kept.Labels, service)) return { code: "volume", text: `Un volume « ${volume} » existe déjà et ne vient pas d’ici. Open-Pokko n’y touche pas : range son contenu ailleurs et retire-le toi-même, puis reviens.` };
  // Déjà là : une mise à jour ou une reprise n'a presque plus besoin de rien.
  if (there) return null;
  if (machine.total() < total) return { code: "small", text: "Cette machine n’a pas assez de mémoire.", have: machine.total(), need: total };
  if (machine.free() < wanted) return { code: "memory", text: "Il ne reste pas assez de mémoire libre. Ferme autre chose, puis réessaie.", have: machine.free(), need: wanted };
  const got = await lookup(`/images/${image}@${digest}/json`);
  const room = (got ? needed - got.Size / 1e6 : needed) + 500;
  if (machine.disk() < room) return { code: "disk", text: "Il ne reste pas assez de place sur le disque.", have: machine.disk(), need: room };
  return null;
}

// ── Installer ──
// Tout ce que le conteneur a le droit de faire, écrit ici et nulle part ailleurs.
function recipe(service: Service, me: { name: string; networks: string[] }, token: string) {
  const { network, port, volume, memory, cpus, pids, env, tmpfs } = SERVICES[service];
  const { image, digest } = IMAGES[service];
  const labels = { "pokko.house": service, "pokko.house-id": houseId(), "pokko.made-by": "open-pokko" };
  return {
    Image: `${image}@${digest}`,
    User: "1000:1000",
    Env: env(token),
    Labels: { ...labels, "pokko.house-version": version(service) },
    ExposedPorts: { [`${port}/tcp`]: {} },
    HostConfig: {
      Mounts: [{ Type: "volume", Source: namesOf(me, service).volume, Target: volume[1], VolumeOptions: { Labels: labels } }],
      NetworkMode: me.networks.find((n) => n.endsWith(network)),
      PortBindings: {},
      PublishAllPorts: false,
      Privileged: false,
      ReadonlyRootfs: true,
      Tmpfs: tmpfs,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges"],
      Memory: memory * MB,
      MemorySwap: memory * MB,
      NanoCpus: Math.min(cpus, os.availableParallelism()) * 1e9,
      PidsLimit: pids,
      Init: true,
      LogConfig: { Type: "json-file", Config: { "max-size": "5m", "max-file": "2" } },
      RestartPolicy: { Name: "unless-stopped" },
    },
  };
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => (clearTimeout(timer), reject(signal.reason));
    const timer = setTimeout(() => (signal.removeEventListener("abort", stop), resolve()), ms);
    signal.aborted ? stop() : signal.addEventListener("abort", stop, { once: true });
  });

// Chirp va chercher ses voix et son oreille à la première phrase (750 Mo). On la dit maintenant : après, tout marche tout de suite.
async function rehearse(url: string, token: string, signal: AbortSignal) {
  const dispatcher = new Agent({ headersTimeout: 0, bodyTimeout: 0 });
  const say = async (path: string, init: any) => {
    const response = await patientFetch(`${url}/v1/audio/${path}`, { method: "POST", dispatcher, signal, ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } }).catch((error) => {
      if (signal.aborted) throw error;
      throw new Told("La voix tourne, mais elle s’est coupée pendant sa préparation. Réessaie.");
    });
    if (!response.ok) throw new Told("La voix tourne, mais n’a pas pu télécharger ce qu’il lui faut. Vérifie la connexion Internet de ton serveur, puis réessaie.");
    return response;
  };
  try {
    const sound = await (await say("speech", { headers: { "content-type": "application/json" }, body: JSON.stringify({ input: "Bonjour, je suis ta nouvelle voix." }) })).arrayBuffer();
    // Les deux oreilles : la fine pour ce qu'on dicte, la rapide pour le mot de réveil.
    for (const quick of ["", "1"]) {
      const boundary = randomBytes(12).toString("hex");
      const field = (head: string) => `--${boundary}\r\nContent-Disposition: form-data; ${head}\r\n\r\n`;
      const body = Buffer.concat([Buffer.from(`${quick ? `${field('name="quick"')}1\r\n` : ""}${field('name="file"; filename="essai.wav"')}`), Buffer.from(sound), Buffer.from(`\r\n--${boundary}--\r\n`)]);
      await (await say("transcriptions", { headers: { "content-type": `multipart/form-data; boundary=${boundary}` }, body })).text();
    }
  } finally {
    void dispatcher.destroy().catch(() => {});
  }
}

async function install(service: Service, job: Job) {
  const signal = job.abort.signal;
  const { by } = saved(service);
  // Entre-temps, celui qui l'a demandée peut ne plus être administrateur.
  if ((db().prepare("SELECT role FROM users WHERE id = ?").get(by ?? 0) as any)?.role !== "admin") throw new Told("La personne qui a lancé l’installation n’est plus administratrice.");
  const seen = await look();
  const no = await blocked(service, seen, by!);
  if (no) throw new Told(no.text);
  const me = seen!.me!;
  const { container } = namesOf(me, service);
  const { image, digest, download } = IMAGES[service];
  const reference = `${image}@${digest}`;
  signal.throwIfAborted();

  job.step = "download";
  if (!(await lookup(`/images/${reference}/json`))) {
    job.percent = 0;
    await pull(reference, { signal: AbortSignal.any([signal, AbortSignal.timeout(90 * 60_000)]), progress: (got, announced) => (job.percent = got >= announced ? null : Math.max(job.percent ?? 0, Math.min(99, Math.floor((got / announced) * 100)))) });
  }
  job.percent = null;
  signal.throwIfAborted();

  job.step = "start";
  // Gardé avant de créer : après une coupure, le même jeton resservira.
  const before = saved(service);
  const token = before.token ? decrypt(before.token) : randomBytes(32).toString("hex");
  if (!before.token) save(service, { token: encrypt(token) });
  save(service, { names: namesOf(me, service) });
  const old = mine((await look()) ?? seen!, service);
  let id = old?.Id;
  let running = old?.State === "running";
  if (old && old.Labels["pokko.house-version"] !== version(service)) {
    await docker("DELETE", `/containers/${id}?force=1`, undefined, 30_000);
    id = undefined;
  }
  if (!id) {
    id = (await docker("POST", `/containers/create?name=${encodeURIComponent(container)}`, recipe(service, me, token), 60_000)).Id;
    running = false;
  }
  signal.throwIfAborted();
  if (!running) await docker("POST", `/containers/${id}/start`, undefined, 60_000);
  const url = address(container, service);
  for (const limit = Date.now() + 60_000; !(await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)); await pause(400, signal)) {
    if (Date.now() > limit) throw new Told("Il est installé, mais ne répond pas. Réessaie dans un instant.");
  }

  if (service === "voice") {
    job.step = "prepare";
    await rehearse(url, token, AbortSignal.any([signal, AbortSignal.timeout(90 * 60_000)]));
  }

  job.step = "link";
  signal.throwIfAborted();
  if (service === "voice") await saveVoice({ url: `${url}/v1`, token });
  else if (!links("notes").some((link) => isOurs(link, container, "notes"))) await addConnector(by!, { catalog: "den", values: { address: url, token } });
}

// Ce que l'utilisateur lit quand ça casse. Jamais un secret, jamais la réponse brute d'un registre.
export function plain(service: Service, error: any): string {
  if (error instanceof Told) return error.message;
  const text = String(error?.message ?? error);
  if (/no space left/i.test(text)) return "Il n’y a plus de place sur le disque.";
  if (/unauthorized|denied|manifest unknown|not found/i.test(text)) return "L’image officielle n’est pas disponible en ce moment. Réessaie plus tard.";
  if (/timeout|timed out|no such host|connection|dial tcp|\bEOF\b|network|reset|fetch failed|terminated|tls|TimeoutError/i.test(`${error?.name} ${text}`)) return "Le téléchargement a été coupé. Vérifie la connexion Internet de ton serveur, puis réessaie : ce qui est déjà arrivé est gardé.";
  const token = saved(service).token;
  console.error("[maison]", token ? text.replaceAll(decrypt(token), "•••") : text);
  return "Docker a refusé l’installation. Le détail est dans le journal du serveur.";
}

function launch(service: Service) {
  if (jobs().has(service)) return;
  asked.clear();
  const others = [...jobs().values()].map((j) => j.done);
  const job: Job = { step: others.length ? "queue" : "download", percent: null, abort: new AbortController(), done: Promise.resolve() };
  jobs().set(service, job);
  const stopped = new Promise<void>((resolve) => job.abort.signal.addEventListener("abort", () => resolve(), { once: true }));
  // Une seule à la fois : la machine et la connexion ne sont pas extensibles.
  job.done = Promise.race([Promise.all(others), stopped])
    .then(() => (job.abort.signal.throwIfAborted(), install(service, job)))
    .then(
      () => save(service, { going: false, error: undefined, tries: 0 }),
      (error) => {
        // Arrêté exprès : annulé (déjà noté), ou serveur qui s'éteint (à reprendre).
        if (!job.abort.signal.aborted) save(service, { going: false, error: plain(service, error) });
      },
    )
    .finally(() => (jobs().delete(service), asked.clear()));
}

// ── Les quatre choses qu'un administrateur peut demander ──
async function act(service: Service, what: "restart" | "stop") {
  asked.clear();
  if (jobs().has(service)) throw new Error("Une installation est en cours : attends qu’elle se termine.");
  const seen = await look();
  const found = seen && mine(seen, service);
  if (!found) throw new Error("Ce conteneur n’a pas été installé d’ici : Open-Pokko n’y touche pas.");
  // Déjà arrêté : Docker répond 304, rien à faire.
  if (what === "stop" && found.State !== "running") return;
  await docker("POST", `/containers/${found.Id}/${what}?t=5`, undefined, 60_000);
}

export const ACTIONS = {
  async install(service: Service, userId: number) {
    if (jobs().has(service)) return;
    const no = await blocked(service, await look(), userId);
    if (no) throw new Error(no.text);
    save(service, { by: userId, going: true, error: undefined, tries: 0 });
    launch(service);
  },
  restart: (service: Service) => act(service, "restart"),
  stop: (service: Service) => act(service, "stop"),
  // Retire le conteneur et le branchement. Le volume (les notes, les voix téléchargées) reste.
  async remove(service: Service) {
    asked.clear();
    const job = jobs().get(service);
    save(service, { going: false, error: undefined });
    job?.abort.abort();
    await job?.done;
    const seen = await look();
    if (!seen) throw new Error("Docker ne répond pas : rien n’a été retiré.");
    const found = mine(seen, service);
    if (found) await docker("DELETE", `/containers/${found.Id}?force=1`, undefined, 60_000);
    const { container } = ourNames(seen, service);
    for (const link of links(service).filter((l) => isOurs(l, container, service))) {
      if (service === "voice") removeVoice();
      else await removeConnector(link.owner!, link.id!);
    }
    setSetting(`house_${service}`, null);
  },
};

// Au démarrage du serveur : ce qui était en cours reprend. Pas sans fin, si c'est l'installation qui le fait tomber.
export function resumeHouse() {
  for (const service of ALL) {
    const { going, tries = 0 } = saved(service);
    if (!going || jobs().has(service)) continue;
    if (tries >= 4) save(service, { going: false, error: "L’installation s’est arrêtée plusieurs fois de suite. Réessaie quand tu veux." });
    else {
      save(service, { tries: tries + 1 });
      launch(service);
    }
  }
}
export function pauseHouse() {
  for (const job of jobs().values()) job.abort.abort();
}

// ── Ce que montre la page ──
async function room(service: Service, seen: Survey | null, userId: number) {
  const { container, volume } = ourNames(seen, service);
  const found = seen && mine(seen, service);
  const job = jobs().get(service);
  const all = links(service);
  const own = all.find((link) => isOurs(link, container, service));
  // Les notes sont branchées compte par compte : le sien d'abord.
  const other = all.find((link) => !isOurs(link, container, service) && (link.owner ?? userId) === userId);
  const link = own ?? other;
  // Un conteneur arrêté ne répondra pas, et chercher son nom prend des secondes : on ne lui demande rien.
  const asleep = !!own && !!found && found.State !== "running";
  const [answer, no, kept] = await Promise.all([link && !job && !asleep ? answers(service, link) : null, job ? null : blocked(service, seen, userId), seen && !found ? lookup(`/volumes/${encodeURIComponent(volume)}`) : null]);
  const { error, going } = saved(service);
  const owner: any = own?.owner && own.owner !== userId ? db().prepare("SELECT name FROM users WHERE id = ?").get(own.owner) : null;
  return {
    job: job ? { step: job.step, percent: job.percent } : going ? { step: "queue", percent: null } : null,
    error: error ?? null,
    installed: !!found,
    running: found?.State === "running",
    restarting: found?.State === "restarting",
    update: !!found && !!IMAGES[service].digest && found.Labels["pokko.house-version"] !== version(service),
    // D'où vient le branchement : d'ici, ou de l'utilisateur.
    link: own ? "ours" : other ? "yours" : null,
    at: other ? new URL(other.url).host : null,
    answer,
    owner: owner?.name ?? null,
    found: seen ? handmade(seen, service) : [],
    blocked: no,
    kept: !!kept && ours(kept.Labels, service),
    container,
    volume,
    network: seen?.me?.networks.find((n) => n.endsWith(SERVICES[service].network)) ?? null,
    needs: { download: IMAGES[service].download, disk: IMAGES[service].disk, memory: SERVICES[service].memory },
  };
}

export async function houseState(userId: number) {
  const seen = await look().catch(() => null);
  const search = process.env.POKKO_SEARXNG_URL?.replace(/\/+$/, "");
  const [voice, notes, found] = await Promise.all([
    room("voice", seen, userId),
    room("notes", seen, userId),
    search ? recently("search", () => fetch(`${search}/healthz`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false)) : null,
  ]);
  return {
    docker: !!seen,
    inDocker: !!seen?.me || existsSync("/.dockerenv"),
    voice,
    notes,
    search: found,
    // Les terriers créés d'ici : leur conteneur, pour dire comment rallumer celui qui est éteint.
    burrows: Object.fromEntries(listComputers(userId).filter((c) => c.made).map((c) => [c.id, getSetting(`burrow_container_${c.id}`, null)])),
  };
}
