import { hostname } from "node:os";

// Docker, vu par Open-Pokko : un intermédiaire qui ne laisse passer que les conteneurs, les images et les
// volumes (service « burrows-docker » du docker-compose, profil « burrows »). S'en servent : les terriers
// (burrows.ts), la voix et les notes (house.ts). Rien de ce que tape un utilisateur ou un Pok n'arrive ici.

const address = () => process.env.POKKO_DOCKER_URL ?? "";

async function send(method: string, path: string, body: unknown, signal: AbortSignal) {
  const response = await fetch(`${address()}${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, signal });
  if (!response.ok) throw Object.assign(new Error(`Docker : ${(await response.text()).slice(0, 200) || response.status}`), { status: response.status });
  return response;
}

export async function docker(method: string, path: string, body?: unknown, timeout = 15_000) {
  const text = await (await send(method, path, body, AbortSignal.timeout(timeout))).text();
  return text ? JSON.parse(text) : {};
}

// Comme docker(), mais « pas trouvé » n'est pas une erreur.
export const lookup = (path: string) =>
  docker("GET", path).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });

let known: { ok: boolean; at: number; address: string } = { ok: false, at: 0, address: "" };

// Docker est-il joignable ? Retenu 30 secondes.
export async function dockerReady() {
  if (!address()) return false;
  // Un « non » se revérifie vite : une machine occupée peut manquer une réponse.
  if (known.address === address() && Date.now() - known.at < (known.ok ? 30_000 : 3000)) return known.ok;
  const ok = await fetch(`${address()}/_ping`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
  known = { ok, at: Date.now(), address: address() };
  return ok;
}

// Le conteneur d'Open-Pokko lui-même : son nom et ses réseaux. null s'il ne tourne pas dans ce Docker.
export async function self(): Promise<{ name: string; networks: string[] } | null> {
  const found = await lookup(`/containers/${hostname()}/json`);
  // Le nom de la machine peut être, par hasard, celui d'un conteneur : ce n'est pas lui.
  if (found?.Config?.Hostname !== hostname()) return null;
  return { name: String(found.Name).replace(/^\//, ""), networks: Object.keys(found.NetworkSettings?.Networks ?? {}) };
}

// Télécharge une image. `progress` : les octets reçus, et ceux annoncés jusqu'ici. Ce qui est déjà
// arrivé reste dans Docker : un téléchargement coupé reprend là où il en était.
export async function pull(image: string, { signal = AbortSignal.timeout(60 * 60_000), progress = () => {} }: { signal?: AbortSignal; progress?: (received: number, announced: number) => void } = {}) {
  const at = image.includes("@") ? image.indexOf("@") : image.search(/:[^/:]+$/);
  const [name, tag] = at < 0 ? [image, "latest"] : [image.slice(0, at), image.slice(at + 1)];
  const response = await send("POST", `/images/create?fromImage=${encodeURIComponent(name)}&tag=${encodeURIComponent(tag)}`, undefined, signal);
  const layers = new Map<string, { current: number; total: number }>();
  let rest = "";
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop()!;
    for (const line of lines.filter((l) => l.trim())) {
      const event = JSON.parse(line);
      if (event.error) throw new Error(`Docker : ${String(event.error).slice(0, 200)}`);
      const layer = layers.get(event.id);
      if (event.status === "Downloading" && event.progressDetail?.total) layers.set(event.id, event.progressDetail);
      else if (layer && /complete/i.test(event.status)) layer.current = layer.total;
      else continue;
      const all = [...layers.values()];
      progress(all.reduce((sum, l) => sum + l.current, 0), all.reduce((sum, l) => sum + l.total, 0));
    }
  }
  // La réponse commence par « 200 » : une erreur peut aussi arriver dans la dernière ligne.
  if (rest.trim() && JSON.parse(rest).error) throw new Error(`Docker : ${String(JSON.parse(rest).error).slice(0, 200)}`);
}
