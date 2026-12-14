// Affiche les notifications des Poks, même quand l'app est fermée. Rien n'est mis en cache ici.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
