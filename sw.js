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

// ---------- démarrage instantané : l'app est servie depuis le cache de l'appareil ----------
// À chaque lancement, la version publiée est comparée (numéro de app.js?v= dans index.html) ; une nouvelle version est téléchargée en entier
// en arrière-plan et sert au lancement suivant. Toute publication doit donc changer ce numéro. Les données (prix, comptes, push.json) ne passent jamais par ce cache.
const META = "meta", get = async k => (await (await caches.open(META)).match(k))?.text(), set = async (k, v) => (await caches.open(META)).put(k, new Response(v));
const FILES = ["sha3.js", "hl.js?v=3", "live.js?v=3", "secp256k1.js", "lightweight-charts.js", "icon.png", "manifest.webmanifest"];
let busy = null;
async function refresh() {
  const r = await fetch("./", { cache: "no-cache" }); if (!r.ok || r.redirected) return;
  const app = ((await r.clone().text()).match(/app\.js\?v=\d+/) || [])[0]; if (!app) return;
  const name = "shell-" + app.split("=")[1]; if (name === await get("active") || name === await get("ready")) return;
  const c = await caches.open(name); await c.put("./", r);
  await Promise.all([app, ...FILES].map(async u => { const x = await fetch(u, { cache: "no-cache" }); if (!x.ok) throw new Error(u); await c.put(u, x) }));
  await set("ready", name);
}
self.addEventListener("fetch", e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (q.mode === "navigate") {
    e.respondWith((async () => {
      try {
        let a = await get("active"); const r = await get("ready");
        if (r && r !== a) { await set("active", r); if (a) caches.delete(a); a = r }   // une version complète attendait : elle prend le relais à ce lancement
        const hit = a && await (await caches.open(a)).match("./"); if (hit) return hit;
      } catch {}
      return fetch(q);
    })());
    e.waitUntil(busy ||= refresh().catch(() => {}).finally(() => { busy = null }));
    return;
  }
  if (!/\.(js|png|webmanifest)$/.test(u.pathname) || /\/sw\.js$/.test(u.pathname)) return;
  e.respondWith((async () => {
    try {
      const a = await get("active");
      if (a) { const c = await caches.open(a), hit = await c.match(q); if (hit) return hit; const x = await fetch(q); if (x.ok) c.put(q, x.clone()); return x }
    } catch {}
    return fetch(q);
  })());
});
