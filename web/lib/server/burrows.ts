import { getSetting, setSetting } from "./db";
import { createDevice, removeComputer } from "./devices";
import { docker, dockerReady, lookup, pull, self } from "./docker";

// Open-Pokko crée lui-même un terrier (Pokko Burrow) pour un Pok, sans passer par le terminal.
// Il parle à Docker par l'intermédiaire de docker.ts. Sans lui, rien ne s'affiche.

const IMAGE = process.env.POKKO_BURROW_IMAGE || "ghcr.io/open-pokko/burrow:latest";

export const burrowsAvailable = dockerReady;

// Le réseau d'Open-Pokko, pour que le terrier le joigne par son nom de conteneur. Jamais celui de la voix ou des notes.
async function home() {
  const me = await self();
  const network = me?.networks.find((n) => n.endsWith("_default")) ?? me?.networks.find((n) => !/tailnet|_(voice|notes)$/.test(n));
  if (!network) throw new Error("Open-Pokko ne tourne pas dans Docker : crée le terrier avec le script burrow.");
  return { network, url: `http://${me!.name}:3000` };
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
  if (!(await lookup(`/images/${encodeURIComponent(IMAGE)}/json`))) await pull(IMAGE, { signal: AbortSignal.timeout(10 * 60_000) });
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
