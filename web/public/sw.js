// Affiche les notifications des Poks, même quand l'app est fermée, et reçoit ce qu'on partage depuis une autre app.
// L'app elle-même n'est pas mise en cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Un partage reste sur l'appareil, le temps de choisir à qui l'envoyer (voir lib/share.ts).
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "POST" || new URL(event.request.url).pathname !== "/share") return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const files = form.getAll("files").filter((f) => typeof f !== "string" && f.size);
        await caches.delete("pokko-share");
        const cache = await caches.open("pokko-share");
        await Promise.all(files.map((f, i) => cache.put(`/share/${i}`, new Response(f))));
        const said = ["title", "text", "url"].map((k) => String(form.get(k) ?? "").trim());
        await cache.put("/share/about", Response.json({ at: Date.now(), said, files: files.map((f) => ({ name: f.name, type: f.type })) }));
      } catch {}
      return Response.redirect("/#/share", 303);
    })(),
  );
});

self.addEventListener("push", (event) => {
  const note = event.data?.json() ?? {};
  event.waitUntil(
    (async () => {
      // L'app est sous les yeux : elle le montre déjà.
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (note.tag !== "test" && open.some((c) => c.visibilityState === "visible")) return;
      await self.registration.showNotification(note.title ?? "Open-Pokko", { body: note.body, tag: note.tag, icon: "/icon-192.png", badge: "/badge-96.png", data: { agentId: note.agentId, group: note.group } });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { agentId, group } = event.notification.data ?? {};
  const url = group ? `/#/group/${group}` : agentId ? `/#/agent/${agentId}` : "/";
  event.waitUntil(
    (async () => {
      const [app] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!app) return self.clients.openWindow(url);
      app.postMessage({ go: url });
      await app.focus();
    })(),
  );
});
