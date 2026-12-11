import { lookup } from "node:dns/promises";
import http from "node:http";
import net from "node:net";
import { isPublicAddress } from "./web";

// Tout le trafic du navigateur des Poks passe par ce petit relais local, qui refuse les adresses
// privées : une page web ne doit jamais atteindre ton réseau ou le serveur lui-même.

async function resolve(host: string) {
  const name = host.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(name) ? [{ address: name }] : await lookup(name, { all: true });
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) throw new Error("Adresse privée ou locale.");
  // On se connecte à l'adresse vérifiée, pas au nom (qui pourrait changer entre-temps).
  return addresses[0].address;
}

function start(): Promise<string> {
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url);
      const address = await resolve(url.hostname);
      const forward = http.request({ host: address, port: url.port || 80, path: url.pathname + url.search, method: request.method, headers: request.headers }, (answer) => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      });
      forward.on("error", () => response.destroy());
      request.pipe(forward);
    } catch {
      response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" }).end("Adresse refusée.");
    }
  });
  // HTTPS : un tunnel, ouvert seulement vers une adresse publique.
  server.on("connect", async (request, socket, head) => {
    socket.on("error", () => {});
    try {
      const { hostname, port } = new URL(`http://${request.url}`);
      const upstream = net.connect(Number(port || 443), await resolve(hostname), () => {
        socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      upstream.on("error", () => socket.destroy());
      socket.on("close", () => upstream.destroy());
    } catch {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
  });
  server.unref();
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${(server.address() as net.AddressInfo).port}`)));
}

export const browserProxy = (): Promise<string> => ((globalThis as any).__pokkoProxy ??= start());
