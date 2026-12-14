import { createHash } from "node:crypto";
import ssh2, { type Client as SshClient } from "ssh2";
import { getSetting, setSetting } from "./db";
import { decrypt, encrypt } from "./secret";
import { dial } from "./tailnet";

// Les serveurs de l'utilisateur, par SSH. Open-Pokko a sa propre clé : aucun mot de passe n'est gardé.
// Sur une machine qui a « Tailscale SSH », il n'y a même pas de clé : Tailscale sait déjà qui se connecte.

export type Host = { name: string; host: string; port: number; user: string; fingerprint: string; os?: { id: string; label: string } };

const MAX_OUTPUT = 12_000;
const READY_MS = 20_000;
const CHECK_MS = 5 * 60_000; // le temps de confirmer dans Tailscale

export class KeyNeeded extends Error {}

// ssh2 fabrique parfois (1 fois sur 256) une clé qu'il ne sait pas relire.
export const validKey = (key: string) => !(ssh2.utils.parseKey(key) instanceof Error);

// La clé d'Open-Pokko, créée la première fois, ou refaite si elle est illisible.
export function sshKey(userId: number): { private: string; public: string } {
  const name = `ssh-key-${userId}`;
  const saved = getSetting(name, null);
  const known = saved && { private: decrypt(saved.private), public: saved.public };
  if (known && validKey(known.private)) return known;
  let pair;
  do pair = ssh2.utils.generateKeyPairSync("ed25519", { comment: "pokko" });
  while (!validKey(pair.private));
  setSetting(name, { private: encrypt(pair.private), public: pair.public });
  return pair;
}

const quote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;
// Ajoute notre clé à celles acceptées par le serveur, sans la mettre deux fois.
export const authorizeCommand = (publicKey: string) =>
  `mkdir -p ~/.ssh && chmod 700 ~/.ssh && touch ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && (grep -qF ${quote(publicKey)} ~/.ssh/authorized_keys || echo ${quote(publicKey)} >> ~/.ssh/authorized_keys)`;

// La même, à coller dans un terminal : le compte ouvert n'est pas forcément celui qu'Open-Pokko utilisera.
export const pasteCommand = (publicKey: string, user: string) =>
  `sh -c ${quote(`add=${quote(authorizeCommand(publicKey))}; if [ "$(id -un)" = ${quote(user)} ]; then sh -c "$add"; else sudo -H -u ${quote(user)} sh -c "$add"; fi && echo "OK : clé ajoutée pour ${user}"`)}`;

// Pourquoi le serveur n'a pas voulu de nous, et quoi faire.
function refusal(host: Host, password?: string) {
  if (!password) return `${host.name} ne connaît pas encore la clé d’Open-Pokko pour « ${host.user} ».`;
  if (host.user === "root") return "Mot de passe refusé. La plupart des serveurs (Ubuntu, Debian…) n’acceptent jamais de mot de passe pour « root » : mets ton utilisateur habituel, ou colle la commande.";
  return "Mot de passe refusé : vérifie l’utilisateur et le mot de passe.";
}

export function readHost(input: any): Host {
  const address = String(input?.host ?? "").trim().replace(/^ssh:\/\//, "");
  const typed = address.match(/^(?:([^@\s]+)@)?(\[[0-9a-f:]+\]|[^\s@/:]+|[0-9a-f:]+:[0-9a-f:]+)(?::(\d+))?$/i);
  if (!typed) throw new Error("Adresse du serveur invalide (ex. 100.64.0.1 ou mon-serveur).");
  const host = typed[2].replace(/^\[|\]$/g, "");
  const user = String(input.user || typed[1] || "").trim();
  if (!user) throw new Error("Il manque l’utilisateur : celui avec lequel tu te connectes au serveur.");
  if (!/^[a-zA-Z0-9_][\w.@-]{0,63}$/.test(user)) throw new Error("Nom d’utilisateur invalide.");
  const port = Number(input.port || typed[3] || 22);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Port invalide.");
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40) || host;
  return { name, host, port, user, fingerprint: "" };
}

// Ouvre une session. `password` ne sert qu'à poser notre clé, la première fois.
async function open(userId: number, host: Host, password?: string): Promise<{ client: SshClient; fingerprint: string }> {
  const sock = await dial(host.host, host.port);
  const key = sshKey(userId);
  return new Promise((resolve, reject) => {
    const client = new ssh2.Client();
    let fingerprint = "";
    let changed = false;
    const giveUp = (error: Error) => {
      clearTimeout(timer);
      reject(error);
      client.end();
      sock.destroy();
    };
    let timer = setTimeout(() => giveUp(new Error(`${host.name} ne répond pas en SSH.`)), READY_MS);
    client
      .on("ready", () => {
        clearTimeout(timer);
        resolve({ client, fingerprint });
      })
      // Tailscale demande parfois de confirmer dans le navigateur. On rend l'adresse tout de suite,
      // et on garde la session ouverte : une fois confirmé, la prochaine passera directement.
      .on("banner", (message) => {
        const url = message.match(/https:\/\/login\.tailscale\.com\/\S+/)?.[0];
        if (!url) return;
        clearTimeout(timer);
        timer = setTimeout(() => giveUp(new Error("délai")), CHECK_MS);
        client.once("ready", () => client.end());
        reject(new Error(`Tailscale veut vérifier que c’est bien toi. Ouvre ${url} puis réessaie.`));
      })
      .on("error", (error: any) => {
        if (changed) return giveUp(new Error(`La clé d’identité de ${host.name} a changé. Par sécurité, on ne s’y connecte plus. Si c’est normal (serveur réinstallé), retire-le et ajoute-le à nouveau.`));
        if (error.level === "client-authentication") return giveUp(new KeyNeeded(refusal(host, password)));
        giveUp(new Error(`${host.name} : ${String(error.message).slice(0, 200)}`));
      })
      .on("keyboard-interactive", (_name, _text, _lang, prompts, finish) => finish(prompts.map(() => password ?? "")))
      .connect({
        sock: sock as any,
        username: host.user,
        privateKey: key.private,
        password,
        authHandler: ["none", "publickey", ...(password ? ["password", "keyboard-interactive"] : [])] as any,
        hostVerifier: (hostKey: Buffer) => {
          fingerprint = `SHA256:${createHash("sha256").update(hostKey).digest("base64").replace(/=+$/, "")}`;
          changed = !!host.fingerprint && host.fingerprint !== fingerprint;
          return !changed;
        },
        readyTimeout: CHECK_MS,
        keepaliveInterval: 15_000,
      });
  });
}

function exec(client: SshClient, command: string, seconds: number): Promise<{ code: number | null; text: string }> {
  return new Promise((resolve, reject) => {
    // « sh » à la main : le terminal de l'utilisateur est peut-être fish.
    client.exec(`sh -c ${quote(command)}`, (error, stream) => {
      if (error) return reject(error);
      let text = "";
      let cut = false;
      const keep = (chunk: Buffer) => {
        text += chunk.toString("utf8");
        // On garde la fin : c'est là que se trouvent les erreurs.
        if (text.length > MAX_OUTPUT * 2) {
          text = text.slice(-MAX_OUTPUT);
          cut = true;
        }
      };
      const timer = setTimeout(() => {
        stream.signal("KILL");
        stream.close();
        resolve({ code: null, text: `${text.slice(-MAX_OUTPUT)}\n(arrêtée : plus de ${seconds} s)` });
      }, seconds * 1000);
      stream.on("data", keep);
      stream.stderr.on("data", keep);
      stream.on("close", (code: number | null) => {
        clearTimeout(timer);
        resolve({ code: code ?? null, text: `${cut || text.length > MAX_OUTPUT ? "(début coupé)\n" : ""}${text.slice(-MAX_OUTPUT)}`.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").trim() });
      });
      stream.end();
    });
  });
}

// Le système, pour son logo. Proxmox se dit « Debian » : on le reconnaît à son dossier.
const OS = '. /etc/os-release 2>/dev/null; if [ -d /etc/pve ]; then ID=proxmox; PRETTY_NAME="Proxmox VE"; fi; case "$(uname -s)" in Darwin) ID=macos; PRETTY_NAME="macOS $(sw_vers -productVersion)";; esac; echo "${ID:-linux}|$PRETTY_NAME"';

export function readOs(text: string): Host["os"] {
  const [, id = "", label = ""] = text.trim().match(/^([a-z0-9._-]{1,40})\|([^\n]*)$/) ?? [];
  return { id, label: label.trim().slice(0, 60) };
}

// Vérifie qu'on peut entrer, et renvoie l'identité du serveur, à retenir.
export async function checkHost(userId: number, host: Host, password?: string): Promise<Host> {
  const { client, fingerprint } = await open(userId, host, password);
  let os: Host["os"];
  try {
    if (!password) os = readOs(await exec(client, OS, 10).then((r) => r.text, () => ""));
    else {
      const done = await exec(client, authorizeCommand(sshKey(userId).public), 15);
      if (done.code !== 0) throw new Error(`Connecté, mais impossible d’ajouter la clé : ${done.text.slice(0, 200)}`);
    }
  } finally {
    client.end();
  }
  const known = { ...host, fingerprint, os };
  // Après le mot de passe, on s'assure que la clé suffit.
  return password ? checkHost(userId, known) : known;
}

// Dépose des fichiers dans un dossier du serveur, lisibles par son seul utilisateur.
// Parmi ceux qui ressemblent à `pattern`, ne garde que les `keep` derniers (leur nom contient la date). `drop` : ceux à effacer.
export async function sendFiles(userId: number, host: Host, folder: string, files: { from: string; name: string }[], { pattern, keep, drop }: { pattern: RegExp; keep: number; drop: string[] }) {
  const { client } = await open(userId, host);
  const timer = setTimeout(() => client.destroy(), 10 * 60_000);
  try {
    const made = await exec(client, `umask 077 && mkdir -p ${quote(folder)} && chmod 700 ${quote(folder)}`, 15);
    if (made.code !== 0) throw new Error(`Impossible de créer le dossier sur ${host.name} : ${made.text.slice(0, 200)}`);
    const sftp = await new Promise<any>((resolve, reject) => client.sftp((error, s) => (error ? reject(new Error(`${host.name} n’accepte pas l’envoi de fichiers (SFTP).`)) : resolve(s))));
    for (const { from, name } of files) {
      const target = `${folder}/${name}`;
      await new Promise<void>((resolve, reject) => {
        // Connexion coupée en route : sans ça, l'envoi resterait en attente pour toujours.
        client.once("close", () => reject(new Error(`${host.name} a coupé pendant l’envoi.`)));
        sftp.fastPut(from, `${target}.tmp`, { mode: 0o600 }, (error) => (error ? reject(new Error(`Envoi vers ${host.name} impossible : ${error.message}`)) : resolve()));
      });
      // La copie précédente n'est remplacée qu'une fois la nouvelle arrivée en entier.
      const moved = await exec(client, `mv -f ${quote(`${target}.tmp`)} ${quote(target)}`, 15);
      if (moved.code !== 0) throw new Error(`Envoi vers ${host.name} impossible : ${moved.text.slice(0, 200)}`);
    }
    const names: string[] = await new Promise((resolve, reject) => sftp.readdir(folder, (error, list) => (error ? reject(error) : resolve(list.map((f) => f.filename)))));
    const extra = [...names.filter((n) => pattern.test(n)).sort().reverse().slice(keep), ...drop.filter((n) => names.includes(n))];
    for (const old of extra) await new Promise<void>((resolve) => sftp.unlink(`${folder}/${old}`, () => resolve()));
  } finally {
    clearTimeout(timer);
    client.end();
  }
}

const STATUS = [
  'echo "## Système"; (. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME"); uname -srm; uptime',
  'echo "## Mémoire"; free -h 2>/dev/null || vm_stat 2>/dev/null',
  'echo "## Disques"; df -h -x tmpfs -x devtmpfs -x overlay -x squashfs -x efivarfs 2>/dev/null || df -h',
  'echo "## Les plus gourmands"; ps -eo pcpu,pmem,comm --sort=-pcpu 2>/dev/null | head -6',
  'if command -v systemctl >/dev/null; then echo "## Services en échec"; systemctl --failed --no-legend --plain | head -20; fi',
  "if command -v docker >/dev/null; then echo \"## Conteneurs\"; docker ps -a --format '{{.Names}} | {{.Status}} | {{.Image}}' 2>&1 | head -60; fi",
].join("; ");

const server = { type: "string", description: "Nom du serveur" };
const TOOLS = [
  {
    name: "server_status",
    title: "État du serveur",
    description: "L'état d'un serveur de l'utilisateur : système, charge, mémoire, disques, services en échec, conteneurs Docker. À utiliser en premier quand on parle d'un serveur.",
    schema: { properties: { server }, required: ["server"] },
    readOnly: true,
    command: () => STATUS,
  },
  {
    name: "server_logs",
    title: "Lire les journaux",
    description: "Les dernières lignes du journal d'un service (systemd) ou d'un conteneur Docker.",
    schema: {
      properties: { server, kind: { type: "string", enum: ["service", "container"] }, name: { type: "string", description: "Nom du service ou du conteneur, ex. nginx" }, lines: { type: "integer", minimum: 1, maximum: 300, description: "100 par défaut" } },
      required: ["server", "kind", "name"],
    },
    readOnly: true,
    command: (a: any) => {
      // Cet outil s'utilise sans demander : seul un nom, jamais un bout de commande.
      if (!/^[A-Za-z0-9][\w.@:-]{0,100}$/.test(String(a.name ?? ""))) throw new Error("Nom de service ou de conteneur invalide.");
      const lines = Math.min(300, Math.max(1, Math.round(Number(a.lines) || 100)));
      return a.kind === "container" ? `docker logs --tail ${lines} ${a.name} 2>&1` : `journalctl -u ${a.name} -n ${lines} --no-pager -o short-iso 2>&1`;
    },
  },
  {
    name: "server_run",
    title: "Lancer une commande",
    description:
      "Lance une commande sur un serveur de l'utilisateur (redémarrer un service, mettre à jour, lire un fichier…) et renvoie ce qu'elle affiche. Une seule commande à la fois, sans question interactive (ajoute -y), jamais destructrice sans l'avoir expliqué avant. Dis ce que tu vas faire et pourquoi.",
    schema: { properties: { server, command: { type: "string", description: "Commande shell" }, seconds: { type: "integer", minimum: 5, maximum: 600, description: "Durée maximale, 60 par défaut" } }, required: ["server", "command"] },
    readOnly: false,
    command: (a: any) => {
      const command = String(a.command ?? "").trim();
      if (!command || command.length > 4000) throw new Error("Il manque la commande à lancer.");
      return command;
    },
  },
];

// Les outils, avec les noms des serveurs : le modèle ne peut pas se tromper.
export const serverTools = (hosts: Host[]) =>
  TOOLS.map(({ command, schema, ...t }) => ({
    ...t,
    schema: { type: "object", ...schema, properties: { ...schema.properties, server: { ...server, enum: hosts.map((h) => h.name) } }, additionalProperties: false },
  }));

export async function callServer(userId: number, config: { hosts: Host[] }, name: string, args: any) {
  const tool = TOOLS.find((t) => t.name === name);
  const host = config.hosts.find((h) => h.name.toLowerCase() === String(args?.server ?? "").trim().toLowerCase()) ?? (config.hosts.length === 1 && !args?.server ? config.hosts[0] : null);
  if (!tool) throw new Error("Outil inconnu.");
  if (!host) throw new Error(`Serveur inconnu. Les serveurs branchés : ${config.hosts.map((h) => h.name).join(", ")}.`);
  const command = tool.command(args);
  const { client } = await open(userId, host);
  try {
    const { code, text } = await exec(client, command, name === "server_run" ? Math.min(600, Math.max(5, Number(args.seconds) || 60)) : 30);
    return `${code ? `(code de sortie ${code})\n` : ""}${text || "(rien affiché)"}`;
  } finally {
    client.end();
  }
}
