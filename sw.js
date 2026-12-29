// Reçoit les notifications envoyées par la tâche GitHub « Alertes traders » et ouvre l'app quand on les touche.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json() } catch { d = { body: e.data ? e.data.text() : "" } }
  e.waitUntil(self.registration.showNotification(d.title || "HL Trading", { body: d.body || "", icon: "icon.png", data: { url: d.url || "./#trades" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./#trades", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    for (const c of l) if ("focus" in c) { c.postMessage({ open: new URL(url).hash }); return c.focus() }   // app déjà ouverte : elle change d'écran elle-même, sans se recharger
    return self.clients.openWindow(url);
  }));
});
