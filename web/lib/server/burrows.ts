import { hostname } from "node:os";
import { getSetting, setSetting } from "./db";
import { createDevice, removeComputer } from "./devices";

// Open-Pokko crée lui-même un terrier (Pokko Burrow) pour un Pok, sans passer par le terminal.
// Il parle à Docker par un intermédiaire qui ne laisse passer que les conteneurs, les images et les
// volumes (service « burrows-docker » du docker-compose, profil « burrows »). Sans lui, rien ne s'affiche.

const DOCKER = process.env.POKKO_DOCKER_URL ?? "";
const IMAGE = process.env.POKKO_BURROW_IMAGE || "ghcr.io/open-pokko/burrow:latest";

async function docker(method: string, path: string, body?: unknown, timeout = 15_000) {
  const response = await fetch(`${DOCKER}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await response.text();
  if (!response.ok) throw Object.assign(new Error(`Docker : ${text.slice(0, 200) || response.status}`), { status: response.status });
  return text ? JSON.parse(text.split("\n").filter(Boolean).at(-1)) : {};
}

let known: { ok: boolean; at: number } = { ok: false, at: 0 };

// Docker est-il joignable ? Retenu 30 secondes.
export async function burrowsAvailable() {
  if (!DOCKER) return false;
  if (Date.now() - known.at < 30_000) return known.ok;
  const ok = await fetch(`${DOCKER}/_ping`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);
  known = { ok, at: Date.now() };
  return ok;
}

// Le réseau d'Open-Pokko, pour que le terrier le joigne par son nom de conteneur.
async function home() {
  const self = await docker("GET", `/containers/${hostname()}/json`);
  const networks = Object.keys(self.NetworkSettings?.Networks ?? {});
  const network = networks.find((n) => n.endsWith("_default")) ?? networks.find((n) => !/tailnet/.test(n)) ?? networks[0];
  if (!network) throw new Error("Open-Pokko ne tourne pas dans Docker : crée le terrier avec le script burrow.");
  return { network, url: `http://${String(self.Name).replace(/^\//, "")}:3000` };
}

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/^[-_.]+|-+$/g, "")
    .slice(0, 24) || "pok";

// Crée et lance le terrier, relié au compte. Renvoie l'identifiant de l'ordinateur.
export async function createBurrow(userId: number, name: string) {
  if (!(await burrowsAvailable())) throw new Error("La création de terriers n’est pas activée sur ce serveur.");
  const { network, url } = await home();
  // Image absente : on la télécharge (une seule fois, ça peut prendre une minute).
  await docker("GET", `/images/${encodeURIComponent(IMAGE)}/json`).catch(async (error) => {
    if (error.status !== 404) throw error;
    const [image, tag = "latest"] = IMAGE.split(/:(?=[^/:]+$)/);
    const pulled = await docker("POST", `/images/create?fromImage=${encodeURIComponent(image)}&tag=${encodeURIComponent(tag)}`, undefined, 10 * 60_000);
    if (pulled.error) throw new Error(`Docker : ${String(pulled.error).slice(0, 200)}`);
  });
  let base = slug(name);
  let container = `pokko-burrow-${base}`;
  for (let i = 2; await docker("GET", `/containers/${container}/json`).then(() => true, () => false); i++) container = `pokko-burrow-${base}-${i}`;
  base = container.replace("pokko-burrow-", "");
  const device = createDevice(userId, name.slice(0, 40), "burrow");
  try {
    // Les mêmes protections et étiquettes que le script burrow : « burrow list » et « burrow update » le voient.
    await docker("POST", `/containers/create?name=${container}`, {
      Image: IMAGE,
      Env: [`BURROW_URL=${url}`, `BURROW_TOKEN=${device.token}`, "BURROW_MODE=bypass", `TZ=${process.env.TZ ?? "Europe/Paris"}`],
      Labels: { "pokko.burrow": base, "pokko.mode": "bypass", "pokko.memory": "2g", "pokko.network": network, "pokko.made-by": "open-pokko" },
      HostConfig: {
        Binds: [`${container}:/home/pok`],
        NetworkMode: network,
        RestartPolicy: { Name: "unless-stopped" },
        Memory: 2 * 1024 ** 3,
        ShmSize: 1024 ** 3,
        PidsLimit: 1024,
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges"],
        ExtraHosts: ["host.docker.internal:host-gateway"],
      },
    });
    await docker("POST", `/containers/${container}/start`);
  } catch (error) {
    removeComputer(userId, device.id);
    await docker("DELETE", `/containers/${container}?force=1`).catch(() => {});
    throw error;
  }
  setSetting(`burrow_container_${device.id}`, container);
  return device.id;
}

// Un terrier créé ici disparaît avec ses fichiers quand on le retire.
export async function deleteBurrow(deviceId: string) {
  const container = getSetting(`burrow_container_${deviceId}`, null);
  if (!container || !(await burrowsAvailable())) return false;
  await docker("DELETE", `/containers/${container}?force=1`).catch(() => {});
  await docker("DELETE", `/volumes/${container}`).catch(() => {});
  setSetting(`burrow_container_${deviceId}`, null);
  return true;
}
