// Reçoit les notifications envoyées par la tâche GitHub « Alertes traders » et ouvre l'app quand on les touche.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json() } catch { d = { body: e.data ? e.data.text() : "" } }
  e.waitUntil(Promise.all([self.registration.showNotification(d.title || "HL Trading", { body: d.body || "", icon: "icon.png", data: { url: d.url || "./#trades" } }), d.quiet ? null : keep(d)]));   // quiet : notification seule, rien dans l'app
});
// Chaque notification reçue est gardée sur l'appareil (les 60 dernières) : l'écran Alertes les affiche tout de suite, sans attendre de relire les traders.
let line = Promise.resolve();
const keep = d => line = line.then(() => keep1(d));   // l'une après l'autre : deux notifications arrivées en même temps ne s'écrasent pas
async function keep1(d) {
  try {
    const c = await caches.open("meta"), r = await c.match("notifs"), l = r ? await r.json() : [];
    l.unshift({ t: Date.now(), title: String(d.title || "").slice(0, 120), body: String(d.body || "").slice(0, 600), url: String(d.url || "").slice(0, 40), who: /^(#\d{1,3}|0x[0-9a-fA-F]{4})$/.test(d.who) ? d.who : undefined });   // who : le trader, quand le titre ne le nomme pas par son numéro
    await c.put("notifs", new Response(JSON.stringify(l.slice(0, 60))));
    for (const w of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) w.postMessage({ inbox: 1 });
  } catch {}
}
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
  for (const w of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) w.postMessage({ ready: name });   // l'app ouverte se recharge d'elle-même si rien n'est en cours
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
