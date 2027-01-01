import { addressOf, validKey, exchange, wire, roundPx, roundSz, pxDec } from "./hl.js?v=3";
import { createLive } from "./live.js?v=3";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, CrosshairMode } from "./lightweight-charts.js";

// ---------- traders suivis : [id, seuil d'alerte en $, compte principal, sous-comptes] ----------
const BASE = [
  ["#1", 3000000, "0x45d26f28196d226497130c4bac709d808fed4029", []],
  ["#2", 3000000, "0x8af700ba841f30e0a3fcb0ee4c4a9d223e1efa05", ["0xb5a31a6f48bfd9e12e6176df363e06aa74d45971", "0xa2454b4036314e8460bd7bc99cfbcf3285cce654", "0x3f97f6a4692c96e213f818268e0f192cee23ce25"]],
  ["#3", 2000000, "0x5d2f4460ac3514ada79f5d9838916e508ab39bb7", []],
  ["#4", 1000000, "0x8e096995c3e4a3f0bc5b3ea1cba94de2aa4d70c9", ["0xa095a64f205c8ccb253b398259b98b68f076c5d6"]],
  ["#5", 2000000, "0x418aa6bf98a2b2bc93779f810330d88cde488888", []],
  ["#6", 1000000, "0x6859da14835424957a1e6b397d8026b1d9ff7e1e", ["0xfc722d0de76547188bf2b562c2c3f9fd9035f30e"]],
  ["#7", 1000000, "0x7a6d5fc57f6906f337c48fe2763c3a501304f79c", ["0x3bffac0b209413d1d04f171cde1e7ceabe2f3cbe"]],
  ["#8", 1000000, "0xbfc79c444c41a74516bf31237ebf586a231480b4", ["0x674de12cb4f38d9a74e87824d675291a3a11131d"]],
  ["#9", 2000000, "0x015354106478dda69c4aae3c0cf801290b738052", []],
  ["#10", 1000000, "0xbe19541903f64af97bcf8436f4d15bf3a56b8bd1", []],
  ["#11", 1000000, "0x8bae3527e5a33fa0cf184f37bc112d071463ab6d", []],
  ["#12", 1000000, "0xfce053a5e461683454bf37ad66d20344c0e3f4c0", []],
  ["#13", 1000000, "0x5bc43f38c2ddcd85857f218674cd384f172c3b0c", []],
  ["#14", 1000000, "0xaea8e3bd369217cc6e3e6abddf0da318fba8e59b", ["0xdabc59d832f59256d58c343183eb70073712ba65"]],
  ["#15", 2000000, "0x2d99fe0f36c1aebd28a1a2c0e82e8ca13c2ea351", []],
  ["#16", 1000000, "0x888e000c78b8f1aada5b3c99f880794907b76d77", []],
  ["#17", 1000000, "0x2fcb6898d5a0623de19c3691904927685014c4d8", []],
  ["#18", 2000000, "0xf220c9b7b4c0e5e785ebe4b40b17576ce24473e0", []],
  ["#19", 1000000, "0x1e771e1b95c86491299d6e2a5c3b3842d03b552e", []],
  ["#20", 3000000, "0xb632c6580173a16154f17cdafc6eb27e95cf73b7", []],
  ["#21", 3000000, "0xb695651daa495f59dd2725c6fe98322d8b51a92d", []],
  ["#22", 3000000, "0x218a65e21eddeece7a9df38c6bbdd89f692b7da2", []],
  ["#23", 3000000, "0xca4903c207a0df58bf37d4bc8bbc5210726f53c8", ["0x60a3a8e25a6a57aa65f43a0bacc66c7d4b1c24ec"]],
  ["#24", 1000000, "0xaf0fdd39e5d92499b0ed9f68693da99c0ec1e92e", []],
  ["#25", 1000000, "0x3dc908374e11623d8eb9f07dfc7a2e5e803a54b0", []],
  ["#26", 1000000, "0x519c721de735f7c9e6146d167852e60d60496a47", []],
  ["#27", 1000000, "0xba5d9cc840745aeeeeedac5712e32f13ab8ea352", []],
  ["#28", 1000000, "0xd1dd6d99c5fb5d31ff52eacce5046c7158859e85", []],
  ["#29", 1000000, "0x47f5a6397b79deaaca5c456503e7c1a49357b942", []],
  ["#30", 1000000, "0xfb1898bb5955fdd11704e397104c6a0e0725eb17", []],
  ["#31", 1000000, "0xacb66d1996501bcc82a0e7819c9e041599f5efbd", []],
  ["#32", 1000000, "0x757df2c060ec6c7ba898fa6570aa98c1f46294ba", []],
  ["#33", 1000000, "0xa20fb0c9e04063eec5be286e9269028d966646fa", []],
  ["0x15a4", 0, "0x15a4f009bb324a3fb9e36137136b201e3fe0dfdb", ["0xf1b1a8c5f8ef0023875891c2f931acc8df28196e", "0x380b7a85ca1db98b6b11008db09454987ecd5b84"]]
];
const MAIN = "https://api.hyperliquid.xyz", TEST = "https://api.hyperliquid-testnet.xyz", DAY = 864e5;
const LINKS = "https://raw.githubusercontent.com/keujaa-png/bybit-spaghetti/main/linked_wallets.json";

// ---------- mémoire locale (ce téléphone uniquement) ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("hl." + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem("hl." + k, JSON.stringify(v)) } catch {} },
  del(k) { try { localStorage.removeItem("hl." + k) } catch {} }
};
let names = store.get("names", {}), extra = store.get("extra", []), sort = store.get("sort", "taille"),
    seen = store.get("seen", 0), dexs = store.get("dexs", {}), feed = store.get("feed", []),
    period = "week";
let cfg = { addr: "", slip: 1, testnet: false, ...store.get("cfg", {}) };
let key = store.get("key", ""), keyAddr = "";          // clé API : enregistrée sur ce téléphone, envoyée nulle part
try { keyAddr = key ? addressOf(key) : "" } catch { key = "" }
const net = () => cfg.testnet ? TEST : MAIN;
const newSince = seen;
let traders = [];
function buildTraders(links = []) {
  traders = BASE.map(([id, min, main, subs]) => ({ id, min, accts: [main, ...subs] }))
    .concat(extra.map(e => ({ id: e.id, min: 1e6, accts: [e.addr], mine: true })));
  for (const l of links) {
    const a = String(l?.adresse || "").toLowerCase(), t = traders.find(t => t.id === l?.trader);
    if (t && /^0x[0-9a-f]{40}$/.test(a) && !t.accts.includes(a)) t.accts.push(a);
  }
}
buildTraders(store.get("links", []));

// ---------- lecture de l'API, avec budget de requêtes (limite Hyperliquid : 1200 points/min par IP) ----------
let used = store.get("used", []).filter(u => Date.now() - u[0] < 6e4), active = 0; const queue = [];   // gardé d'une ouverture à l'autre : la limite aussi
addEventListener("pagehide", () => store.set("used", used.slice(-400)));
function pump() {
  const now = Date.now(); used = used.filter(u => now - u[0] < 6e4);
  const sum = pen => used.reduce((s, u) => s + (u[2] && !pen ? 0 : u[1]), 0);   // u[2] : pénalité après un refus, ne freine que le suivi des traders
  while (queue.length && (queue[0].first === "now" || (queue[0].first ? sum(false) + queue[0].w < 1150 : active < 5 && sum(true) + queue[0].w < 700))) {
    const j = queue.shift(), n = j.first ? 0 : 1; active += n; used.push([now, j.w]);   // les demandes de l'utilisateur n'attendent pas derrière le suivi des traders
    j.run().then(j.ok, j.ko).finally(() => { active -= n; pump() });
  }
}
setInterval(pump, 1000);
function post(body, w = 2, first = false, base = MAIN) {   // first = demande de l'utilisateur, passe devant le suivi des traders ; "now" = juste avant un ordre, réponse rapide ou rien
  return new Promise((ok, ko) => {
    const run = async () => {
      for (let i = 0; ; i++) {
        try {
          const c = new AbortController(), t = setTimeout(() => c.abort(), first === "now" ? 8e3 : 2e4);
          const r = await fetch(base + "/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal });
          clearTimeout(t);
          if (!r.ok) throw new Error(r.status);
          return await r.json();
        } catch (e) {
          if (e.message === "429") used.push([Date.now(), 250, true]);   // limite atteinte : le suivi des traders ralentit
          if (i > (first === "now" ? 0 : 1)) throw e; await new Promise(r => setTimeout(r, first === "now" ? 1500 : e.message === "429" ? (first ? 4e3 : 12e3) : 1500 * (i + 1)));
        }
      }
    };
    queue[first ? "unshift" : "push"]({ w, run, ok, ko, first }); pump();
  });
}
const mapPos = d => (d.assetPositions || []).map(({ position: p }) => ({
  c: p.coin, sz: +p.szi, v: +p.positionValue, e: +p.entryPx, u: +p.unrealizedPnl, lev: p.leverage?.value, liq: p.liquidationPx ? +p.liquidationPx : null
})).filter(p => p.sz);

// ---------- positions des traders suivis ----------
const cache = store.get("snap", { t: 0, pos: {} });
const pos = cache.pos; let posT = cache.t, posLoading = false, errT = "";   // pos["adresse|dex"] = [positions]
async function loadPos(addr, dex, first) {
  pos[addr + "|" + dex] = mapPos(await post({ type: "clearinghouseState", user: addr, ...(dex ? { dex } : {}) }, 2, first));
}
// Économie de requêtes : le dex xyz n'est relu chaque minute que pour les comptes qui y ont une position (ou un ordre récent) ; pour les autres, toutes les 10 minutes.
const xyzOn = new Set(); let xyzT = 0;
const wanted = (a, slow) => ["", ...(slow || xyzOn.has(a) || (pos[a + "|xyz"] || []).length ? ["xyz"] : []), ...(dexs[a] || [])];
async function refreshPos() {
  if (posLoading) return; posLoading = true; stamp();
  const slow = Date.now() - xyzT > 6e5, jobs = traders.flatMap(t => t.accts.flatMap(a => wanted(a, slow).map(d => loadPos(a, d))));
  const r = await Promise.allSettled(jobs), fail = r.filter(x => x.status === "rejected").length;
  if (fail < jobs.length) { posT = Date.now(); if (slow) xyzT = posT; store.set("snap", { t: posT, pos }) }
  posLoading = false; if (fail < jobs.length) refreshFills();   // les ordres ne sont relus que pour les comptes dont les positions viennent de changer
  errT = fail === jobs.length ? "Hyperliquid ne répond pas. " + (posT ? "Les positions affichées datent de " + hm(posT) + "." : "Vérifie ta connexion, puis touche Actualiser.") : fail ? "Certains comptes n'ont pas répondu : leurs positions peuvent dater du relevé précédent." : "";
  render();
}
// une fois par jour : cherche des positions sur les autres marchés HIP-3. Un compte toutes les 8 secondes, pour ne pas prendre le budget du reste ; reprend où il s'est arrêté si l'app est fermée entre-temps.
async function scanDexs() {
  if (Date.now() - store.get("scan", 0) < DAY) return;
  const list = (await post({ type: "perpDexs" }, 20)).filter(Boolean).map(d => d.name).filter(n => n !== "xyz"), accts = traders.flatMap(t => t.accts);
  for (let i = Math.min(store.get("scanI", 0), accts.length); i < accts.length; i++) {
    while (document.hidden) await new Promise(r => setTimeout(r, 5e3));
    const a = accts[i]; await Promise.allSettled(list.map(async d => {
      await loadPos(a, d); if (pos[a + "|" + d].length) addDex(a, d); else if (!(dexs[a] || []).includes(d)) delete pos[a + "|" + d];
    }));
    store.set("scanI", i + 1); await new Promise(r => setTimeout(r, 8e3));
  }
  store.set("scan", Date.now()); store.set("scanI", 0); render();
}

function addDex(a, d) { if (d && d !== "xyz" && !(dexs[a] ||= []).includes(d)) { dexs[a].push(d); store.set("dexs", dexs) } }

// ---------- exécutions des traders sur 24 h ----------
const fills = {}; let fillsReady = 0, fillsT = 0, fillsLoading = false, partial = new Set();
let deep = store.get("feedV", 1) !== 2;   // la règle d'alerte a changé : la liste repart de zéro et la dernière semaine est relue une fois
if (deep) { feed = []; store.set("feed", feed); store.set("feedV", 2) }
const isPerp = c => !/^[@#+]/.test(c) && !c.includes("/");
async function loadFills(a, first) {
  const had = fills[a] || [], ids = new Set(had.map(f => f.tid)), from = Date.now() - (deep ? 7 : 1) * DAY;
  let st = had.length ? had.at(-1).time : from, all = had.filter(f => f.time >= from), n = 0;
  for (; n < 8; n++) {
    const b = await post({ type: "userFillsByTime", user: a, startTime: Math.floor(st), aggregateByTime: true }, 20, first); used.push([Date.now(), b.length / 20]);
    for (const f of b) if (!ids.has(f.tid)) { ids.add(f.tid); if (isPerp(f.coin)) { all.push({ tid: f.tid, coin: f.coin, time: f.time, side: f.side, px: +f.px, sz: +f.sz, sp: +f.startPosition, pnl: +f.closedPnl }); if (f.coin.includes(":")) addDex(a, f.coin.split(":")[0]);
      if (f.coin.startsWith("xyz:") && !xyzOn.has(a)) { xyzOn.add(a); loadPos(a, "xyz").then(() => later(), () => {}) } } }   // ordre récent sur xyz : ses positions xyz sont relues tout de suite, puis chaque minute
    if (b.length < 2000) break; st = b.at(-1).time;
  }
  n === 8 ? partial.add(a) : partial.delete(a);
  fills[a] = all; fillAt[a] = Date.now();
}
// Économie de requêtes : les ordres d'un compte ne sont relus que si ses positions ont changé depuis la dernière lecture (ou si une notification vient d'arriver pour ce trader).
// Filet de sécurité : à chaque passage, les 3 comptes lus depuis le plus longtemps sont relus aussi, donc tous en un quart d'heure. Tous d'un coup au premier lancement et sur « Actualiser ».
const sigOf = a => Object.entries(pos).filter(([k]) => k.startsWith(a + "|")).flatMap(([k, l]) => l.map(p => k.slice(a.length + 1) + ":" + p.c + ":" + p.sz)).sort().join(",");
let fsig = store.get("fsig", {}), rollT = 0; const fillAt = {};
async function refreshFills(all) {
  if (fillsLoading) return; fillsLoading = true; fillsReady = 0;
  const hot = new Map(); for (const x of inbox) if (Date.now() - x.t < 9e5) hot.set(noteId(x), Math.max(hot.get(noteId(x)) || 0, x.t));   // trader -> heure de sa dernière notification, dans le quart d'heure
  const by = traders.slice().sort((x, y) => hot.has(y.id) - hot.has(x.id));   // ces traders passent en premier
  const full = all === true || deep || !Object.keys(fsig).length, every = by.flatMap(t => t.accts);
  const old = new Set(!posT || Date.now() - rollT < 5e4 ? [] : every.slice().sort((x, y) => (fillAt[x] || 0) - (fillAt[y] || 0)).slice(0, 3).filter(a => Date.now() - (fillAt[a] || 0) > 6e4));
  if (old.size) rollT = Date.now();
  const l = by.flatMap(t => t.accts.filter(a => full || old.has(a) || !(a in fsig) || sigOf(a) !== fsig[a] || hot.get(t.id) > (fillAt[a] || 0)));
  await Promise.allSettled(l.map(a => { const s = sigOf(a); return loadFills(a).then(() => { fsig[a] = s; store.set("fsig", fsig) }).finally(() => { fillsReady++; if (route() === "trades" || fillsReady === l.length) later() }) }));
  fillsLoading = false; fillsT = Date.now(); mergeFeed(); if (l.length) render();
}
let tick; function later() { clearTimeout(tick); tick = setTimeout(() => { mergeFeed(); render() }, 400) }

// nouveaux trades : la position d'un compte sur un marché franchit 1 M$, ou change de sens à 1 M$ ou plus ; réductions et clôtures ignorées
// Seuil d'alerte : 50 % de la valeur du compte du trader sur Hyperliquid, 1 M$ au minimum (mêmes valeurs que PCT et FLOOR dans tools/alerts.py).
const A_PCT = .5, A_MIN = 1e6, eqOf = t => t.mine ? 0 : +stats.d?.eq?.[t.id] || 0, thrOf = t => Math.max(A_MIN, A_PCT * eqOf(t));
// Même règle que la tâche d'alertes (tools/watch10.py). Sur un marché : « nouveau » quand la position atteint le seuil en partant de moins de la moitié
// du seuil ou après un retournement ; « renfort » (r) quand le trader ajoute au moins le seuil en moins d'une heure à une position déjà connue.
function newTrades(t) {
  const out = [], thr = thrOf(t);
  for (const a of t.accts) {
    const by = {}; for (const f of fills[a] || []) (by[f.coin] ||= []).push(f);
    for (const [c, fs] of Object.entries(by)) {
      fs.sort((x, y) => x.time - y.time);
      let armed = Math.abs(fs[0].sp) * fs[0].px < thr / 2, ev = null, adds = [], mute = 0;
      for (const f of fs) {
        const p0 = f.sp, p1 = p0 + (f.side === "B" ? 1 : -1) * f.sz, n0 = Math.abs(p0) * f.px, n1 = Math.abs(p1) * f.px, flip = p0 * p1 < 0;
        if (flip || n0 < thr / 2) armed = true;   // redevient « nouveau » après un retour sous la moitié du seuil ou un changement de sens
        if (flip) adds = [];
        adds = adds.filter(x => f.time - x[0] <= 36e5); adds.push([f.time, (Math.abs(p1) - (flip ? 0 : Math.abs(p0))) * f.px]);
        const grown = adds.reduce((s, x) => s + x[1], 0), mk = r => ({ k: a + "|" + c + "|" + f.tid, id: t.id, a, c, d: Math.sign(p1), f: !r && flip && n0 >= thr / 2, r, t: f.time, n: n1, p: f.px });
        if (armed && n1 >= thr) { armed = false; out.push(ev = mk(0)); adds = []; mute = f.time + 36e5 }
        else if (!armed && f.time >= mute && grown >= thr) { out.push(ev = mk(1)); adds = []; mute = f.time + 36e5 }
        else if (ev && Math.sign(p1) === ev.d && f.time - ev.t <= 36e5 && n1 > ev.n) ev.n = n1;   // taille atteinte dans l'heure qui suit
      }
    }
  }
  return out;
}
function mergeFeed() {   // l'historique reste sur ce téléphone, 14 jours
  if (!stats.d?.eq || !(fillsT || fillsReady)) return;   // pas d'alerte calculée tant que la valeur des comptes, dont dépend le seuil, n'est pas connue ; ensuite la liste se remplit compte par compte
  if (fillsT) deep = false;
  const have = new Map(feed.map(e => [e.k, e])), n = feed.length; let ch = false;
  for (const e of traders.flatMap(newTrades)) { const o = have.get(e.k); if (!o) { feed.push(e); have.set(e.k, e); ch = true } else if (e.n > o.n) { o.n = e.n; ch = true } }
  feed = feed.filter(e => e.t >= Date.now() - 14 * DAY).sort((x, y) => y.t - x.t).slice(0, 300);
  if (ch || feed.length !== n) store.set("feed", feed);
}

// ---------- marchés ----------
const N = { false: { dex: null, mk: {} }, true: { dex: null, mk: {} } }, cur = () => N[!!cfg.testnet];
let mkErr = "", cats = store.get("cats", {}), favs = store.get("favs", ["BTC", "ETH", "HYPE"]);
async function dexNames() { const c = cur(); return c.dex ||= (await post({ type: "perpDexs" }, 20, true, net())).map(d => d ? d.name : "") }
const ctxOf = x => ({ mid: +(x.midPx ?? x.markPx), mark: +x.markPx, oracle: +x.oraclePx, prev: +x.prevDayPx, vol: +x.dayNtlVlm, fund: +x.funding, oi: +x.openInterest });
async function loadMarkets(dex) {
  if (dex === "spot") return loadSpot();
  const c = cur(), di = dex === "" ? 0 : (await dexNames()).indexOf(dex); if (di < 0) throw new Error("dex");   // le dex principal est toujours le n° 0 : pas besoin d'attendre la liste des dex
  const [meta, ctx] = await post({ type: "metaAndAssetCtxs", ...(dex ? { dex } : {}) }, 20, true, net());
  if (meta.universe.length !== ctx.length) throw new Error("marchés");
  c.mk[dex] = { t: Date.now(), list: meta.universe.map((u, i) => ({   // n° d'actif : rang sur le dex principal, 100000 + 10000 × rang du dex + rang sinon
    name: u.name, d: u.szDecimals, max: u.maxLeverage, iso: !!u.onlyIsolated || /isolated|nocross/i.test(u.marginMode || ""), off: !!u.isDelisted, id: di ? 100000 + di * 10000 + i : i, col: meta.collateralToken || 0, ...ctxOf(ctx[i]) })) };
  if (meta.collateralToken && !c.mk.spot) loadSpot().then(() => render(), () => {});
  if (dex === "" && !cfg.testnet) store.set("mk0", c.mk[dex].list);   // gardé pour afficher le ticket tout de suite au prochain lancement
}
{ const l = store.get("mk0", null);   // démarrage : le ticket s'affiche avec les marchés du dernier lancement, marqués « old » ; aucun ordre ne part tant que la liste fraîche n'est pas arrivée
  if (Array.isArray(l) && l.length && l.every(m => m && typeof m.name === "string" && Number.isInteger(m.id) && Number.isInteger(m.d))) N.false.mk[""] = { t: 0, old: true, list: l.map(m => ({ ...m, old: true })) }; }
async function loadSpot() {   // marchés au comptant : les prix sont rapprochés par nom, leur liste n'a pas le même ordre
  const c = cur(), [meta, ctx] = await post({ type: "spotMetaAndAssetCtxs" }, 20, true, net()), by = new Map(ctx.map(x => [x.coin, x])), tk = c.tok = new Map(meta.tokens.map(t => [t.index, t]));
  c.mk.spot = { t: Date.now(), list: meta.universe.map(u => {
    const b = tk.get(u.tokens[0]), q = tk.get(u.tokens[1]), x = by.get(u.name);
    return b && q && x ? { name: u.name, label: b.name, base: b.name, quote: q.name, d: b.szDecimals, id: 10000 + u.index, spot: true, max: 1, iso: false, off: false, ...ctxOf(x) } : null;
  }).filter(Boolean) };
}
const dexOf = c => /^@\d+$|\//.test(c) ? "spot" : c.includes(":") ? c.split(":")[0] : "";
const market = c => cur().mk[dexOf(c)]?.list.find(m => m.name === c);
const quote = m => m.spot ? m.quote : m.col ? cur().tok?.get(m.col)?.name || "USD" : "USDC";
async function refreshMids(dex, how = true) {
  const d = await post({ type: "allMids", ...(dex && dex !== "spot" ? { dex } : {}) }, 2, how, net()), k = cur().mk[dex]; if (!k) return;
  for (const m of k.list) if (d[m.name] != null) m.mid = +d[m.name];
  k.t = Date.now();
}
async function needMarket(c) { if (!market(c)) await loadMarkets(dexOf(c)); return market(c) }

// ---------- ton compte ----------
const fresh = () => ({ pos: {}, sum: {}, bal: [], aam: null, mode: "", total: null, port: null, fees: null, orders: [], fills: null, agents: null, twaps: {}, funding: null, hist: null, t: 0, err: "" });
let me = fresh(), softT = 0, meGen = 0, meBusy = false, meWant = null, aad = null;
function resetMe() { meGen++; softT = 0; me = fresh(); aad = null; mkErr = "" }
const mapMine = d => (d.assetPositions || []).map(({ position: p }) => ({
  c: p.coin, sz: +p.szi, v: +p.positionValue, e: +p.entryPx, u: +p.unrealizedPnl, lev: p.leverage?.value, iso: p.leverage?.type === "isolated", liq: p.liquidationPx ? +p.liquidationPx : null, mu: +p.marginUsed, fund: -(p.cumFunding?.sinceOpen || 0)
})).filter(p => p.sz);
const myPos = () => Object.values(me.pos).flat().sort((x, y) => y.v - x.v), posOf = c => myPos().find(p => p.c === c);
const bal = n => { const b = me.bal.find(b => b.coin === n); return b ? Math.max(0, +b.total - +b.hold) : 0 };
const standard = () => me.mode === "disabled" || me.mode === "default";
async function loadMe(full) {
  if (!cfg.addr) return;
  if (meBusy) { meWant = full || meWant; return }
  meBusy = true; const g = meGen, a = cfg.addr, b = net(), u = d => ({ user: a, ...(d ? { dex: d } : {}) });
  try {
    const all = await dexNames(); full ||= !me.t;
    const dl = full ? all : [...new Set(["", ...Object.keys(me.pos).filter(d => me.pos[d].length)])];
    const st = await Promise.all(dl.map(d => post({ type: "clearinghouseState", ...u(d) }, 2, true, b)));
    let x = null, soft = [];
    if (full) {
      const more = Date.now() - softT > 12e4; if (more) softT = Date.now();   // mode du compte, historique et clés : toutes les 2 minutes
      const od = [...new Set(["", "xyz", dexOf(ticket.coin), ...dl.filter((d, i) => st[i].assetPositions?.length)])].filter(d => all.includes(d)), opt = (q, w) => post({ ...q, user: a }, w, true, b).catch(() => null);
      [x, soft] = await Promise.all([
        Promise.all([post({ type: "spotClearinghouseState", user: a }, 2, true, b), post({ type: "userFills", user: a, aggregateByTime: true }, 20, true, b), ...od.map(d => post({ type: "frontendOpenOrders", ...u(d) }, 20, true, b))]),
        Promise.all(more ? [opt({ type: "userAbstraction" }, 20), opt({ type: "portfolio" }, 20), me.fees ? null : opt({ type: "userFees" }, 20), key ? opt({ type: "extraAgents" }, 20) : null] : [])]);
    }
    if (g !== meGen) return;
    dl.forEach((d, i) => { const s = st[i], n = v => +v || 0; me.pos[d] = mapMine(s);
      me.sum[d] = { v: n(s.marginSummary.accountValue), m: n(s.marginSummary.totalMarginUsed), n: n(s.marginSummary.totalNtlPos), w: n(s.withdrawable), cv: n(s.crossMarginSummary?.accountValue), mm: n(s.crossMaintenanceMarginUsed) } });
    if (x) {
      me.bal = x[0].balances || []; me.aam = x[0].tokenToAvailableAfterMaintenance ? new Map(x[0].tokenToAvailableAfterMaintenance.map(([k, v]) => [k, +v])) : null;
      me.fills = x[1].sort((p, q) => q.time - p.time).slice(0, 100); me.orders = [...new Map(x.slice(2).flat().map(o => [o.oid, o])).values()].sort((p, q) => q.timestamp - p.timestamp);
      if (typeof soft[0] === "string") me.mode = soft[0];
      if (soft[1]) { me.port = Object.fromEntries(soft[1]); me.total = +(me.port.day?.accountValueHistory?.at(-1)?.[1] ?? NaN) }
      if (soft[2]) me.fees = { t: +soft[2].userCrossRate, m: +soft[2].userAddRate };
      if (soft[3]) me.agents = soft[3];
      if ([...me.orders, ...me.fills].some(o => dexOf(o.coin) === "spot") && !cur().mk.spot) loadSpot().then(() => render(), () => {});
    }
    me.t = Date.now(); me.err = "";
  } catch { if (g === meGen) me.err = "Hyperliquid ne répond pas. " + (me.t ? "Ton compte affiché date de " + hms(me.t) + "." : "Touche Actualiser pour réessayer.") }
  finally { meBusy = false }
  if (["compte", "ordre", "reglages"].includes(route())) render();
  if (meWant !== null) { const w = meWant; meWant = null; loadMe(w) }
}
async function loadExtra(tab) {   // onglets lus à la demande ; le funding est lu par fenêtres, car Hyperliquid ne renvoie que les 500 premiers paiements d'une période
  const g = meGen, a = cfg.addr; if (!a) return;
  try {
    if (tab === "funding") { let d = []; for (const h of [6, 48, 336]) { d = await post({ type: "userFunding", user: a, startTime: Date.now() - h * 36e5 }, 20, true, net()); if (d.length >= 100) break } if (g === meGen) me.funding = d.map(x => ({ t: x.time, c: x.delta.coin, v: +x.delta.usdc, r: +x.delta.fundingRate, sz: +x.delta.szi })).sort((x, y) => y.t - x.t).slice(0, 100) }
    if (tab === "hist") { const d = await post({ type: "historicalOrders", user: a }, 20, true, net()), seen = new Set(); if (g === meGen) me.hist = d.sort((x, y) => y.statusTimestamp - x.statusTimestamp).filter(x => !seen.has(x.order.oid) && seen.add(x.order.oid)).slice(0, 100) }
  } catch { if (g === meGen) me[tab] ||= [] }
  paintAcct();
}

// ---------- flux en direct ----------
const soonT = {}, soon = (k, fn, ms = 150) => { soonT[k] ||= setTimeout(() => { delete soonT[k]; fn() }, ms) };
let book2 = { coin: "", b: [], a: [], t: 0 }, tape = { coin: "", l: [] }, bboT = 0, grp = 0;
const live = createLive((ch, d) => {
  const c = ticket.coin, m = market(c);
  if (ch === "bbo" && d.coin === c && m) { const [b, a] = d.bbo; if (b && a) { m.mid = (+b.px + +a.px) / 2; bboT = Date.now(); cur().mk[dexOf(c)].t = bboT; tickCandle(m.mid); soon("head", paintHead, 200) } }
  else if (/^active(Spot)?AssetCtx$/.test(ch) && d.coin === c && m) { const x = ctxOf(d.ctx); if (Date.now() - bboT < 5e3) delete x.mid; for (const k in x) if (!isNaN(x[k])) m[k] = x[k]; soon("head", paintHead, 200) }
  else if (ch === "l2Book" && d.coin === c) { const f = l => l.map(x => [+x.px, +x.sz]); book2 = { coin: c, b: f(d.levels[0]), a: f(d.levels[1]), t: Date.now() }; soon("book", paintBook) }
  else if (ch === "trades") { const l = d.filter(x => x.coin === c); if (!l.length) return; if (tape.coin !== c) tape = { coin: c, l: [] }; tape.l = [...l.map(x => ({ p: +x.px, s: +x.sz, t: x.time, b: x.side === "B" })), ...tape.l].sort((x, y) => y.t - x.t).slice(0, 40); soon("tape", paintTape, 250) }
  else if (ch === "candle") { for (const x of Array.isArray(d) ? d : [d]) if (x.s === c && x.i === iv) putCandle({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }) }
  else if (ch === "orderUpdates") soon("me", () => loadMe(true), 700);
  else if (ch === "userFills" && !d.isSnapshot && d.fills?.length) { const f = d.fills.at(-1); toast(`${DIR[f.dir] || f.dir} ${coin(f.coin)} : ${nfs(d.fills.filter(x => x.oid === f.oid).reduce((s, x) => s + +x.sz, 0))} à ${pf(+f.px, market(f.coin))}`); soon("me", () => loadMe(true), 700) }
  else if (ch === "twapStates") { me.twaps[d.dex || ""] = d.states || []; soon("acct", paintAcct, 300) }
}, () => { if (route() === "ordre") loadCandles() });
const groups = m => {   // regroupements de prix proposés par Hyperliquid, selon le prix du marché
  if (!(m?.mid > 0)) return [{ s: 0, t: 0 }];
  const e = Math.floor(Math.log10(m.mid)) - 4, min = 10 ** -pxDec(m.d, m.spot), T = k => +(k * 10 ** e).toPrecision(2);
  return [{ s: 0, t: Math.max(T(1), min) }, ...[[5, 2], [5, 5], [4], [3], [2]].map(([s, n], i) => ({ s, n, t: T([2, 5, 10, 100, 1000][i]) })).filter(g => g.t > Math.max(T(1), min) * 1.01)];
};
function feeds() {   // flux utiles à l'écran affiché
  const r = route(), l = [], c = ticket.coin, a = cfg.addr;
  if (r === "ordre" && market(c)) {
    const g = groups(market(c))[grp] || { s: 0 };
    l.push({ type: "bbo", coin: c }, { type: "activeAssetCtx", coin: c }, { type: "l2Book", coin: c, ...(g.s ? { nSigFigs: g.s } : {}), ...(g.n ? { mantissa: g.n } : {}) }, { type: "candle", coin: c, interval: iv }, { type: "trades", coin: c });
  }
  if (a && (r === "ordre" || r === "compte")) { l.push({ type: "orderUpdates", user: a }, { type: "userFills", user: a }, { type: "twapStates", user: a, dex: "" }); const d = dexOf(c); if (d && d !== "spot") l.push({ type: "twapStates", user: a, dex: d }) }
  live.set(net().replace("https", "wss") + "/ws", l);
}

// ---------- graphique (TradingView Lightweight Charts) ----------
const IV = { "1m": 6e4, "3m": 18e4, "5m": 3e5, "15m": 9e5, "30m": 18e5, "1h": 36e5, "2h": 72e5, "4h": 144e5, "8h": 288e5, "12h": 432e5, "1d": 864e5, "3d": 2592e5, "1w": 6048e5, "1M": 26784e5 };
const IVN = { "1h": "1 h", "2h": "2 h", "4h": "4 h", "8h": "8 h", "12h": "12 h", "1d": "1 j", "3d": "3 j", "1w": "1 sem.", "1M": "1 mois" };
let iv = IV[store.get("iv", "15m")] ? store.get("iv", "15m") : "15m", ema = store.get("ema", false), tall = false, candles = { k: "", list: [], t: 0 }, cBusy = "", ch = null;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), TZ = -new Date().getTimezoneOffset() * 60, ct = t => Math.floor(t / 1000) + TZ;
const cndl = x => ({ time: ct(x.t), open: x.o, high: x.h, low: x.l, close: x.c }), vbar = x => ({ time: ct(x.t), value: x.v || 0, color: css(x.c >= x.o ? "--long" : "--short") + "55" });
const cKey = () => ticket.coin + "|" + iv + "|" + cfg.testnet, mapC = d => d.map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }));
async function loadCandles(soft) {   // soft : inutile de relire un graphique chargé il y a moins de 15 secondes
  const c = ticket.coin, k = cKey(), now = Date.now(); if (cBusy === k || (soft && candles.k === k && now - candles.t < 15e3)) return; cBusy = k;
  if (candles.k !== k) { const old = store.get("cd", {})[k]; candles = { k, list: Array.isArray(old) ? old : [], t: 0, end: false, cached: Array.isArray(old) && old.length > 0 }; drawChart(true) }   // le graphique du dernier passage s'affiche tout de suite, puis il est mis à jour
  try {
    const d = mapC(await post({ type: "candleSnapshot", req: { coin: c, interval: iv, startTime: Math.max(0, now - 400 * IV[iv]), endTime: now } }, 27, true, net()));
    if (candles.k === k) {
      if (candles.cached && d.length && candles.list.length && d[0].t > candles.list.at(-1).t + IV[iv]) candles.list = [];   // graphique gardé trop ancien : il laisserait un trou
      const first = !candles.list.length || candles.cached, old = d.length ? candles.list.filter(x => x.t < d[0].t) : candles.list; candles.list = [...old, ...d]; candles.t = now; candles.err = false; candles.cached = false; if (cBusy === k) cBusy = "";
      if (d.length) { const all = store.get("cd", {}); delete all[k]; all[k] = d.slice(-300); for (const x of Object.keys(all).slice(0, -8)) delete all[x]; store.set("cd", all) }   // les 8 derniers graphiques ouverts sont gardés
      return drawChart(first);
    }
  } catch { if (candles.k === k) { candles.err = true; candles.t = now } }
  if (cBusy === k) cBusy = ""; chartNote();
}
async function olderCandles() {
  const k = candles.k, f = candles.list[0]?.t; if (!f || candles.end || candles.more) return; candles.more = true;
  try {
    const d = mapC(await post({ type: "candleSnapshot", req: { coin: ticket.coin, interval: iv, startTime: Math.max(0, f - 500 * IV[iv]), endTime: f - 1 } }, 29, true, net())).filter(x => x.t < f);
    if (candles.k === k) {   // la liste a pu être remplacée pendant la lecture : on ne garde que ce qui est plus ancien que sa première bougie actuelle
      const f2 = candles.list[0]?.t ?? Infinity, dd = d.filter(x => x.t < f2);
      if (!d.length) candles.end = true; else if (dd.length) { candles.list = [...dd, ...candles.list]; drawChart(false) }
    }
  } catch {} finally { candles.more = false }
}
function putCandle(x) {
  if (candles.k !== cKey() || !candles.list.length) return; const l = candles.list, z = l.at(-1);
  if (x.t < z.t) return; x.t === z.t ? l[l.length - 1] = x : l.push(x); updBar(x);
}
function tickCandle(p) { const z = candles.k === cKey() && candles.list.at(-1); if (!z || Date.now() - z.t > IV[iv] * 1.05) return; z.c = p; z.h = Math.max(z.h, p); z.l = Math.min(z.l, p); updBar(z) }
const EMAS = [[20, "#f2c14e"], [50, "#7aa7ff"], [200, "#c792ea"]];
function emaOf(l, n) { let e = null; const k = 2 / (n + 1), o = []; l.forEach((x, i) => { e = e === null ? x.c : x.c * k + e * (1 - k); if (i >= n - 1) o.push({ time: ct(x.t), value: e }) }); return o }
function updBar(x) { if (!ch || ch.k !== candles.k) return; try { ch.candle.update(cndl(x)); ch.vol.update(vbar(x)) } catch { drawChart(false) } legend() }
function mountChart() {   // le même graphique est conservé d'un affichage à l'autre
  const slot = $("chart"); if (!slot) return;
  if (!ch) {
    const el = document.createElement("div"); el.id = "chartbox"; const mut = css("--mut"), line = css("--grid");
    const chart = createChart(el, { autoSize: true, layout: { background: { color: "transparent" }, textColor: mut, fontSize: 11, attributionLogo: true, fontFamily: "-apple-system,Inter,sans-serif" }, grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: .08, bottom: .22 } }, timeScale: { borderVisible: false, timeVisible: true, rightOffset: 4, barSpacing: 6 }, crosshair: { mode: CrosshairMode.Normal }, handleScroll: { vertTouchDrag: false }, localization: { locale: "fr-FR" } });
    const up = css("--long"), dn = css("--short"), candle = chart.addSeries(CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false });
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "v", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false }); chart.priceScale("v").applyOptions({ scaleMargins: { top: .84, bottom: 0 } });
    const lines = EMAS.map(([, color]) => chart.addSeries(LineSeries, { color, lineWidth: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false }));
    ch = { el, chart, candle, vol, lines, marks: [], sig: "", k: "" };
    chart.timeScale().subscribeVisibleLogicalRangeChange(r => { if (r && r.from < 15 && Date.now() > (ch.quiet || 0)) olderCandles() });   // pas pendant la mise en place du graphique
    chart.subscribeCrosshairMove(p => { ch.hover = p.time ? candles.list.find(x => ct(x.t) === p.time) : null; legend() });
  }
  if (ch.el.parentElement !== slot) slot.prepend(ch.el);
}
function drawChart(reset) {
  mountChart(); if (!ch) return; if (reset) ch.quiet = Date.now() + 700;
  const m = market(ticket.coin), l = candles.k === cKey() ? candles.list : [], r = reset ? null : ch.chart.timeScale().getVisibleRange();
  const d = m ? decOf(m) : 2; ch.candle.applyOptions({ priceFormat: { type: "custom", minMove: 10 ** -d, formatter: v => nf(v, d) } });
  ch.k = candles.k; ch.candle.setData(l.map(cndl)); ch.vol.setData(l.map(vbar)); ch.lines.forEach((s, i) => s.setData(ema ? emaOf(l, EMAS[i][0]) : []));
  if (l.length) { if (reset) ch.chart.timeScale().setVisibleLogicalRange({ from: l.length - 70, to: l.length + 4 }); else if (r) try { ch.chart.timeScale().setVisibleRange(r) } catch {} }
  ch.sig = ""; marks(); legend(); chartNote();
}
function chartNote() { const n = $("cnote"); if (n) { n.hidden = candles.k === cKey() && candles.list.length > 0; n.textContent = candles.err ? "Graphique indisponible pour le moment" : "Lecture du graphique…" } }
function legend() {
  const e = $("ohlc"), x = ch?.hover || candles.list.at(-1), m = market(ticket.coin); if (!e) return; if (!x || !m || candles.k !== cKey()) { e.textContent = ""; return }
  const c = (x.c / x.o - 1) * 100; e.innerHTML = [["O", x.o], ["H", x.h], ["B", x.l], ["C", x.c]].map(([a, v]) => `${a} <b class="${cls(c)}">${pf(v, m)}</b>`).join(" ") + ` <b class="${cls(c)}">${pct(c)}</b>`;
}
function marks() {   // entrée, liquidation et ordres en attente, dessinés sur le graphique
  if (!ch) return; const c = ticket.coin, p = posOf(c), l = [];
  if (p) { l.push([p.e, "--ink", `${side(p.sz)} ${nfs(Math.abs(p.sz))}`]); if (p.liq) l.push([p.liq, "--warn", "Liq."]) }
  for (const o of me.orders) if (o.coin === c && +(o.isTrigger ? o.triggerPx : o.limitPx) > 0) { const tp = /^Take/.test(o.orderType); l.push([o.isTrigger ? +o.triggerPx : +o.limitPx, o.side === "B" ? "--long" : "--short", o.isTrigger ? tp ? "TP" : "SL" : (o.side === "B" ? "Achat " : "Vente ") + nfs(+o.sz)]) }
  const sig = JSON.stringify(l); if (sig === ch.sig) return; ch.sig = sig;
  ch.marks.forEach(x => ch.candle.removePriceLine(x)); ch.marks = l.map(([price, col, title]) => ch.candle.createPriceLine({ price, color: css(col), lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title }));
}

// ---------- ticket d'ordre ----------
const TYPES = { market: "Marché", limit: "Limite", smkt: "Stop marché", slim: "Stop limite", tmkt: "Take marché", tlim: "Take limite", trail: "Stop suiveur", scale: "Échelonné", twap: "TWAP" };
const HELP = { smkt: "Ordre au marché quand le prix atteint le déclenchement, contre toi.", slim: "Ordre limite placé quand le prix atteint le déclenchement, contre toi.", tmkt: "Ordre au marché quand le prix atteint le déclenchement, en ta faveur.", tlim: "Ordre limite placé quand le prix atteint le déclenchement, en ta faveur.", trail: "Stop au marché qui suit le prix et se déclenche quand il se retourne de l'écart choisi.", scale: "Plusieurs ordres limite répartis entre deux prix.", twap: "Gros ordre découpé en petits ordres au marché, à intervalles réguliers." };
let stats = store.get("stats", { t: 0, d: null });   // win rate des traders, calculé chaque jour par la tâche GitHub « Statistiques traders »
let quick = { on: false, amts: [], sel: 0, ...store.get("quick", {}) }, qHold = null, qBusy = false, qT = 0, qMsg = { text: "", ok: true };   // ordres en un geste
let ticket = { coin: store.get("coin", "BTC"), side: 1, type: "market", unit: store.get("unit", "usd"), size: "", pct: 0, px: "", trig: "", lev: "", cross: true, ro: false, tpsl: false, tp: "", sl: "", tif: "Gtc", s0: "", s1: "", n: "5", skew: "1", min: "30", rnd: false, gap: "1", act: "", src: "" }, pickQ = "", pickCat = "tous", pickSort = "vol";
async function selectCoin(c) {
  if (c !== ticket.coin) { Object.assign(ticket, { coin: c, px: "", trig: "", tp: "", sl: "", s0: "", s1: "", lev: "", size: "", pct: 0, act: "" }); aad = null; grp = 0; book2 = { coin: "", b: [], a: [], t: 0 }; tape = { coin: "", l: [] }; store.set("coin", c) }
  const k = cur().mk[dexOf(c)];
  if (!k || k.old || Date.now() - k.t > 6e4) {
    if (market(c) && route() === "ordre") { feeds(); loadCandles() }   // prix en direct et graphique partent tout de suite, sans attendre la liste fraîche des marchés
    try { await loadMarkets(dexOf(c)); mkErr = market(c) ? "" : "Ce marché n'existe pas sur ce réseau." } catch { mkErr = "Hyperliquid ne répond pas. Touche Actualiser pour réessayer." }
  }
  if (c === ticket.coin) { const m = market(c); if (m?.spot && !SPOT.includes(ticket.type)) ticket.type = "market"; render(true); feeds(); loadAad(); loadCandles(true) }
}
async function loadAad() {   // levier actuel et marge disponible sur ce marché
  const c = ticket.coin; if (!cfg.addr || market(c)?.spot) return;
  try {
    const d = await post({ type: "activeAssetData", user: cfg.addr, coin: c }, 20, true, net()); if (c !== ticket.coin) return;
    aad = { coin: c, lev: d.leverage.value, cross: d.leverage.type === "cross", avail: d.availableToTrade.map(Number) };
    if (!ticket.lev) { ticket.lev = String(aad.lev); ticket.cross = aad.cross; if (route() === "ordre") render() } else calc();
  } catch {}
}
const SPOT = ["market", "limit", "scale", "twap"], needPx = () => ["limit", "slim", "tlim"].includes(ticket.type), needTrig = () => ["smkt", "slim", "tmkt", "tlim"].includes(ticket.type);
const num = s => { const x = parseFloat(String(s).replace(/\s/g, "").replace(",", ".")); return isFinite(x) ? x : 0 };
const levOf = m => Math.min(m.max, Math.max(1, Math.round(num(ticket.lev)) || Math.min(20, m.max))), rp = (x, m) => roundPx(x, m.d, m.spot);
function refPx(m) {
  const t = ticket; if (t.type === "scale") { const a = num(t.s0), b = num(t.s1); return a && b ? (a + b) / 2 : m.mid }
  return (needPx() && rp(num(t.px), m)) || (needTrig() && rp(num(t.trig), m)) || m.mid;
}
function maxNtl(m, ref) {   // valeur maximale de l'ordre
  if (m.spot) return ticket.side > 0 ? bal(m.quote) * 0.999 : bal(m.base) * ref;
  if (ticket.ro) { const p = posOf(m.name); return p && Math.sign(p.sz) !== ticket.side ? Math.abs(p.sz) * ref : 0 }
  if (aad?.coin !== m.name) return 0; const lev = levOf(m);
  return aad.avail[ticket.side > 0 ? 0 : 1] * lev / (1 + lev * 0.0008);   // garde de quoi payer les frais
}
function sizeOf(m, ref) {
  if (ticket.ro && ticket.pct >= 100) { const p = posOf(m.name); if (p && Math.sign(p.sz) !== ticket.side) return Math.abs(p.sz) }
  const x = num(ticket.size); return x > 0 && ref > 0 ? roundSz(ticket.unit === "coin" ? x : x / ref, m.d) : 0;
}
function scaleOrders(m, sz) {   // prix répartis régulièrement, taille du dernier ordre = taille du premier × rapport
  const n = Math.round(num(ticket.n)), a = num(ticket.s0), b = num(ticket.s1), k = num(ticket.skew) || 1, w = Array.from({ length: n }, (_, i) => 1 + (k - 1) * i / (n - 1)), W = w.reduce((x, y) => x + y, 0);
  return w.map((x, i) => ({ p: rp(a + (b - a) * i / (n - 1), m), s: roundSz(sz * x / W, m.d) }));
}
function buildOrder() {
  const m = market(ticket.coin), t = ticket; if (!m) return { err: "Marché introuvable." };
  if (m.off) return { err: "Ce marché est retiré de la cote." };
  if (m.spot && !SPOT.includes(t.type)) return { err: "Ce type d'ordre n'est pas disponible au comptant." };
  const buy = t.side > 0, px_ = needPx() ? rp(num(t.px), m) : 0, trig = needTrig() ? rp(num(t.trig), m) : 0, ro = !m.spot && t.ro;
  if (!(m.mid > 0)) return { err: "Prix du marché indisponible." };
  if (needTrig() && !(trig > 0)) return { err: "Indique un prix de déclenchement." };
  if (needPx() && !(px_ > 0)) return { err: "Indique un prix limite." };
  if (needTrig()) { const stop = t.type[0] === "s", up = stop === buy; if (up ? trig <= m.mid : trig >= m.mid) return { err: `Un ${stop ? "stop" : "take"} ${buy ? "à l'achat" : "à la vente"} se déclenche ${up ? "au-dessus" : "en dessous"} du prix actuel (${pf(m.mid, m)}).` } }
  if (t.type === "scale") {
    const n = Math.round(num(t.n)), k = num(t.skew); if (!(num(t.s0) > 0 && num(t.s1) > 0) || num(t.s0) === num(t.s1)) return { err: "Indique un prix de début et un prix de fin différents." };
    if (!(n >= 2 && n <= 50)) return { err: "Choisis entre 2 et 50 ordres." }; if (!(k >= 0.1 && k <= 10)) return { err: "Le rapport de taille doit être compris entre 0,1 et 10." };
  }
  const min = Math.round(num(t.min)); if (t.type === "twap" && !(min >= 5 && min <= 10080)) return { err: "La durée d'un TWAP va de 5 minutes à 7 jours (10 080 minutes)." };
  const gap = num(t.gap), act = t.type === "trail" && num(t.act) > 0 ? rp(num(t.act), m) : 0; if (t.type === "trail" && !(gap > 0 && gap < 100)) return { err: "Indique un écart en %, par exemple 1." };
  const ref = refPx(m), sz = sizeOf(m, ref), floor = t.type === "twap" ? 100 : 10;
  if (!(sz > 0) || sz * ref < floor * (ro ? 0 : 1)) return { err: `La taille minimale est de ${floor} $.` };
  const orders = t.type === "scale" ? scaleOrders(m, sz) : null; if (orders?.some(o => !(o.s * o.p >= 10))) return { err: "Chaque ordre doit valoir au moins 10 $ : augmente la taille ou réduis le nombre d'ordres." };
  const lev = levOf(m), useTp = t.tpsl && !m.spot && !ro && (t.type === "market" || t.type === "limit"), tp = useTp ? num(t.tp) : 0, sl = useTp ? num(t.sl) : 0;
  if (tp && (buy ? tp <= ref : tp >= ref)) return { err: `Le take profit doit être ${buy ? "au-dessus" : "en dessous"} du prix d'entrée.` };
  if (sl && (buy ? sl >= ref : sl <= ref)) return { err: `Le stop loss doit être ${buy ? "en dessous" : "au-dessus"} du prix d'entrée.` };
  return { m, buy, type: t.type, sz, ref, px: px_, trig, orders, min, gap, act, rnd: t.rnd, tif: t.tif, lev, cross: m.iso ? false : t.cross, ro, tp, sl };
}
const stop = m => Object.assign(new Error(m), { sent: false });   // erreur avant l'envoi : rien n'est parti
async function freshMid(m) { if (m.name === ticket.coin && Date.now() - bboT < 2e3 && m.mid > 0) return;   // prix en direct tout frais : pas d'aller-retour de plus
  try { await refreshMids(dexOf(m.name), "now") } catch { throw stop("Hyperliquid ne répond pas : rien n'a été envoyé.") } if (!(m.mid > 0)) throw stop("Prix du marché indisponible : rien n'a été envoyé.") }
const send = action => exchange(net(), key, action, cfg.testnet), slipPx = (m, buy) => rp(m.mid * (buy ? 1 + cfg.slip / 100 : 1 - cfg.slip / 100), m);
const mk1 = (m, buy, p, s, ro, t) => ({ a: m.id, b: buy, p: wire(rp(p, m)), s: wire(s), r: ro, t });
const lim1 = tif => ({ limit: { tif } }), trg1 = (m, tpx, tpsl, isMarket = true) => ({ trigger: { isMarket, triggerPx: wire(rp(tpx, m)), tpsl } });
const trigMkt = (m, buy, s, ro, tpx, tpsl) => mk1(m, buy, tpx * (buy ? 1.1 : 0.9), s, ro, trg1(m, tpx, tpsl));   // au marché, au plus à 10 % du déclenchement
async function setLev(m, lev, cross) {
  const r = await send({ type: "updateLeverage", asset: m.id, isCross: cross, leverage: lev }); if (r.status === "ok" && aad?.coin === m.name) { aad.lev = lev; aad.cross = cross } return r;
}
async function sendOrder(o) {
  const m = o.m;
  if (m.old || cur().mk[dexOf(m.name)]?.old) throw stop("Marchés en cours de chargement : l'ordre n'a pas été envoyé. Réessaie dans une seconde.");
  if (!o.ro && !o.keepLev && !m.spot && !(aad && aad.coin === m.name && aad.lev === o.lev && aad.cross === o.cross)) {
    let r; try { r = await setLev(m, o.lev, o.cross) } catch { throw stop("Hyperliquid ne répond pas : l'ordre n'a pas été envoyé.") }
    if (r.status !== "ok") throw stop("Levier refusé, ordre non envoyé : " + (typeof r.response === "string" ? r.response : JSON.stringify(r.response)));
  }
  if (o.type === "twap") return send({ type: "twapOrder", twap: { a: m.id, b: o.buy, s: wire(o.sz), r: o.ro, m: o.min, t: o.rnd } });
  if (o.type === "trail") return send({ type: "trailingStop", asset: m.id, isBuy: o.buy, sz: wire(o.sz), reduceOnly: o.ro, retracement: { pct: wire(o.gap) + "%" }, activationPx: o.act ? wire(o.act) : null });
  if (o.type === "scale") return send({ type: "order", orders: o.orders.map(x => mk1(m, o.buy, x.p, x.s, o.ro, lim1("Gtc"))), grouping: "na" });
  if (o.trig) { const k = o.type[0] === "s" ? "sl" : "tp"; return send({ type: "order", orders: [o.px ? mk1(m, o.buy, o.px, o.sz, o.ro, trg1(m, o.trig, k, false)) : trigMkt(m, o.buy, o.sz, o.ro, o.trig, k)], grouping: "na" }) }
  if (o.type === "market") await freshMid(m);
  const orders = [o.type === "market" ? mk1(m, o.buy, slipPx(m, o.buy), o.sz, o.ro, lim1("Ioc")) : mk1(m, o.buy, o.px, o.sz, o.ro, lim1(o.tif))];
  if (o.tp) orders.push(trigMkt(m, !o.buy, o.sz, true, o.tp, "tp")); if (o.sl) orders.push(trigMkt(m, !o.buy, o.sz, true, o.sl, "sl"));
  return send({ type: "order", orders, grouping: orders.length > 1 ? "normalTpsl" : "na" });
}
function explain(r) {
  if (r?.status !== "ok") return { ok: false, text: "Refusé par Hyperliquid : " + (typeof r?.response === "string" ? r.response : JSON.stringify(r?.response)) };
  const d = r.response?.data, st = d?.statuses || (d?.status ? [d.status] : d?.oid ? ["waitingForTrigger"] : []), t = st.map(s => s?.filled ? `Exécuté : ${nfs(+s.filled.totalSz)} à ${pn(+s.filled.avgPx)} en moyenne` : s?.resting ? "Ordre placé dans le carnet" : s?.running ? "TWAP lancé" : s?.error ? "Refusé : " + s.error
    : s === "waitingForFill" ? "TP/SL posé, actif dès l'exécution" : s === "waitingForTrigger" ? "En attente de déclenchement" : s === "success" ? "Annulé" : typeof s === "string" ? s : JSON.stringify(s));
  const bad = st.filter(s => s?.error).length;
  if (st.length > 3 && !bad) return { ok: true, text: st.every(s => s?.filled) ? `${st.length} ordres exécutés.` : st.every(s => s === "success") ? `${st.length} ordres annulés.` : `${st.length} ordres placés.` };
  return { ok: !bad, text: [...new Set(t)].join(". ") + (bad && bad < st.length ? `. ${st.length - bad} sur ${st.length} acceptés.` : "") || "Fait." };
}
function liqEst(m, dir, sz, ref, lev, cross) {   // formule publiée par Hyperliquid, premier palier de marge ; null si elle ne peut pas être estimée
  const mm = 1 / (2 * m.max), p = posOf(m.name); if (!(sz > 0) || m.spot || (p && (p.iso || !cross))) return null;
  const S0 = p?.sz || 0, S = S0 + dir * sz, d = Math.sign(S), n = Math.abs(S) * ref; if (n < 1) return 0;
  const s = me.sum[dexOf(m.name)], free = !cross ? n / lev : me.aam ? me.aam.get(m.col) ?? 0 : standard() && s ? s.cv - s.mm : null; if (free === null) return null;
  return Math.max(0, ref - d * (free - (cross ? n - Math.abs(S0) * ref : n) * mm) / Math.abs(S) / (1 - mm * d));
}

// ---------- formats ----------
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const nf = (x, d) => x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const nfq = x => x.toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(x) >= 1000 ? 2 : 6 });
const nfs = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
const usd = x => { const a = Math.abs(x), s = x < 0 ? "−" : ""; return s + (a >= 999.5e6 ? nf(a / 1e9, 2) + " Md$" : a >= 999500 ? nf(a / 1e6, a < 99.95e6 ? 1 : 0) + " M$" : a >= 1e3 ? nf(a / 1e3, 0) + " k$" : nf(a, 0) + " $") };
const money = x => (x < 0 ? "−" : "") + nf(Math.abs(x), Math.abs(x) < 1e5 ? 2 : 0) + " $";
const sgn = x => (x > 0 ? "+" : "") + usd(x), sgm = x => (x > 0 ? "+" : "") + money(x), cls = x => x < 0 ? "short" : "long";
const pn = x => x == null ? "–" : x.toLocaleString("fr-FR", { maximumSignificantDigits: Math.abs(x) >= 1e4 ? 7 : 5 }), px = x => x == null ? "aucune" : pn(x) + " $";
const decOf = (m, p = m.mid) => Math.max(0, Math.min(pxDec(m.d, m.spot), 4 - Math.floor(Math.log10(p || 1)))), pf = (x, m) => m && x ? nf(x, decOf(m)) : pn(x);
const pct = (x, d = 2) => (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x), d) + " %";
const raw = x => String(x).includes("e") ? x.toFixed(8).replace(/0+$/, "") : String(x);   // pour remplir un champ
const hm = t => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const hms = t => new Date(t).toLocaleTimeString("fr-FR");
const dhm = t => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const side = d => d > 0 ? "long" : "short";
const short = a => a.slice(0, 6) + "…" + a.slice(-4);
const BY_WR = new Set(["#20"]);   // ces traders sont nommés par leur seul win rate (« 33 % ») au lieu de leur numéro, ici et dans les notifications (tools/alerts.py)
const byWr = t => BY_WR.has(t.id) && !names[t.id] && !!statOf(t);
const name = t => names[t.id] || (byWr(t) ? wrOf(statOf(t)) + " %" : t.id.startsWith("#") ? "Trader " + t.id : t.mine ? short(t.accts[0]) : t.id);
const coin = c => c.includes(":") ? c.split(":")[1] : dexOf(c) === "spot" ? market(c)?.label || c : c;
const pair = m => coin(m.name) + (m.spot ? "/" : "-") + quote(m), tagOf = m => m.spot ? "Spot" : m.max + "x";
const plur = (n, w) => n + " " + w + (n > 1 ? "s" : "");

function book(t) {
  const ps = t.accts.flatMap(a => Object.entries(pos).filter(([k]) => k.startsWith(a + "|")).flatMap(([, l]) => l.map(p => ({ ...p, a })))).sort((x, y) => y.v - x.v);
  const L = ps.filter(p => p.sz > 0).reduce((s, p) => s + p.v, 0), S = ps.filter(p => p.sz < 0).reduce((s, p) => s + p.v, 0);
  return { t, ps, L, S, u: ps.reduce((s, p) => s + p.u, 0) };
}

// ---------- écrans ----------
const $ = i => document.getElementById(i), seg = (id, cur, o, c = "") => `<div class="seg ${c}" id="${id}">${o.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join("")}</div>`;
const tabs = (id, cur, o) => `<div class="tabs" id="${id}">${o.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join("")}</div>`;
const route = () => location.hash.slice(1) || "ordre", ownRoutes = ["compte", "ordre", "choix", "reglages"];
const kv = l => l.filter(Boolean).map(([a, b, c = ""]) => `<div class="kv"><span>${a}</span><b class="${c}">${b}</b></div>`).join("");
const DIR = { "Open Long": "Ouvre long", "Open Short": "Ouvre short", "Close Long": "Clôture long", "Close Short": "Clôture short", "Long > Short": "Retourne en short", "Short > Long": "Retourne en long", Buy: "Achat", Sell: "Vente" };
const posCard = (p, more = "", acct = "") => `<div class="row"><div class="l1"><b>${esc(coin(p.c))} <span class="${cls(p.sz)}">${side(p.sz)}</span> ${esc(p.lev ?? "?")}x</b><span>${usd(p.v)}</span></div>
  <dl><div><dt>Entrée</dt><dd>${px(p.e)}</dd></div><div><dt>Prix actuel</dt><dd>${px(p.v / Math.abs(p.sz))}</dd></div><div><dt>PnL latent</dt><dd class="${cls(p.u)}">${sgn(p.u)}</dd></div><div><dt>Liquidation</dt><dd>${px(p.liq)}</dd></div>${acct}</dl>${more}</div>`;

// --- écran Trade ---
let ptab = "chart", atab = "pos";
const ICO = { down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>', star: '<svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>', gear: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>', big: '<svg viewBox="0 0 24 24"><path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/></svg>' };
const vTrade = () => `<div id="thead"></div><div id="tquick"></div><div id="ppanel"></div><div class="tgrid"><div id="tform"></div><div id="tbook"></div></div><div id="acct"></div>`;
function paintTrade(all) {
  const f = $("tform"), typing = f.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
  paintHeadBox(); paintQuick(); paintPanel(); if (all || !typing) f.innerHTML = vForm(); paintBook(); paintTape(); paintAcct(); calc();
}
function paintHeadBox() {
  const m = market(ticket.coin), e = $("thead"); if (!e) return;
  if (!m) { e.innerHTML = `<div class="th"><button class="pair" id="pick"><b>${esc(coin(ticket.coin))}</b>${ICO.down}</button></div><p class="empty">${mkErr ? "" : "Lecture du marché…"}</p>`; return }
  e.innerHTML = `<div class="th"><button class="pair" id="pick" aria-label="Changer de marché, actuel ${esc(pair(m))}"><b>${esc(pair(m))}</b><i class="lv">${tagOf(m)}</i>${dexOf(m.name) && !m.spot ? `<i class="lv dx">${esc(dexOf(m.name))}</i>` : ""}${ICO.down}</button>
  <div class="hp"><b id="mid"></b><span id="chg"></span></div><button class="ib ${favs.includes(m.name) ? "on" : ""}" id="fav" aria-label="Favori" aria-pressed="${favs.includes(m.name)}">${ICO.star}</button></div>
  <div class="stats" id="stats">${(m.spot ? [["mark", "Prix"], ["vol", "Volume 24 h"], ["net", "Flux"]] : [["mark", "Mark"], ["oracle", "Oracle"], ["vol", "Volume 24 h"], ["oi", "Open interest"], ["fund", "Funding / prochain"], ["net", "Flux"]]).map(([k, l]) => `<div><span>${l}</span><b id="st-${k}"></b></div>`).join("")}</div>`;
  paintHead();
}
function paintHead() {
  const m = market(ticket.coin); if (!m || !$("mid")) return;
  const c = m.prev ? (m.mid / m.prev - 1) * 100 : 0, set = (i, t, k) => { const e = $(i); if (e) { if (e.textContent !== t) e.textContent = t; if (k !== undefined) e.className = k } }, s = 3600 - Math.floor(Date.now() / 1000) % 3600;
  set("mid", pf(m.mid, m), cls(c)); set("chg", pct(c), cls(c)); set("st-mark", pf(m.mark, m)); set("st-oracle", pf(m.oracle, m)); set("st-vol", usd(m.vol)); set("st-oi", usd(m.oi * m.mark));
  set("st-fund", pct(m.fund * 100, 4) + "  " + String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"), cls(m.fund)); set("st-net", live.ok() ? "en direct" : "reconnexion…", live.ok() ? "long" : "short");
  calc();
}
function paintPanel() {
  const e = $("ppanel"), key_ = ptab + iv + ema + tall; if (!e || !market(ticket.coin)) return; if (e.dataset.k === key_) { if (ptab === "chart") { mountChart(); marks() } return } e.dataset.k = key_;
  e.innerHTML = tabs("ptab", ptab, [["chart", "Graphique"], ["book", "Carnet"], ["tape", "Trades"]]) + (ptab === "chart"
    ? `<div class="tabs iv" id="iv">${Object.keys(IV).map(k => `<button type="button" data-v="${k}" aria-pressed="${k === iv}">${IVN[k] || k.replace("m", " min")}</button>`).join("")}</div><div class="ctools"><span id="ohlc"></span><button id="emab" aria-pressed="${ema}">EMA</button><button id="tallb" aria-label="${tall ? "Réduire" : "Agrandir"} le graphique">${ICO.big}</button></div><div id="chart" class="${tall ? "tall" : ""}"><p id="cnote"></p></div>`
    : ptab === "book" ? `<div class="bk deep" id="deep"></div>` : `<div class="bk" id="tape"></div>`);
  if (ptab === "chart") { drawChart(false); const a = e.querySelector("#iv [aria-pressed=true]"); if (a) a.parentElement.scrollLeft = a.offsetLeft - 120 } else { paintBook(); paintTape() }
}
function drawBook(el, n, deep) {
  const m = market(ticket.coin); if (!el || !m) return; const G = groups(m), g = G[grp] || G[0], d = Math.max(0, Math.min(pxDec(m.d, m.spot), -Math.floor(Math.log10(g.t) + 1e-9))), usdU = ticket.unit !== "coin";
  if (el.dataset.k !== n + "|" + m.name + usdU + grp) {
    el.dataset.k = n + "|" + m.name + usdU + grp; const row = s => `<div class="br ${s}"><i></i><span></span><span></span>${deep ? "<span></span>" : ""}</div>`;
    el.innerHTML = `<div class="bh"><span>Prix</span><span>Taille</span>${deep ? "<span>Total</span>" : ""}</div>${row("a").repeat(n)}<div class="bs"><b></b><span></span></div>${row("b").repeat(n)}<div class="bf"><button class="grpb">${nfs(g.t)}${ICO.down}</button><button class="unitb">${esc(usdU ? quote(m) : coin(m.name))}</button></div>`;
  }
  const ok = book2.coin === m.name, A = ok ? book2.a.slice(0, n) : [], B = ok ? book2.b.slice(0, n) : [], cum = l => { let s = 0; return l.map(x => s += x[1]) }, ca = cum(A), cb = cum(B), mx = Math.max(ca.at(-1) || 0, cb.at(-1) || 0) || 1;
  const f = (s, p) => usdU ? (s * p >= 1e6 ? nf(s * p / 1e6, 2) + " M" : nf(s * p, 0)) : s >= 1e4 ? nf(s, 0) : nf(s, Math.min(m.d, s >= 100 ? 2 : 5)), rs = el.querySelectorAll(".br");
  const put = (r, x, c) => { const k = r.children; k[0].style.width = x ? 100 * c / mx + "%" : 0; k[1].textContent = x ? nf(x[0], d) : ""; k[2].textContent = x ? f(x[1], x[0]) : ""; if (k[3]) k[3].textContent = x ? f(c, x[0]) : ""; r.dataset.px = x ? x[0] : "" };
  for (let i = 0; i < n; i++) { put(rs[n - 1 - i], A[i], ca[i]); put(rs[n + i], B[i], cb[i]) }
  const s = el.querySelector(".bs").children, up = m.mid >= (el._m || 0); el._m = m.mid; s[0].textContent = pf(m.mid, m); s[0].className = up ? "long" : "short"; s[1].textContent = A[0] && B[0] ? "écart " + nf((A[0][0] - B[0][0]) / A[0][0] * 100, 3) + " %" : ok ? "" : "lecture…";
}
function paintBook() {
  if (route() !== "ordre") return; const f = $("tform"), e = $("tbook"); if (!f || !e || !market(ticket.coin)) return;
  const b = e.firstElementChild || e.appendChild(Object.assign(document.createElement("div"), { className: "bk" })), h = f.offsetHeight; drawBook(b, Math.max(6, Math.min(15, Math.floor((h - 118) / 44))), false); drawBook($("deep"), 11, true);
}
function paintTape() { const e = $("tape"), m = market(ticket.coin); if (e && m) e.innerHTML = `<div class="bh"><span>Prix</span><span>Taille</span><span>Heure</span></div>` + (tape.l.slice(0, 22).map(x => `<div class="br3"><span class="${x.b ? "long" : "short"}">${pf(x.p, m)}</span><span>${nf(x.s, Math.min(m.d, 5))}</span><span class="mut">${hms(x.t)}</span></div>`).join("") || `<p class="empty">Lecture des trades…</p>`) }

const fld = (id, label, v, ph = "", end = "") => `<div class="f"><label for="${id}">${label}</label><input id="${id}" inputmode="decimal" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off">${end}</div>`;
const chk = (id, label, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? " checked" : ""}>${label}</label>`;
// --- ordres en un geste : un appui maintenu sur Long ou Short envoie un ordre au marché du montant choisi, sans écran de vérification ---
const HOLD = 600, qAmt = () => quick.amts[Math.min(quick.sel, quick.amts.length - 1)];
function vQuick() {
  const m = market(ticket.coin); if (!quick.on || !key || !quick.amts.length || !m || m.spot || m.off) return "";
  const a = qAmt(), lev = aad?.coin === m.name ? `Levier ${aad.lev}x ${aad.cross ? "croisé" : "isolé"}` : "Levier déjà réglé sur ce marché";
  return `<div class="qk">${quick.amts.length > 1 ? seg("qamt", String(Math.min(quick.sel, quick.amts.length - 1)), quick.amts.map((x, i) => [String(i), usd(x)])) : ""}
  <div class="two"><button class="act long qb" data-q="1"><i></i><span>Long ${usd(a)}</span></button><button class="act short qb" data-q="-1"><i></i><span>Short ${usd(a)}</span></button></div>
  <p class="mut">Maintiens appuyé : ordre au marché sur ${esc(coin(m.name))}, envoyé sans vérification. ${lev}, glissement max. ${slipTxt()}${cfg.testnet ? ", testnet" : ""}.</p>
  <p class="qr ${qMsg.ok ? "long" : "short"}" id="qres" role="status"${qMsg.text ? "" : " hidden"}>${esc(qMsg.text)}</p></div>`;
}
function paintQuick() { const e = $("tquick"); if (!e || qHold) return; const h = vQuick(); if (e._h !== h) { e.innerHTML = h; e._h = h } }
function qSay(text, ok) { qMsg = { text, ok }; paintQuick() }
function qStop(hint) { if (!qHold) return; clearTimeout(qHold.tm); qHold.b.classList.remove("hold"); qHold = null; if (hint) qSay("Rien n'a été envoyé. Maintiens le bouton appuyé jusqu'au bout pour envoyer.", false) }
async function qFire() {
  const dir = +qHold.b.dataset.q, c = qHold.coin; qStop();
  const m = market(ticket.coin), a = qAmt(); if (!m || m.name !== c || m.spot || !key || !quick.on || !(a > 0) || busy || qBusy || locked) return;
  qBusy = true; qSay("Envoi…", true); let res;
  try {
    if (!(m.mid > 0)) await freshMid(m);
    const sz = roundSz(a / m.mid, m.d); if (!(sz > 0)) throw stop("Montant trop petit pour ce marché : rien n'a été envoyé.");
    res = explain(await sendOrder({ m, buy: dir > 0, type: "market", sz, ro: false, keepLev: true }));
  } catch (e) { res = { ok: false, text: e.sent === false ? e.message : "Pas de réponse d'Hyperliquid. L'ordre est peut-être passé : vérifie tes positions avant de recommencer." } }
  qBusy = false; qT = Date.now(); qSay(`${dir > 0 ? "Long" : "Short"} ${usd(a)} ${coin(m.name)}. ${res.text}`, res.ok); if (!res.ok) aad = null; loadMe(true); loadAad();
}
function vForm() {
  const m = market(ticket.coin), t = ticket; if (!m) return ""; const pro = !["market", "limit"].includes(t.type), buy = t.side > 0, midb = '<button class="mb" data-fill="mid">Mid</button>';
  return `${m.spot ? "" : `<div class="two"><button class="chip" id="levb">${m.iso || !t.cross ? "Isolée" : "Croisée"}</button><button class="chip" id="levb2">${levOf(m)}x</button></div>`}
  <div class="tabs ot" id="otype"><button data-v="market" aria-pressed="${t.type === "market"}">Marché</button><button data-v="limit" aria-pressed="${t.type === "limit"}">Limite</button><button id="pro" aria-pressed="${pro}">${pro ? TYPES[t.type] : "Pro"}${ICO.down}</button></div>
  ${seg("side", String(t.side), m.spot ? [["1", "Acheter"], ["-1", "Vendre"]] : [["1", "Long"], ["-1", "Short"]], "bs2")}
  ${kv([["Disponible", '<i id="avail">–</i>'], m.spot ? null : ["Position", '<i id="mypos">–</i>']])}
  ${t.src ? `<p class="note">${esc(t.src)}</p>` : ""}
  ${needTrig() ? fld("trig", "Déclench.", t.trig, "Prix mark") : ""}${needPx() ? fld("lpx", "Prix", t.px, raw(rp(m.mid, m)), midb) : ""}
  ${t.type === "scale" ? fld("s0", "Début", t.s0, "Prix") + fld("s1", "Fin", t.s1, "Prix") + `<div class="two">${fld("scn", "Ordres", t.n)}${fld("skew", "Rapport", t.skew)}</div>` : ""}
  ${t.type === "trail" ? fld("gap", "Écart", t.gap, "1", '<span class="un">%</span>') + fld("actp", "Activation", t.act, "facultatif") : ""}
  ${fld("size", "Taille", t.size, "0", `<button class="mb" id="unit">${esc(t.unit === "coin" ? coin(m.name) : quote(m))}</button>`)}
  <div class="sl"><input type="range" id="pct" min="0" max="100" step="1" value="${t.pct}" aria-label="Part du disponible"><b id="pctv">${t.pct} %</b></div>
  ${t.type === "twap" ? fld("tmin", "Durée", t.min, "", '<span class="un">min</span>') + chk("rnd", "Taille aléatoire", t.rnd) : ""}
  ${m.spot ? "" : chk("ro", "Réduction seule", t.ro)}
  ${!m.spot && !pro && !t.ro ? chk("tpslb", "TP / SL", t.tpsl) + (t.tpsl ? fld("tp", "TP", t.tp, "Prix", '<span class="un long" id="tpp"></span>') + fld("sl", "SL", t.sl, "Prix", '<span class="un short" id="slp"></span>') : "") : ""}
  ${t.type === "limit" ? `<div class="f"><label for="tif">Durée</label><select id="tif">${[["Gtc", "GTC"], ["Ioc", "IOC"], ["Alo", "Post only"]].map(([v, l]) => `<option value="${v}"${v === t.tif ? " selected" : ""}>${l}</option>`).join("")}</select></div>` : ""}
  <p class="short er" id="oerr" role="alert" hidden></p>
  ${key ? `<button class="act ${buy ? "long" : "short"}" id="review">${m.spot ? (buy ? "Acheter " : "Vendre ") + esc(coin(m.name)) : buy ? "Acheter / Long" : "Vendre / Short"}</button>` : `<a class="act" href="#reglages">${cfg.addr ? "Ajouter ma clé API" : "Connecter mon compte"}</a>`}
  <div class="inf">${kv([m.spot ? null : ["Liquidation", '<i id="c-liq">–</i>'], ["Valeur", '<i id="c-val">–</i>'], m.spot ? null : ["Marge", '<i id="c-mar">–</i>'], t.type === "market" ? ["Glissement max.", slipTxt()] : null, me.fees && !dexOf(m.name) ? ["Frais", nf(me.fees.t * 100, 3) + " / " + nf(me.fees.m * 100, 3) + " %"] : null])}</div>`;
}
function calc() {   // chiffres du ticket, sans toucher aux champs
  const m = market(ticket.coin); if (!m || route() !== "ordre" || !$("c-val")) return; const t = ticket, ref = refPx(m), sz = sizeOf(m, ref), n = sz * ref, lev = levOf(m), set = (i, x) => { const e = $(i); if (e && e.textContent !== x) e.textContent = x };
  const p = posOf(m.name), av = m.spot ? (t.side > 0 ? nf(bal(m.quote), 2) + " " + m.quote : nfs(bal(m.base)) + " " + m.base) : aad?.coin === m.name ? nf(aad.avail[t.side > 0 ? 0 : 1], 2) : "–";
  set("avail", cfg.addr ? av : "–"); set("mypos", p ? nfs(p.sz) : "0"); if (p && $("mypos")) $("mypos").className = cls(p.sz);
  set("c-val", n ? money(n) : "–"); set("c-mar", n && !t.ro ? money(n / lev) : "–");
  const q = n && cfg.addr && me.t ? liqEst(m, t.side, sz, ref, lev, m.iso ? false : t.cross) : null; set("c-liq", q === null ? "–" : q === 0 ? "aucune" : "≈ " + pf(rp(q, m), m));
  const g = x => x ? pct((x / ref - 1) * t.side * lev * 100, 0) : ""; set("tpp", g(num(t.tp))); set("slp", g(num(t.sl)));
}
function fromPct() {
  const m = market(ticket.coin), ref = refPx(m), x = maxNtl(m, ref) * ticket.pct / 100, v = ticket.unit === "coin" ? roundSz(x / ref, m.d) : Math.floor(x * 100) / 100;
  ticket.size = v > 0 ? raw(v) : ""; $("size").value = ticket.size; $("pctv").textContent = ticket.pct + " %"; calc();
}
function toPct() { const m = market(ticket.coin), ref = refPx(m), M = maxNtl(m, ref); ticket.pct = M > 0 ? Math.min(100, Math.round(num(ticket.size) * (ticket.unit === "coin" ? ref : 1) / M * 100)) : 0; if ($("pct")) { $("pct").value = ticket.pct; $("pctv").textContent = ticket.pct + " %" } }

// --- positions, ordres et historiques, sous le ticket et dans Compte ---
const tpslOf = p => { const l = me.orders.filter(o => o.coin === p.c && o.isTrigger && (o.reduceOnly || o.isPositionTpsl) && (o.side === "A") === p.sz > 0); return { tp: l.filter(o => /^Take/.test(o.orderType)), sl: l.filter(o => /^Stop/.test(o.orderType)) } };
const liveU = p => { const m = p.c === ticket.coin && live.ok() && market(p.c); return m?.mark ? { u: p.sz * (m.mark - p.e), k: m.mark, v: Math.abs(p.sz) * m.mark } : { u: p.u, k: p.v / Math.abs(p.sz), v: p.v } };
function vPos(p) {
  const { u, k, v } = liveU(p), m = market(p.c), c = esc(p.c), { tp, sl } = tpslOf(p), f = o => o.length ? pf(+o[0].triggerPx, m) : "–";
  return `<div class="pc ${cls(p.sz)}b"><div class="l1"><button class="pn" data-trade="${c}"><b>${esc(coin(p.c))}</b> <span class="${cls(p.sz)}">${side(p.sz)} ${esc(p.lev ?? "?")}x</span>${dexOf(p.c) ? ` <i class="lv dx">${esc(dexOf(p.c))}</i>` : ""}</button><span class="${cls(u)}"><b>${sgm(u)}</b> <small>${pct(p.mu ? u / (p.e * Math.abs(p.sz) / p.lev) * 100 : 0, 1)}</small></span></div>
  <dl><div><dt>Taille</dt><dd>${nfs(Math.abs(p.sz))}</dd></div><div><dt>Valeur</dt><dd>${money(v)}</dd></div><div><dt>Marge${p.iso ? " isolée" : ""}</dt><dd>${money(p.mu)}${p.iso && key ? ` <button class="tx" data-margin="${c}">modifier</button>` : ""}</dd></div>
  <div><dt>Entrée</dt><dd>${pf(p.e, m)}</dd></div><div><dt>Mark</dt><dd>${pf(k, m)}</dd></div><div><dt>Liquidation</dt><dd class="warn">${p.liq ? pf(p.liq, m) : "–"}</dd></div>
  <div><dt>TP / SL</dt><dd>${f(tp)} / ${f(sl)}</dd></div><div><dt>Funding</dt><dd class="${cls(p.fund)}">${sgm(p.fund)}</dd></div></dl>
  ${key ? `<div class="pb"><button data-tpsl="${c}">TP/SL</button><button data-close="${c}" data-k="limit">Limite</button><button data-close="${c}" data-k="market">Marché</button><button data-rev="${c}">Inverser</button></div>` : ""}</div>`;
}
const OT = { Limit: "Limite", Market: "Marché", "Stop Market": "Stop marché", "Stop Limit": "Stop limite", "Take Profit Market": "Take marché", "Take Profit Limit": "Take limite", "Trailing Stop Market": "Stop suiveur" }, OS = { open: "Ouvert", filled: "Exécuté", canceled: "Annulé", triggered: "Déclenché", rejected: "Refusé", marginCanceled: "Annulé (marge)", reduceOnlyCanceled: "Annulé (réduction seule)", siblingFilledCanceled: "Annulé (TP/SL lié)", selfTradeCanceled: "Annulé" };
const line = (a, b, c, d) => `<div class="hr"><div><b>${a}</b><span>${b}</span></div><div><span class="${c}</span><span class="mut">${d}</span></div></div>`;
function vAcct() {
  if (!cfg.addr) return `<p class="empty">Ajoute l'adresse de ton compte pour voir tes positions, tes ordres et tes soldes.</p><a class="ghost" href="#reglages">Connecter mon compte</a>`;
  if (!me.t) return `<p class="empty">Lecture de ton compte…</p>`; const none = t => `<p class="empty">${t}</p>`, ps = myPos();
  if (atab === "pos") return (key && ps.length > 1 ? `<button class="tx r" id="closeall">Tout clôturer</button>` : "") + (ps.map(vPos).join("") || none("Aucune position ouverte."));
  if (atab === "ord") return (key && me.orders.length > 1 ? `<button class="tx r" id="cancelall">Tout annuler</button>` : "") + (me.orders.map(o => { const m = market(o.coin), b = o.side === "B", all = o.isPositionTpsl && !+o.sz;
    return `<div class="pc ${b ? "long" : "short"}b"><div class="l1"><button class="pn" data-trade="${esc(o.coin)}"><b>${esc(coin(o.coin))}</b> <span class="${b ? "long" : "short"}">${b ? "achat" : "vente"}</span></button><span>${esc(OT[o.orderType] || o.orderType || "Limite")}${o.reduceOnly ? " · réduction" : ""}</span></div>
    <dl><div><dt>Taille</dt><dd>${all ? "position entière" : nfs(+o.sz) + (+o.origSz > +o.sz ? " / " + nfs(+o.origSz) : "")}</dd></div><div><dt>${o.isTrigger ? "Déclenchement" : "Prix"}</dt><dd>${/^Trail/.test(o.orderType) ? "suit le prix" : pf(+(o.isTrigger ? o.triggerPx : o.limitPx), m)}</dd></div><div><dt>Placé</dt><dd>${dhm(o.timestamp)}</dd></div></dl>
    ${key ? `<div class="pb">${/^Trail/.test(o.orderType) ? "" : `<button data-edit="${esc(o.oid)}">Modifier</button>`}<button data-cancel="${esc(o.oid)}" data-c="${esc(o.coin)}">Annuler</button></div>` : ""}</div>` }).join("") || none("Aucun ordre en attente."));
  if (atab === "bal") { const s = me.aam && !standard() ? [] : Object.entries(me.sum).filter(([, x]) => x.v || x.m); return s.map(([d, x]) => line(`Perps${d ? " " + esc(d) : ""}`, "valeur du compte", `">${money(x.v)}`, `retirable ${money(x.w)}`)).join("") + me.bal.filter(b => +b.total > 0).map(b => line(esc(b.coin), "au comptant", `">${nfq(+b.total)}`, `disponible ${nfq(Math.max(0, +b.total - +b.hold))}`)).join("") || none("Aucun solde.") }
  if (atab === "twap") return Object.values(me.twaps).flat().map(([id, t]) => { const x = +t.executedSz / +t.sz * 100 || 0; return `<div class="pc ${t.side === "B" ? "long" : "short"}b"><div class="l1"><b>${esc(coin(t.coin))} <span class="${t.side === "B" ? "long" : "short"}">${t.side === "B" ? "achat" : "vente"}</span></b><span>${nf(x, 0)} % exécuté</span></div><div class="bar"><i style="width:${Math.min(100, x)}%"></i></div><dl><div><dt>Taille</dt><dd>${nfs(+t.executedSz)} / ${nfs(+t.sz)}</dd></div><div><dt>Prix moyen</dt><dd>${+t.executedSz ? pn(+t.executedNtl / +t.executedSz) : "–"}</dd></div><div><dt>Durée</dt><dd>${t.minutes} min</dd></div></dl>${key ? `<div class="pb"><button data-twap="${esc(id)}" data-c="${esc(t.coin)}">Arrêter</button></div>` : ""}</div>` }).join("") || none("Aucun TWAP en cours.");
  if (atab === "fills") return (me.fills || []).map(f => line(`${esc(coin(f.coin))} <i class="${f.side === "B" ? "long" : "short"}">${esc(DIR[f.dir] || f.dir)}</i>`, `${nfs(+f.sz)} à ${pn(+f.px)} · ${dhm(f.time)}`, `${Math.abs(+f.closedPnl) >= .01 ? cls(+f.closedPnl) + `">${sgm(+f.closedPnl)}` : `">${money(f.sz * f.px)}`}`, `frais ${nf(+f.fee || 0, 2)}`)).join("") || none("Aucune exécution récente.");
  const x = me[atab]; if (!x) return none("Lecture…");
  if (atab === "funding") return x.map(f => line(esc(coin(f.c)), `${dhm(f.t)} · taux ${pct(f.r * 100, 4)}`, `${cls(f.v)}">${sgm(f.v)}`, `${nfs(f.sz)}`)).join("") || none("Aucun paiement de funding sur 14 jours.");
  return x.map(({ order: o, status: s, statusTimestamp: t }) => line(`${esc(coin(o.coin))} <i class="${o.side === "B" ? "long" : "short"}">${o.side === "B" ? "achat" : "vente"}</i>`, `${esc(OT[o.orderType] || o.orderType)} ${nfs(+o.origSz)} à ${pn(+(o.isTrigger ? o.triggerPx : o.limitPx))}`, `">${esc(OS[s] || s)}`, dhm(t))).join("") || none("Aucun ordre récent.");
}
function paintAcct() {
  const e = $("acct"); if (!e) return; const n = (l, k) => l + (k ? ` <em>${k}</em>` : ""), T = [["pos", n("Positions", myPos().length)], ["ord", n("Ordres", me.orders.length)], ["bal", "Soldes"], ["twap", n("TWAP", Object.values(me.twaps).flat().length)], ["fills", "Exécutions"], ["funding", "Funding"], ["hist", "Historique"]];
  const sx = $("atab")?.scrollLeft || 0; e.innerHTML = tabs("atab", atab, T) + `<div class="ab">${vAcct()}</div>`; $("atab").scrollLeft = sx; if (route() === "ordre") marks();
}

// --- écran Compte ---
let sparkN = 0, scrubW = null; const sparks = new Map();   // courbes affichées : valeurs et dates, pour la lecture au doigt
function spark(c, label, t) {
  const lo = Math.min(0, ...c), hi = Math.max(0, ...c), y = v => 104 - 98 * (v - lo) / (hi - lo || 1), e = c.at(-1), id = ++sparkN;
  sparks.set(id, { c, t, lo, hi }); if (sparks.size > 8) sparks.delete(sparks.keys().next().value);
  return `<div class="spw" data-sp="${id}"><svg class="sp" viewBox="0 0 320 110" preserveAspectRatio="none" role="img" aria-label="${label}"><line x1="0" x2="320" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)" vector-effect="non-scaling-stroke"/><path d="M${c.map((v, i) => (i * 320 / (c.length - 1)).toFixed(1) + " " + y(v).toFixed(1)).join("L")}" fill="none" stroke="var(--${e < 0 ? "short" : "long"})" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><i class="spl" hidden></i><i class="spd" hidden></i><b class="spt" hidden></b></div>`;
}
function scrubAt(w, x) {
  const k = sparks.get(+w.dataset.sp); if (!k) return; const b = w.getBoundingClientRect(), n = k.c.length, i = Math.max(0, Math.min(n - 1, Math.round((x - b.left) / b.width * (n - 1)))), v = k.c[i], px = i / (n - 1) * 100;
  const [l, d, t] = w.querySelectorAll(".spl,.spd,.spt"), T = k.t?.[i], long = k.t && k.t.at(-1) - k.t[0] > 45 * DAY;
  l.style.left = d.style.left = px + "%"; d.style.top = (104 - 98 * (v - k.lo) / (k.hi - k.lo || 1)) / 110 * 100 + "%"; d.className = "spd " + cls(v);
  t.textContent = sgm(v) + (T ? " · " + (long ? new Date(T).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : dhm(T)) : ""); t.style.left = Math.max(0, Math.min(100, px)) + "%"; t.style.transform = `translateX(-${Math.max(0, Math.min(100, px))}%)`;
  l.hidden = d.hidden = t.hidden = false;
}
function scrubEnd() { if (!scrubW) return; scrubW.querySelectorAll(".spl,.spd,.spt").forEach(x => x.hidden = true); scrubW = null }
function vAccount() {
  if (!cfg.addr) return `<h1>Ton compte</h1><p class="mut">Entre l'adresse de ton compte Hyperliquid pour voir ton solde, tes positions et tes ordres.</p><a class="act" href="#reglages">Connecter mon compte</a>`;
  const S = Object.values(me.sum), sum = k => S.reduce((s, x) => s + x[k], 0), U = myPos().reduce((s, p) => s + liveU(p).u, 0), M = sum("m"), n = sum("n"), T = me.total >= 0 ? me.total : sum("v") + bal("USDC"), P = me.port?.[period], c = P?.pnlHistory?.map(x => +x[1]) || [];
  return `<div class="ah"><div><span class="mut">Valeur totale</span><h1 class="big">${me.t ? money(T) : "…"}</h1><span class="mut">${short(cfg.addr)}</span></div><a class="ib" href="#reglages" aria-label="Réglages">${ICO.gear}</a></div>
  <div class="card"><div class="l1"><span class="mut">PnL</span><b class="${cls(c.at(-1) || 0)}">${c.length ? sgm(c.at(-1)) : "–"}</b></div>${c.length > 1 ? spark(c, "Évolution du PnL de ton compte", P.pnlHistory.map(x => x[0])) : ""}${seg("period", period, [["day", "24 h"], ["week", "7 j"], ["month", "30 j"], ["allTime", "Total"]])}</div>
  <div class="card">${kv([["PnL latent", sgm(U), cls(U)], ["Marge utilisée", money(M)], ["Exposition", money(n)], ["Levier du compte", T > 0 ? nf(n / T, 2) + "x" : "–"], ["Marge de maintenance", money(sum("mm"))], ["Volume sur la période", P ? money(+P.vlm) : "–"], me.fees ? ["Frais taker / maker", nf(me.fees.t * 100, 4) + " / " + nf(me.fees.m * 100, 4) + " %"] : null])}</div>
  <a class="ghost" href="https://app.hyperliquid.xyz/portfolio" target="_blank" rel="noopener">Déposer ou retirer sur le site Hyperliquid</a><p class="mut">Ta clé API ne peut ni déposer ni retirer.</p>
  <div id="acct"></div>`;
}
function vSettings() {
  const ag = me.agents?.find(a => String(a.address).toLowerCase() === keyAddr);
  return `<a class="txt" href="#compte">Retour au compte</a><h1>Réglages</h1>
  <h2>Connexion rapide</h2><p class="mut">Comme sur le site mobile : scanne le QR code affiché par Hyperliquid sur ton ordinateur. L'adresse et la clé sont remplies d'un coup.</p><button class="act" id="qrb">Scanner le QR code</button><p class="mut">Un nouveau QR code remplace le précédent : l'appareil relié avec l'ancien est déconnecté.</p>
  <h2>Compte</h2><p class="mut">Adresse publique de ton compte Hyperliquid. Elle ne donne aucun accès à tes fonds.</p><form id="setaddr"><input id="myaddr" value="${esc(cfg.addr)}" placeholder="Adresse 0x…" aria-label="Adresse de ton compte Hyperliquid" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><p class="short" id="addrerr" role="alert" hidden></p><button class="${cfg.addr ? "ghost" : "act"}">${cfg.addr ? "Changer d'adresse" : "Afficher mon compte"}</button></form>
  <h2>Clé API pour passer des ordres</h2>${key ? `<p>Clé active : ${short(keyAddr)}${ag ? ` (${esc(ag.name || "sans nom")}), valable jusqu'au ${new Date(ag.validUntil).toLocaleDateString("fr-FR")}` : ""}. Elle est enregistrée sur ce téléphone uniquement.</p>
  ${me.agents && !ag ? `<p class="short">Cette clé n'apparaît pas parmi les clés API de ce compte : vérifie que tu as collé la bonne.</p>` : ""}<button class="txt short" id="delkey">Supprimer la clé de ce téléphone</button>`
  : `<p class="mut">Crée une clé sur app.hyperliquid.xyz/API, puis colle ici sa clé privée. Elle ne peut pas retirer de fonds, mais quelqu'un qui la vole peut te faire perdre de l'argent avec des ordres : active le verrou Face ID. Elle reste sur ce téléphone et n'est envoyée nulle part. Ne colle jamais la clé de ton wallet principal.</p>
  <form id="setkey"><input id="apikey" type="password" placeholder="Clé privée de la clé API" aria-label="Clé privée de la clé API" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><p class="short" id="keyerr" role="alert" hidden></p><button class="act">Enregistrer la clé</button></form>`}
  <h2>Verrou Face ID</h2>${lock ? `<p>Verrou actif. ${lock.enc ? "Ta clé API est chiffrée : elle ne se lit qu'après Face ID." : "Cet iPhone ne permet pas de chiffrer la clé : le verrou bloque l'écran, la clé reste enregistrée telle quelle."} L'app se verrouille à chaque ouverture et après 2 minutes en arrière-plan.</p><button class="txt short" id="lockb">Retirer le verrou</button>`
  : `<p class="mut">Face ID à chaque ouverture, et clé API chiffrée sur ce téléphone quand l'iPhone le permet. L'iPhone te proposera d'enregistrer une clé d'accès (passkey) : accepte.</p><button class="act" id="lockb">Activer le verrou Face ID</button>`}${lockErr ? `<p class="short">${esc(lockErr)}</p>` : ""}
  <h2>Glissement maximal des ordres au marché</h2>${seg("slip", String(cfg.slip), [["0.5", "0,5 %"], ["1", "1 %"], ["2", "2 %"], ["5", "5 %"]])}
  <h2>Ordres en un geste</h2><p class="mut">Pour réagir à une news : sur l'écran Trade, deux boutons Long et Short envoient un ordre au marché du montant choisi dès que tu les maintiens appuyés une demi-seconde, sans écran de vérification. Le levier est celui déjà réglé sur le marché, le glissement est le maximum ci-dessus. Relâcher avant la fin n'envoie rien.</p>
  <form id="setquick"><input id="qamts" value="${esc(quick.amts.map(x => x >= 1e6 && x % 1e5 === 0 ? x / 1e6 + "M" : x >= 1e3 && x % 1e3 === 0 ? x / 1e3 + "k" : x).join(" "))}" placeholder="Montants en $, jusqu'à 3 : 100k 500k 2M" aria-label="Montants des ordres en un geste" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><p class="short" id="qerr" role="alert" hidden></p><button class="ghost">Enregistrer les montants</button></form>
  ${seg("quick", quick.on ? "1" : "0", [["0", "Désactivé"], ["1", "Activé"]])}
  <h2>Réseau</h2><p class="mut">Le testnet utilise de l'argent fictif.</p>${seg("net", cfg.testnet ? "test" : "main", [["main", "Mainnet"], ["test", "Testnet"]])}
  <p class="mut" style="margin-top:28px">App personnelle non officielle, sans lien avec Hyperliquid. Graphiques : TradingView Lightweight Charts.</p>`;
}

// --- écran Marchés ---
const CATS = [["fav", "Favoris"], ["tous", "Tous"], ["crypto", "Crypto"], ["stocks", "Actions"], ["indices", "Indices"], ["commodities", "Matières"], ["fx", "Devises"], ["spot", "Spot"]];
const pickRows = () => {
  const q = pickQ.trim().toUpperCase(), all = Object.values(cur().mk).flatMap(x => x.list), cat = m => m.spot ? "spot" : dexOf(m.name) ? cats[m.name] || "autres" : "crypto", key_ = { vol: m => m.vol, chg: m => m.prev ? m.mid / m.prev : 0, fund: m => m.fund || 0, oi: m => (m.oi || 0) * m.mark }[pickSort];
  return all.filter(m => !m.off && (q ? (m.name + " " + (m.label || "")).toUpperCase().includes(q) : pickCat === "fav" ? favs.includes(m.name) : pickCat === "tous" ? !m.spot : cat(m) === pickCat) && (m.vol > 0 || q)).sort((a, b) => key_(b) - key_(a)).slice(0, 80).map(m => {
    const c = m.prev ? (m.mid / m.prev - 1) * 100 : 0;
    return `<div class="mr"><button class="ib ${favs.includes(m.name) ? "on" : ""}" data-fav="${esc(m.name)}" aria-label="Favori ${esc(coin(m.name))}" aria-pressed="${favs.includes(m.name)}">${ICO.star}</button><button class="mm" data-coin="${esc(m.name)}"><span><b>${esc(coin(m.name))}</b> <i class="lv">${tagOf(m)}</i>${dexOf(m.name) && !m.spot ? `<i class="lv dx">${esc(dexOf(m.name))}</i>` : ""}<small>${usd(m.vol)}</small></span><span class="mf"><small>${m.spot ? "" : pct(m.fund * 100, 4)}</small><small>${m.spot ? "" : usd(m.oi * m.mark)}</small></span><span class="mp"><b>${pf(m.mid, m)}</b><small class="${cls(c)}">${pct(c)}</small></span></button></div>`;
  }).join("") || `<p class="empty">${Object.keys(cur().mk).length ? pickCat === "fav" && !q ? "Touche l'étoile d'un marché pour le retrouver ici." : "Aucun marché trouvé." : "Lecture des marchés…"}</p>`;
};
const vPicker = () => `<input id="q" type="search" value="${esc(pickQ)}" placeholder="Rechercher : BTC, NVDA, GOLD…" aria-label="Rechercher un marché" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off">${tabs("cat", pickCat, CATS)}
  <div class="mh" id="msort">${[["vol", "Marché / Volume"], ["fund", "Funding"], ["oi", "OI"], ["chg", "Prix / 24 h"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${v === pickSort}">${l}</button>`).join("")}</div><div id="mklist">${pickRows()}</div>`;
const paintPick = () => { if (route() === "choix" && $("mklist")) $("mklist").innerHTML = pickRows() };
async function openPicker() {
  const c = cur();
  if (Date.now() - store.get("catsT", 0) > DAY) post({ type: "perpCategories" }, 20, true).then(d => { cats = Object.fromEntries(d); store.set("cats", cats); store.set("catsT", Date.now()); paintPick() }, () => {});
  try { for (const d of [...await dexNames(), "spot"]) if (!c.mk[d] || c.mk[d].old) loadMarkets(d).then(paintPick, () => { mkErr = "Certains marchés n'ont pas pu être lus. Touche Actualiser pour réessayer."; stamp() }) } catch { mkErr = "Hyperliquid ne répond pas. Touche Actualiser pour réessayer."; stamp() }
}

const tv = v => seg("tv", v, [["traders", "Par trader"], ["marches", "Par marché"]]);
// sens net d'un trader : long ou short si l'écart entre ses longs et ses shorts dépasse 5 % du total (et 10 k$), neutre sinon. Même règle que la tâche d'alertes.
const dirOf = x => { const g = x.L + x.S, n = x.L - x.S; return g < 1e4 || Math.abs(n) < Math.max(1e4, .05 * g) ? 0 : Math.sign(n) };
// --- win rate : part des sorties gagnantes (une sortie = une réduction ou une clôture de position d'au moins 10 k$, frais déduits) ---
const statOf = t => { const s = !t.mine && stats.d?.traders?.[t.id]; return s && s.n > 0 ? s : null }, wrOf = s => Math.round(100 * s.w / s.n);
function vStats(t) {
  const s = statOf(t); if (!s) return `<p class="mut">${t.mine ? "Pas de win rate pour un trader ajouté sur ce téléphone : il est calculé pour les traders de la liste d'origine." : stats.d ? "Aucune sortie de 10 k$ ou plus dans l'historique disponible." : "Win rate pas encore disponible."}</p>`;
  const L = s.n - s.w, part = p => p[1] ? `${Math.round(100 * p[0] / p[1])} % <span class="mut">sur ${p[1]}</span>` : "aucune";
  return `<div class="big">${wrOf(s)} %</div><p class="mut">${s.w} ${s.w > 1 ? "sorties gagnantes" : "sortie gagnante"} sur ${s.n} depuis le ${new Date(s.since).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}${s.cap ? ". Historique limité aux 10 000 dernières exécutions du compte" : ""}.</p>
  <dl style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><dt>Gain moyen</dt><dd class="long">${s.w ? usd(s.gw / s.w) : "aucun"}</dd></div><div><dt>Perte moyenne</dt><dd class="short">${L ? usd(s.gl / L) : "aucune"}</dd></div><div><dt>Sorties de longs gagnantes</dt><dd>${part(s.l)}</dd></div><div><dt>Sorties de shorts gagnantes</dt><dd>${part(s.s)}</dd></div></dl>
  <p class="mut">Une sortie est une réduction ou une clôture de position d'au moins 10 k$, frais déduits. Calculé le ${dhm(stats.d.t)}, mis à jour chaque jour.</p>`;
}
function byMarket() {   // position nette de chaque trader sur chaque marché, au-dessus de 10 k$
  const by = {};
  for (const b of traders.map(book)) { const c = {}; for (const p of b.ps) c[p.c] = (c[p.c] || 0) + (p.sz > 0 ? p.v : -p.v); for (const [k, v] of Object.entries(c)) if (Math.abs(v) >= 1e4) { const o = by[k] ||= { L: 0, S: 0, nl: 0, ns: 0 }; v > 0 ? (o.L += v, o.nl++) : (o.S -= v, o.ns++) } }
  return Object.entries(by).sort((x, y) => y[1].L + y[1].S - x[1].L - x[1].S);
}
function vTraders() {
  const b = traders.map(book), L = b.reduce((s, x) => s + x.L, 0), S = b.reduce((s, x) => s + x.S, 0), T = L + S;
  if (!T) return `<h1>Traders suivis</h1><p class="empty">${posT ? "Aucune position ouverte chez les traders suivis." : "Lecture des positions en cours…"}</p>`;
  const max = Math.max(...b.map(x => Math.max(x.L, x.S)));
  b.sort({ taille: (x, y) => y.L + y.S - x.L - x.S, pnl: (x, y) => y.u - x.u, rang: () => 0, win: (x, y) => { const a = statOf(x.t), b = statOf(y.t); return (b ? b.w / b.n : -1) - (a ? a.w / a.n : -1) } }[sort] || (() => 0));
  const pc = Math.round(100 * Math.max(L, S) / T), d = b.map(dirOf), nl = d.filter(x => x > 0).length, ns = d.filter(x => x < 0).length, nn = d.length - nl - ns;
  const cnt = [[ns, "short"], [nl, "long"]].sort((x, y) => y[0] - x[0]).map(([n, w]) => `<b class="${w}">${n} ${w}</b>`).join(" · ") + (nn ? ` · ${plur(nn, "neutre")} ou sans position` : "");
  const top = byMarket().slice(0, 3).map(([c, o]) => `${esc(coin(c))} : ${[o.ns ? `<span class="short">${o.ns} short</span>` : "", o.nl ? `<span class="long">${o.nl} long</span>` : ""].filter(Boolean).join(", ")}`).join(" · ");
  return `<h1>${Math.abs(L - S) / T < .04 ? "Tes traders sont partagés entre long et short" : `Tes traders sont à ${pc} % ${L > S ? "long" : "short"}`}</h1>
  <div class="split" aria-hidden="true"><i class="s" style="width:${100 * S / T}%"></i><i class="l" style="width:${100 * L / T}%"></i></div>
  <div class="ends"><div class="short"><b>${usd(S)}</b>en short</div><div class="long"><b>${usd(L)}</b>en long</div></div>
  <p class="cnt">Sur ${plur(d.length, "trader")} : ${cnt}</p>${top ? `<p class="mut">${top}. Le détail est dans « Par marché ».</p>` : ""}
  ${tv("traders")}${seg("sort", sort, [["taille", "Taille"], ["pnl", "PnL latent"], ["win", "Win rate"], ["rang", "Classement"]])}
  ${b.map(({ t, ps, L, S, u }) => `<a class="row" href="#t-${traders.indexOf(t)}"><div class="l1"><b>${esc(name(t))}${statOf(t) && !byWr(t) ? `<span class="wr">win rate ${wrOf(statOf(t))} %${statOf(t).n < 10 ? ` sur ${statOf(t).n}` : ""}</span>` : ""}</b><span>${ps.length ? usd(L + S) : ""}</span></div>
  ${ps.length ? `<div class="fly" aria-hidden="true"><i class="s" style="width:${S ? `max(2px,${100 * S / max}%)` : 0}"></i><i class="l" style="width:${L ? `max(2px,${100 * L / max}%)` : 0};grid-column:2"></i></div>
  <div class="l2"><span>${ps.slice(0, 2).map(p => `${esc(coin(p.c))} <span class="${cls(p.sz)}">${side(p.sz)}</span>`).join(", ")}${ps.length > 2 ? ` et ${ps.length - 2} de plus` : ""}</span><span class="${cls(u)}">${sgn(u)}</span></div>` : `<div class="l2"><span>Aucune position ouverte</span><span></span></div>`}</a>`).join("")}
  <h2>Ajouter un trader</h2><form id="add"><input id="addr" placeholder="Adresse 0x…" aria-label="Adresse Hyperliquid" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><input id="nick" placeholder="Nom (facultatif)" aria-label="Nom du trader" autocomplete="off"><p class="short" id="adderr" role="alert" hidden></p><button class="act">Suivre ce trader</button></form>
  <p class="mut">Les ajouts restent sur ce téléphone et ne déclenchent pas de notification.</p>`;
}
// La position d'une alerte est-elle encore ouverte ? true, false, ou null tant qu'on ne le sait pas (positions pas lues, ou lues avant le trade).
function stillOpen(e) {
  const d = dexOf(e.c); if (!posT || posT < e.t || !((e.a + "|" + (d === "spot" ? "" : d)) in pos)) return null;
  return (pos[e.a + "|" + (d === "spot" ? "" : d)] || []).some(p => p.c === e.c && Math.sign(p.sz) === e.d);
}
const liveFeed = () => feed.filter(e => stillOpen(e) !== false);   // l'écran Alertes ne garde pas les positions refermées depuis
function tradeRow(e, who = true) {
  const t = traders.find(t => t.id === e.id); if (!t) return "";
  const p = book(t).ps.find(p => p.a === e.a && p.c === e.c), open = stillOpen(e);
  const what = `${e.r ? "Renforce son" : e.f ? "Retourne en" : "Nouveau"} <span class="${cls(e.d)}">${side(e.d)}</span> ${esc(coin(e.c))}`;
  return `<${who ? `a href="#t-${traders.indexOf(t)}"` : "div"} class="row"><div class="l1"><b>${e.t > newSince && newSince ? '<i class="dot" title="Nouveau"></i>' : ""}${who ? esc(name(t)) : what}</b><span>${usd(e.n)}</span></div>
  ${who ? `<div>${what}</div>` : ""}
  <div class="l2"><span>${who ? hm(e.t) : dhm(e.t)}, vers ${px(e.p)}</span><span>${open == null ? "" : open && p ? "encore ouverte, " + usd(p.v) : open ? "encore ouverte" : "refermée depuis"}</span></div></${who ? "a" : "div"}>`;
}
// mise à jour : dès qu'une nouvelle version est prête dans le cache de l'appareil, l'app se recharge d'elle-même, sauf si un ordre ou une saisie est en cours
const VER = new URL(import.meta.url).searchParams.get("v") || "";
async function maybeUpdate() {
  try {
    const r = await (await caches.open("meta")).match("ready"), name = r ? await r.text() : "";
    if (!name || name === "shell-" + VER || sessionStorage.getItem("upd") === name) return;   // une seule tentative par version
    if (busy || !$("sheet").hidden || ticket.size || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;
    sessionStorage.setItem("upd", name); location.reload();
  } catch {}
}
// notifications reçues sur cet appareil, gardées par sw.js : affichées tout de suite en tête de l'écran Alertes
let inbox = [];
// who : identifiant du trader joint par tools/alerts.py, pour les notifications dont le titre ne porte pas son numéro
const noteId = x => /^(#\d{1,3}|0x[0-9a-fA-F]{4})$/.test(x.who || "") ? x.who : (/^Trader (#\d+)/.exec(x.title) || /^(0x[0-9a-fA-F]{4})/.exec(x.title) || [])[1] || "", noteCoin = x => (/\b(?:LONG|SHORT) ([A-Za-z0-9:]{1,24})/.exec(x.body) || [])[1] || "";
async function loadInbox() {
  try {
    const r = await (await caches.open("meta")).match("notifs"), l = r ? await r.json() : [];
    const ok = (Array.isArray(l) ? l : []).filter(x => x && typeof x.t === "number" && typeof x.title === "string" && typeof x.body === "string").slice(0, 60);
    if (JSON.stringify(ok) !== JSON.stringify(inbox)) { inbox = ok; if (route() === "trades") render(); if (posT) refreshFills() }   // une notification vient d'arriver : les ordres de ce trader sont relus tout de suite
  } catch {}
}
// Lit le texte d'une notification de trade (rédigé par tools/watch10.py) pour l'afficher comme les lignes calculées. Rend null si le texte n'a pas la forme attendue.
function noteParse(x) {
  const amt = s => { const m = /([\d.]+) ?(Md|M|k)?\$/.exec(s || ""); return m ? +m[1] * ({ Md: 1e9, M: 1e6, k: 1e3 }[m[2]] || 1) : NaN }, b = x.body;
  const at = /(\d\d)\/(\d\d) (\d\d):(\d\d) \(heure de HK\)/.exec(b), y = new Date(x.t).getUTCFullYear(), t = at ? Date.UTC(y, at[2] - 1, +at[1], at[3] - 8, +at[4]) : x.t;
  const cur = /Position actuelle : (LONG|SHORT) ([\d.]+ ?(?:Md|M|k)?\$)/.exec(b), gone = /Plus de position sur ce marché|Position déjà refermée/.test(b);
  let m = /^(Nouveau|Renforce son) (LONG|SHORT) ([A-Za-z0-9:]{1,24}) de ([\d.]+ ?(?:Md|M|k)?\$)(?:.*?position de ([\d.]+ ?(?:Md|M|k)?\$))?.*?vers ([\d.]+) \$/.exec(b);
  if (m) return { what: m[1], d: m[2] === "LONG" ? 1 : -1, c: m[3], n: amt(m[5] || m[4]), p: +m[6], t, gone };
  const parts = b.split(" sur ")[0].split(" ; ").map(s => /^(Open|Close) (Long|Short) ([\d.]+ ?(?:Md|M|k)?\$) à ([\d.]+) \$/.exec(s)).filter(Boolean), c = (/ sur ([A-Za-z0-9:]{1,24}), premier ordre/.exec(b) || [])[1];
  if (!parts.length || !c) return null;
  m = parts.sort((p, q) => amt(q[3]) - amt(p[3]))[0]; const n = amt(m[3]), open = m[1] === "Open", d = m[2] === "Long" ? 1 : -1, now = cur ? amt(cur[2]) : 0;
  return { what: open ? (cur && now <= n * 1.05 ? "Nouveau" : "Renforce son") : gone ? "Ferme son" : "Réduit son", d, c, n, p: +m[4], t, gone };
}
const noteTime = x => noteParse(x)?.t || x.t;
function noteRow(x) {
  const i = traders.findIndex(t => t.id === noteId(x)), t = traders[i], m = /^\.\/#ordre:([A-Za-z0-9]{1,12})$/.exec(x.url || ""), href = m ? "#ordre:" + m[1] : i >= 0 ? "#t-" + i : "#trades", p = t && noteParse(x);
  if (p && isFinite(p.n) && isFinite(p.p)) {   // même présentation qu'un trade calculé
    const ps = book(t).ps.filter(q => q.c === p.c), v = ps.reduce((s, q) => s + q.v, 0), known = posT && posT >= x.t;
    return `<a class="row" href="${href}"><div class="l1"><b>${esc(name(t))}</b><span>${usd(p.n)}</span></div>
  <div>${p.what} <span class="${cls(p.d)}">${side(p.d)}</span> ${esc(coin(p.c))}</div>
  <div class="l2"><span>${hm(p.t)}, vers ${px(p.p)}</span><span>${!known ? "" : ps.length ? "encore ouverte, " + usd(v) : "refermée depuis"}</span></div></a>`;
  }
  const [head, ...rest] = x.body.split("\n");   // alerte prix + news, bascule de majorité : le titre, la news, puis l'heure et le prix
  return `<a class="row" href="${href}"><div class="l1"><b>${esc(x.title)}</b><span></span></div>
  ${rest.length ? `<div>${rest.map(esc).join("<br>")}</div>` : ""}
  <div class="l2"><span>${hm(x.t)}${head ? ", " + esc(head.replace(/ Touche pour ouvrir le ticket\.$/, "")) : ""}</span><span></span></div></a>`;
}
function notes(l) {   // une notification de trade disparaît d'ici dès que le même trade figure dans la liste calculée
  const seen = x => { const id = noteId(x), c = noteCoin(x); return id && c && /^(Nouveau|Renforce)/.test(x.body) && l.some(e => e.id === id && e.c === c && Math.abs(e.t - x.t) < 2e6) };
  return inbox.filter(x => Date.now() - x.t < 2 * DAY && !seen(x));
}
function vTrades() {
  const total = traders.flatMap(t => t.accts).length, load = fillsReady < total && !fillsT, all = feed.filter(e => traders.some(t => t.id === e.id)), l = all.filter(e => stillOpen(e) !== false), gone = all.length - l.length, n = l.filter(e => e.t > Date.now() - DAY).length;
  let d = "";   // trades calculés et notifications reçues, dans une seule liste par date
  const items = [...l.map(e => ({ t: e.t, h: tradeRow(e) })), ...notes(l).map(x => ({ t: noteTime(x), h: noteRow(x) }))].sort((x, y) => y.t - x.t);
  const rows = items.map(e => { const x = new Date(e.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }), h = x !== d ? `<p class="day">${x[0].toUpperCase() + x.slice(1)}</p>` : ""; d = x; return h + e.h }).join("");
  return `<h1>${n ? `${n} ${n > 1 ? "nouveaux trades" : "nouveau trade"} en 24 h` : load ? "Nouveaux trades" : "Aucun nouveau trade en 24 h"}</h1>
  ${pushBox()}
  ${rows}`;
}
function vMarkets() {
  const l = byMarket().slice(0, 40);
  if (!l.length) return `<h1>Marchés</h1>${tv("marches")}<p class="empty">${posT ? "Aucune position ouverte." : "Lecture des positions en cours…"}</p>`;
  const max = Math.max(...l.map(([, o]) => Math.max(o.L, o.S))), [c, o] = l[0];
  return `<h1>${esc(coin(c))} : ${plur(o.ns, "trader")} short, ${o.nl} long</h1><p class="mut">Position nette de chaque trader, au-dessus de 10 k$</p>${tv("marches")}
  ${l.map(([c, o]) => `<button class="row" data-trade="${esc(c)}"><div class="l1"><b>${esc(coin(c))}</b><span>${usd(o.L + o.S)}</span></div>
  <div class="fly" aria-hidden="true"><i class="s" style="width:${o.S ? `max(2px,${100 * o.S / max}%)` : 0}"></i><i class="l" style="width:${o.L ? `max(2px,${100 * o.L / max}%)` : 0};grid-column:2"></i></div>
  <div class="l2"><span class="short">${o.ns ? `${o.ns} short, ${usd(o.S)}` : ""}</span><span class="long">${o.nl ? `${o.nl} long, ${usd(o.L)}` : ""}</span></div></button>`).join("")}`;
}
const port = {};   // historique de PnL par trader
async function loadPort(t) {
  if (port[t.id]) return; const old = store.get("ports", {})[t.id];
  port[t.id] = Array.isArray(old) ? { r: old, load: true } : { load: true };   // la courbe du dernier passage s'affiche tout de suite, puis elle est mise à jour
  const r = (await Promise.allSettled(t.accts.map(a => post({ type: "portfolio", user: a }, 20, true)))).filter(x => x.status === "fulfilled")
    .map(x => { const o = Object.fromEntries(x.value); return Object.fromEntries(["day", "week", "month", "allTime"].map(k => [k, { pnlHistory: (o[k]?.pnlHistory || []).map(([a, b]) => [a, Math.round(+b)]) }])) });
  port[t.id] = r.length ? { r } : Array.isArray(old) ? { r: old } : { fail: true };
  if (r.length) { const all = store.get("ports", {}); delete all[t.id]; all[t.id] = r; for (const x of Object.keys(all).slice(0, -6)) delete all[x]; store.set("ports", all) }   // les 6 derniers traders ouverts sont gardés
  if (curTrader()?.id === t.id) render();
}
// --- ordres en attente d'un trader : publics sur Hyperliquid, relus au plus une fois par minute tant que sa fiche est ouverte ---
const ORD_MIN = 1e6; let ords = {};
async function loadOrd(t) {
  const o = ords[t.id]; if (o && (o.load || Date.now() - o.t < 6e4)) return;
  ords[t.id] = { ...o, load: true, t: Date.now() };
  const r = await Promise.allSettled(t.accts.flatMap(a => wanted(a).map(d => post({ type: "frontendOpenOrders", user: a, ...(d ? { dex: d } : {}) }, 20, true))));
  if (r.every(x => x.status === "fulfilled")) {
    const list = r.flatMap(x => x.value), dx = [...new Set(list.map(x => { const d = dexOf(x.coin); return d === "spot" ? "" : d }))];   // prix actuels, pour la distance au prix
    const mids = Object.assign({}, ...(await Promise.allSettled(dx.map(d => post({ type: "allMids", ...(d ? { dex: d } : {}) }, 2, true)))).map(x => x.value || {}));
    ords[t.id] = { t: Date.now(), list, mids };
  } else ords[t.id] = { t: Date.now() - 4e4, list: o?.list, mids: o?.mids, fail: true };   // lecture incomplète : on garde la précédente et on réessaie vite
  if (curTrader()?.id === t.id) render();
}
function ordGroups(t) {   // regroupés par marché, sens et type : une échelle d'ordres compte pour son total
  const ps = book(t).ps, g = {}, seen = new Set();
  for (const x of ords[t.id].list) {
    if (seen.has(x.oid)) continue; seen.add(x.oid);
    const trig = !!x.isTrigger, px = +(trig ? x.triggerPx : x.limitPx), buy = x.side === "B";
    let sz = +x.sz || +x.origSz || 0; if (!sz && x.isPositionTpsl) sz = Math.abs(ps.find(p => p.c === x.coin)?.sz || 0);   // TP/SL de toute la position
    if (!(px > 0) || !(sz > 0)) continue;
    const kind = !trig ? "limit" : /Take Profit/.test(x.orderType) ? "tp" : "stop", k = [x.coin, buy, kind, !!x.reduceOnly].join("|");
    const e = g[k] ||= { c: x.coin, buy, kind, ro: !!x.reduceOnly, n: 0, usd: 0, lo: px, hi: px };
    e.n++; e.usd += sz * px; e.lo = Math.min(e.lo, px); e.hi = Math.max(e.hi, px);
  }
  return Object.values(g).sort((a, b) => b.usd - a.usd);
}
function vOrders(t) {
  loadOrd(t); const o = ords[t.id];
  if (!o?.list) return `<p class="mut">${o?.fail ? "Ordres en attente indisponibles pour le moment." : "Lecture des ordres en attente…"}</p>`;
  const all = ordGroups(t), big = all.filter(e => e.usd >= ORD_MIN), rest = all.filter(e => e.usd < ORD_MIN), nr = rest.reduce((s, e) => s + e.n, 0);
  const far = e => { const mid = +o.mids?.[e.c]; if (!(mid > 0)) return ""; const a = (e.lo / mid - 1) * 100, b = (e.hi / mid - 1) * 100, f = x => nf(Math.abs(x), 1);
    return " · " + (Math.abs(a - b) < .05 ? `${f(a)} % ${a < 0 ? "sous le" : "au-dessus du"} prix` : a < 0 === b < 0 ? `de ${f(a < 0 ? b : a)} à ${f(a < 0 ? a : b)} % ${a < 0 ? "sous le" : "au-dessus du"} prix` : `de ${f(a)} % sous le prix à ${f(b)} % au-dessus`) };
  const what = e => { const w = { limit: ["limite", "limites"], stop: ["stop", "stop"], tp: ["take profit", "take profit"] }[e.kind]; return `<span class="${e.buy ? "long" : "short"}">${e.n > 1 ? `${e.n} ${e.buy ? "achats" : "ventes"}` : e.buy ? "Achat" : "Vente"}</span> ${w[e.n > 1 ? 1 : 0]} ${esc(coin(e.c))}` };
  return (big.map(e => `<div class="row"><div class="l1"><b>${what(e)}</b><span>${usd(e.usd)}</span></div><div class="mut">${e.n > 1 && e.lo !== e.hi ? `de ${nfq(e.lo)} à ${nfq(e.hi)} $` : `à ${nfq(e.lo)} $`}${far(e)}${e.ro ? " · réduit seulement la position" : ""}</div></div>`).join("") || `<p class="mut">Aucun ordre en attente de 1 M$ ou plus.</p>`)
    + (nr ? `<p class="mut">${nr > 1 ? `${nr} ordres plus petits non affichés` : "1 ordre plus petit non affiché"}, ${usd(rest.reduce((s, e) => s + e.usd, 0))} au total.</p>` : "")
    + (big.length ? `<p class="mut">Regroupés par marché et par sens. Un ordre en attente peut être annulé à tout moment.${o.fail ? " Dernière lecture incomplète." : ""}</p>` : "");
}
function pnlCurve(t) {
  const p = port[t.id]; if (!p?.r) return null;
  const s = p.r.map(x => (x[period]?.pnlHistory || []).map(([a, b]) => [a, +b])).filter(x => x.length > 1); if (!s.length) return null;
  const a = Math.min(...s.map(x => x[0][0])), b = Math.max(...s.map(x => x.at(-1)[0])), n = 80;
  const c = Array.from({ length: n + 1 }, (_, i) => { const T = a + (b - a) * i / n; return s.reduce((q, x) => { let v = 0; for (const [k, y] of x) { if (k > T) break; v = y } return q + v }, 0) });
  c.t = c.map((_, i) => a + (b - a) * i / n); return c;
}
function vTrader(t) {
  const { ps, L, S, u } = book(t); loadPort(t);
  const c = pnlCurve(t), P = port[t.id], ms = feed.filter(e => e.id === t.id).slice(0, 40);
  let chart = `<p class="mut">${P?.fail ? "Historique indisponible pour le moment." : P?.load ? "Lecture de l'historique…" : "Pas d'historique sur cette période."}</p>`;
  if (c) {
    const e = c.at(-1); chart = `<div class="big ${cls(e)}">${sgn(e)}</div>${spark(c, "Évolution du PnL", c.t)}`;
  }
  return `<a class="txt" href="#traders">Retour aux traders</a><h1>${esc(name(t))}</h1><p class="mut">${short(t.accts[0])}${t.accts.length > 1 ? ` et ${plur(t.accts.length - 1, "compte")} lié${t.accts.length > 2 ? "s" : ""}` : ""}${t.mine ? "" : `, alerte dès ${usd(thrOf(t))}${eqOf(t) > 0 ? ` (${Math.round(A_PCT * 100)} % de son compte de ${usd(eqOf(t))}${thrOf(t) === A_MIN ? ", minimum " + usd(A_MIN) : ""})` : ""}${t.id === "0x15a4" ? ", notification à chaque mouvement" : ""}`}</p>
  ${ps.length ? `<div class="ends" style="margin-top:16px"><div class="short"><b>${usd(S)}</b>en short</div><div class="long"><b>${usd(L)}</b>en long</div><div class="${cls(u)}"><b>${sgn(u)}</b>latent</div></div>` : ""}
  <h2>PnL</h2>${chart}${seg("period", period, [["day", "24 h"], ["week", "7 j"], ["month", "30 j"], ["allTime", "Total"]])}
  <h2>Win rate</h2>${vStats(t)}
  <h2>${ps.length ? plur(ps.length, "position") : "Positions"}</h2>${ps.map(p => posCard(p, `<button class="txt" data-copy="${esc(p.a)}|${esc(p.c)}">Copier cette position</button>`, t.accts.length > 1 ? `<div style="grid-column:span 2"><dt>Compte</dt><dd>${p.a === t.accts[0] ? "principal" : short(p.a)}</dd></div>` : "")).join("") || `<p class="mut">Aucune position ouverte.</p>`}
  <h2>Ordres en attente de 1 M$ et plus</h2>${vOrders(t)}
  <h2>Nouveaux trades</h2>${ms.map(e => tradeRow(e, false)).join("") || `<p class="mut">${fillsT || fills[t.accts[0]] ? "Aucun nouveau trade de 1 M$ ou plus ces derniers jours." : "Lecture des ordres…"}</p>`}
  <h2>Nom affiché</h2><form id="ren"><input id="newname" value="${esc(names[t.id] || "")}" placeholder="${esc(name(t))}" aria-label="Nom affiché" autocomplete="off"><button class="act">Enregistrer le nom</button></form>
  <a class="txt" href="https://hypurrscan.io/address/${t.accts[0]}" target="_blank" rel="noopener">Voir sur Hypurrscan</a>${t.mine ? `<button class="txt short" id="del">Ne plus suivre</button>` : ""}`;
}

// ---------- affichage ----------
let last = "", scroll = {};
const curTrader = () => { const r = route(); return /^t-\d+$/.test(r) && traders[+r.slice(2)] };
function render(nav) {
  const r = route(), ae = document.activeElement, typing = ae?.tagName === "INPUT" && $("view").contains(ae) && ae.type !== "checkbox" && ae.type !== "range";
  if (r === "ordre" && last === "ordre" && $("tform")) { paintTrade(nav === true); return stamp() }
  if (nav !== true && (typing || scrubW) && r === last) { if (r === "compte" && !scrubW) paintAcct(); return stamp() }   // ne coupe pas une saisie ou une lecture de courbe en cours
  const t = curTrader(), v = $("view"), y = scrollY;
  const keep = r === last && nav !== true ? [...v.querySelectorAll("p[role=alert]:not([hidden]), input[id]:not([type=checkbox]):not([type=range])")].map(e => [e.id, e.tagName === "INPUT" ? e.value : e.textContent]) : [];   // un rafraîchissement de fond n'efface ni un message d'erreur ni un champ rempli
  if (r === "trades" && (!seen || feed.some(e => e.t > seen))) store.set("seen", seen = Date.now());
  document.body.dataset.r = r;
  v.innerHTML = t ? vTrader(t) : r === "compte" ? vAccount() : r === "reglages" ? vSettings() : r === "ordre" ? vTrade() : r === "choix" ? vPicker() : r === "trades" ? vTrades() : r === "marches" ? vMarkets() : vTraders();
  if (r === "ordre") paintTrade(true); else if (r === "compte") paintAcct();
  for (const [id, x] of keep) { const e = id && $(id); if (e?.tagName === "INPUT") e.value = x; else if (e) { e.hidden = false; e.textContent = x } }
  if (r !== last) { scroll[last] = y; scrollTo(0, t || r === "choix" || r === "reglages" ? 0 : scroll[r] || 0); last = r } else scrollTo(0, y);
  const tab = r === "reglages" ? "compte" : ["compte", "trades", "ordre", "choix"].includes(r) ? r : "traders";
  document.querySelectorAll("nav a").forEach(a => a.getAttribute("href") === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const n = seen ? liveFeed().filter(e => e.t > seen).length : 0; $("badge").textContent = n || "";
  stamp();
}
function stamp() {
  const r = route(), own = r === "compte" || r === "reglages", ord = r === "ordre" || r === "choix", k = cur().mk[dexOf(ticket.coin)];
  $("stamp").textContent = own ? (!cfg.addr ? "Compte à configurer" : me.t ? "Compte à " + hms(me.t) : "Lecture du compte…") : ord ? (k ? "Prix à " + hms(k.t) : "Lecture du marché…")
    : posLoading ? (posT ? "Mise à jour…" : "Chargement des positions…") : posT ? "Positions à " + hm(posT) : "Hors ligne";
  $("nettag").hidden = !cfg.testnet;
  const e = own ? me.err : ord ? mkErr || (cfg.addr ? me.err : "") : errT; $("err").hidden = !e; $("err").textContent = e;
}
let toastT; function toast(x) { const e = $("toast"); e.textContent = x; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 5e3) }

// ---------- panneau de confirmation : rien ne part sans un appui ici ----------
// o = { title, html, label, tone, check() -> texte d'erreur, go() -> réponse, sync() -> { label }, after(ok) }
let sh = null, busy = false;
function sheet(o) {
  sh?.close?.(); sh = o; busy = false; $("st").textContent = o.title; $("sb").innerHTML = o.html; $("sr").textContent = "";
  const g = $("sgo"); g.hidden = !o.go; g.disabled = false; g.textContent = o.label || ""; g.className = "act " + (o.tone || ""); $("sx").textContent = o.go ? "Retour" : "Fermer"; $("sheet").hidden = false; syncSheet();
}
function syncSheet() { const x = sh?.sync?.(); if (x?.label) $("sgo").textContent = x.label }
function closeSheet() { if (!busy) { $("sheet").hidden = true; sh?.close?.(); sh = null } }
const confirmSheet = (title, lines, label, go, tone = "") => sheet({ title, html: kv(lines.map(([a, b, c]) => [esc(a), esc(b), c])), label, go, tone });
$("sx").onclick = closeSheet; $("sheet").onclick = e => { if (e.target.id === "sheet") closeSheet() };
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet() });
$("sgo").onclick = async () => {
  const o = sh; if (busy || !o?.go) return; const bad = o.check?.(); $("sr").className = "short"; $("sr").textContent = bad || ""; if (bad) return;
  if (o.local) { o.go(); return closeSheet() }
  busy = true; const g = $("sgo"); g.disabled = true; g.textContent = "Envoi…"; let res;
  try { res = explain(await o.go()) }
  catch (e) { res = { ok: false, text: e.sent === false ? e.message : "Pas de réponse d'Hyperliquid. L'ordre est peut-être passé : vérifie tes positions et tes ordres en attente avant de recommencer." } }
  busy = false; g.hidden = true; $("sb").querySelectorAll("input,button").forEach(x => x.disabled = true); $("sr").textContent = res.text; $("sr").className = res.ok ? "long" : "short"; $("sx").textContent = "Fermer";
  if (!res.ok) aad = null; o.after?.(res.ok); loadMe(true); loadAad();
};
$("sb").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || busy) return; const g = b.parentElement;
  if (b.dataset.v && g.id) { g.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); sh?.pick?.(g.id, b.dataset.v) } else sh?.tap?.(b);
  syncSheet();
});
$("sb").addEventListener("input", e => { sh?.input?.(e.target); syncSheet() });
const val = id => $(id)?.value ?? "", slipTxt = () => String(cfg.slip).replace(".", ",") + " %", netLine = () => ["Réseau", cfg.testnet ? "Testnet, argent fictif" : "Mainnet, argent réel"];

function review() {
  const o = buildOrder(), e = $("oerr"); e.hidden = !o.err; e.textContent = o.err || ""; if (o.err) return;
  const m = o.m, c = coin(m.name), l = [["Marché", pair(m) + (dexOf(m.name) && !m.spot ? " (" + dexOf(m.name) + ")" : "")], ["Sens", m.spot ? (o.buy ? "Achat" : "Vente") : o.buy ? "Achat (long)" : "Vente (short)", o.buy ? "long" : "short"], ["Type", TYPES[o.type]],
    ["Taille", `${nfs(o.sz)} ${c}, soit ${money(o.sz * o.ref)}`]];
  if (o.type === "market") l.push(["Prix", `Au marché, ${o.buy ? "au plus" : "au moins"} ${pf(slipPx(m, o.buy), m)}`]);
  if (o.trig) l.push(["Déclenchement", pf(o.trig, m)]); if (o.px) l.push(["Prix limite", pf(o.px, m)]); if (o.type === "limit" && o.tif !== "Gtc") l.push(["Durée", o.tif === "Ioc" ? "Immédiat ou annulé" : "Post only"]);
  if (o.orders) l.push(["Ordres", `${o.orders.length}, de ${pf(o.orders[0].p, m)} à ${pf(o.orders.at(-1).p, m)}`], ["Taille de chaque ordre", `${nfs(o.orders[0].s)} à ${nfs(o.orders.at(-1).s)} ${c}`]);
  if (o.type === "trail") l.push(["Écart", nfs(o.gap) + " %"], ["Activation", o.act ? pf(o.act, m) : "Immédiate"]);
  if (o.type === "twap") l.push(["Durée", o.min + " min"], ["Taille aléatoire", o.rnd ? "Oui" : "Non"]);
  if (o.ro) l.push(["Option", "Réduction seule"]); else if (!m.spot) l.push(["Levier", `${o.lev}x, marge ${o.cross ? "croisée" : "isolée"}, environ ${money(o.sz * o.ref / o.lev)}`]);
  if (o.tp) l.push(["Take profit", pf(rp(o.tp, m), m)]); if (o.sl) l.push(["Stop loss", pf(rp(o.sl, m), m)]);
  const q = m.spot ? null : liqEst(m, o.buy ? 1 : -1, o.sz, o.ref, o.lev, o.cross); if (q) l.push(["Liquidation estimée", pf(rp(q, m), m)]); l.push(netLine());
  sheet({ title: "Vérifie ton ordre", html: kv(l.map(([a, b, k]) => [esc(a), esc(b), k])), label: o.buy ? "Envoyer l'achat" : "Envoyer la vente", tone: o.buy ? "long" : "short", go: () => sendOrder(o), after: ok => { if (ok) { Object.assign(ticket, { src: "", size: "", pct: 0, tp: "", sl: "" }); render(true) } } });
}
async function withMarket(c) { let m; try { m = await needMarket(c) } catch {} if (!m) toast("Marché indisponible pour le moment : rien n'a été envoyé."); return m }
const sizeChips = '<div class="seg" id="pc">' + [25, 50, 75, 100].map(v => `<button type="button" data-v="${v}" aria-pressed="${v === 100}">${v} %</button>`).join("") + "</div>";
async function askClose(c, kind) {
  const p = posOf(c), m = p && await withMarket(c); if (!m) return; let q = 100; const buy = p.sz < 0, s = () => q === 100 ? Math.abs(p.sz) : roundSz(Math.abs(p.sz) * q / 100, m.d), lim = kind === "limit";
  sheet({ title: `Clôturer ${coin(c)} ${side(p.sz)}`, tone: "short", html: sizeChips + (lim ? fld("cpx", "Prix limite", raw(rp(m.mid, m))) : "") + kv([["Taille", '<i id="cs"></i>'], ["Prix", lim ? "Limite, réduction seule" : "Au marché, glissement maximal " + slipTxt()], ["PnL estimé", '<i id="cu"></i>'], netLine()]),
    label: "Clôturer", pick: (g, v) => q = +v, sync() { const x = lim ? num(val("cpx")) : m.mid, u = (x - p.e) * s() * Math.sign(p.sz); $("cs").textContent = `${nfs(s())} ${coin(c)}, soit ${money(s() * x)}`; $("cu").textContent = sgm(u); $("cu").className = cls(u); return { label: `Clôturer ${q} % ${lim ? "en limite" : "au marché"}` } },
    check: () => !(s() > 0) ? "Taille trop petite." : lim && !(num(val("cpx")) > 0) ? "Indique un prix limite." : "",
    go: async () => { const x = num(val("cpx")), sz = s(); if (!lim) await freshMid(m); return send({ type: "order", orders: [mk1(m, buy, lim ? x : slipPx(m, buy), sz, true, lim1(lim ? "Gtc" : "Ioc"))], grouping: "na" }) } });
}
async function askReverse(c) {
  const p = posOf(c), m = p && await withMarket(c); if (!m) return; const buy = p.sz < 0, s = Math.abs(p.sz);
  confirmSheet(`Inverser ${coin(c)} ${side(p.sz)}`, [["Nouvelle position", `${side(-p.sz)} ${nfs(s)} ${coin(c)}`, cls(-p.sz)], ["Ordre envoyé", `${buy ? "Achat" : "Vente"} de ${nfs(2 * s)} ${coin(c)}, soit ${money(2 * p.v)}`], ["Prix", "Au marché, glissement maximal " + slipTxt()], ["PnL réalisé", sgm(p.u), cls(p.u)], netLine()], "Inverser la position",
    async () => { await freshMid(m); return send({ type: "order", orders: [mk1(m, buy, slipPx(m, buy), roundSz(2 * s, m.d), false, lim1("Ioc"))], grouping: "na" }) }, buy ? "long" : "short");
}
async function askTpsl(c) {
  const p = posOf(c), m = p && await withMarket(c); if (!m) return; const { tp, sl } = tpslOf(p), up = p.sz > 0, s = Math.abs(p.sz), lev = p.lev || 1;
  const cur_ = (l, o) => o.map(o => `<div class="kv"><span>${l} actuel</span><b>${pf(+o.triggerPx, m)} <button class="tx short" data-x="${esc(o.oid)}">annuler</button></b></div>`).join(""), u = x => (x - p.e) * p.sz;
  sheet({ title: `TP / SL ${coin(c)} ${side(p.sz)}`, label: "Placer", html: kv([["Entrée", pf(p.e, m)], ["Prix actuel", pf(m.mid, m)]]) + cur_("Take profit", tp) + cur_("Stop loss", sl) + (tp.length ? "" : fld("xtp", "Take profit", "", "Prix") + '<p class="mut" id="xtpn"></p>') + (sl.length ? "" : fld("xsl", "Stop loss", "", "Prix") + '<p class="mut" id="xsln"></p>') + `<p class="mut">Au marché une fois le prix atteint, pour toute la position.</p>`,
    sync() { for (const i of ["xtp", "xsl"]) if ($(i)) { const x = num(val(i)); $(i + "n").textContent = x ? `PnL estimé ${sgm(u(x))}, soit ${pct(u(x) / (p.e * s / lev) * 100, 1)}` : "" } if (tp.length && sl.length) $("sgo").hidden = true },
    tap(b) { if (b.dataset.x) askCancel(b.dataset.x, c) },
    check() { const a = num(val("xtp")), b = num(val("xsl")); return !a && !b ? "Indique un take profit ou un stop loss." : a && (up ? a <= m.mid : a >= m.mid) ? `Le take profit doit être ${up ? "au-dessus" : "en dessous"} du prix actuel.` : b && (up ? b >= m.mid : b <= m.mid) ? `Le stop loss doit être ${up ? "en dessous" : "au-dessus"} du prix actuel.` : "" },
    go: () => { const a = num(val("xtp")), b = num(val("xsl")), o = []; if (a) o.push(trigMkt(m, !up, s, true, a, "tp")); if (b) o.push(trigMkt(m, !up, s, true, b, "sl")); return send({ type: "order", orders: o, grouping: "positionTpsl" }) } });
}
async function askMargin(c) {
  const p = posOf(c), m = p && await withMarket(c); if (!m) return; let add = 1;
  sheet({ title: `Marge ${coin(c)}`, label: "Ajouter", html: seg("mdir", "1", [["1", "Ajouter"], ["-1", "Retirer"]]) + fld("mam", "Montant", "", "0", `<span class="un">${esc(quote(m))}</span>`) + kv([["Marge actuelle", money(p.mu)], ["Liquidation actuelle", pf(p.liq, m)], netLine()]),
    pick: (g, v) => add = +v, sync: () => ({ label: add > 0 ? "Ajouter de la marge" : "Retirer de la marge" }), check: () => num(val("mam")) > 0 ? "" : "Indique un montant.",
    go: () => send({ type: "updateIsolatedMargin", asset: m.id, isBuy: true, ntli: add * Math.round(num(val("mam")) * 1e6) }) });
}
function askLever() {
  const m = market(ticket.coin); if (!m || m.spot) return; let cross = !m.iso && ticket.cross, lev = levOf(m);
  sheet({ title: `Marge et levier ${coin(m.name)}`, local: !key, label: "Confirmer", html: (m.iso ? `<p class="mut">Ce marché n'accepte que la marge isolée.</p>` : seg("mm", cross ? "cross" : "iso", [["cross", "Croisée"], ["iso", "Isolée"]])) + `<p class="mut" id="mmn"></p><div class="big" id="lvv"></div><input type="range" id="lvr" min="1" max="${m.max}" step="1" value="${lev}" aria-label="Levier"><div class="ends"><span>1x</span><span>${m.max}x</span></div>`,
    pick: (g, v) => cross = v === "cross", input: t => lev = +t.value, sync() { $("lvv").textContent = lev + "x"; $("mmn").textContent = cross ? "Toutes tes positions croisées partagent la même marge : une perte peut entamer tout le solde disponible." : "La perte est limitée à la marge affectée à cette position."; return { label: `Confirmer ${lev}x, marge ${cross ? "croisée" : "isolée"}` } },
    go: () => { const set = () => { ticket.lev = String(lev); ticket.cross = cross; render(true) }; if (!key) return set(); return setLev(m, lev, cross).then(r => { if (r.status === "ok") set(); return r }) } });
}
async function askCancel(oid, c) {
  const o = me.orders.find(o => String(o.oid) === String(oid)), m = o && await withMarket(c); if (!m) return;
  confirmSheet("Annuler cet ordre", [["Ordre", `${OT[o.orderType] || o.orderType}, ${o.side === "B" ? "achat" : "vente"} ${+o.sz ? nfs(+o.sz) + " " : ""}${coin(c)}`], ["Prix", /^Trail/.test(o.orderType) ? "Suit le prix" : o.isTrigger ? "Déclenchement à " + pf(+o.triggerPx, m) : pf(+o.limitPx, m)]], "Annuler l'ordre", () => send({ type: "cancel", cancels: [{ a: m.id, o: +o.oid }] }), "short");
}
async function askCancelAll() {
  const l = me.orders.slice(), ms = await Promise.all(l.map(o => needMarket(o.coin).catch(() => null))); if (ms.some(m => !m)) return toast("Un marché est indisponible : rien n'a été envoyé.");
  confirmSheet("Annuler tous les ordres", [["Ordres en attente", String(l.length)], ["Attention", "Les TP et SL sont aussi annulés"], netLine()], `Annuler ${l.length} ordres`, () => send({ type: "cancel", cancels: l.map((o, i) => ({ a: ms[i].id, o: +o.oid })) }), "short");
}
async function askCloseAll() {
  const l = myPos(), ms = await Promise.all(l.map(p => needMarket(p.c).catch(() => null))); if (ms.some(m => !m)) return toast("Un marché est indisponible : rien n'a été envoyé.");
  confirmSheet("Clôturer toutes les positions", [["Positions", String(l.length)], ["Valeur totale", money(l.reduce((s, p) => s + p.v, 0))], ["PnL latent", sgm(l.reduce((s, p) => s + p.u, 0))], ["Prix", "Au marché, glissement maximal " + slipTxt()], netLine()], `Clôturer ${l.length} positions`, async () => {
    for (const d of new Set(l.map(p => dexOf(p.c)))) try { await refreshMids(d, "now") } catch { throw stop("Hyperliquid ne répond pas : rien n'a été envoyé.") }
    return send({ type: "order", orders: l.map((p, i) => mk1(ms[i], p.sz < 0, slipPx(ms[i], p.sz < 0), Math.abs(p.sz), true, lim1("Ioc"))), grouping: "na" });
  }, "short");
}
async function askEdit(oid) {   // l'ancien ordre est annulé, puis le nouveau est placé seulement si l'annulation a réussi
  const o = me.orders.find(o => String(o.oid) === String(oid)), m = o && await withMarket(o.coin); if (!m) return; const buy = o.side === "B", whole = o.isPositionTpsl && !+o.sz, mkt = o.isTrigger && /Market/.test(o.orderType), tp = /^Take/.test(o.orderType);
  sheet({ title: `Modifier ${coin(o.coin)}`, label: "Remplacer l'ordre", html: kv([["Ordre", `${esc(OT[o.orderType] || o.orderType)}, ${buy ? "achat" : "vente"}`], ["Prix actuel", pf(m.mid, m)]]) + (o.isTrigger ? fld("etr", "Déclench.", raw(+o.triggerPx)) : "") + (mkt ? "" : fld("epx", "Prix limite", raw(+o.limitPx))) + (whole ? "" : fld("esz", "Taille", raw(+o.sz), "", `<span class="un">${esc(coin(o.coin))}</span>`)) + `<p class="mut">L'ordre actuel est annulé, puis remplacé.</p>` + kv([netLine()]),
    check() { const a = num(val("etr")), up = tp !== buy; return o.isTrigger && (!(a > 0) || (up ? a <= m.mid : a >= m.mid)) ? `Le déclenchement doit être ${up ? "au-dessus" : "en dessous"} du prix actuel.` : !mkt && !(num(val("epx")) > 0) ? "Indique un prix limite." : !whole && !(roundSz(num(val("esz")), m.d) > 0) ? "Indique une taille." : "" },
    go: async () => {
      const a = num(val("etr")), b = num(val("epx")), p = posOf(o.coin), s = whole ? Math.abs(p?.sz || 0) : roundSz(num(val("esz")), m.d), k = tp ? "tp" : "sl"; if (!(s > 0)) throw stop("La position n'existe plus : rien n'a été envoyé.");
      const n = !o.isTrigger ? mk1(m, buy, b, s, !!o.reduceOnly, lim1(["Gtc", "Alo"].includes(o.tif) ? o.tif : "Gtc")) : mkt ? trigMkt(m, buy, s, !!o.reduceOnly, a, k) : mk1(m, buy, b, s, !!o.reduceOnly, trg1(m, a, k, false));
      const r = await send({ type: "cancel", cancels: [{ a: m.id, o: +o.oid }] }), e = explain(r); if (!e.ok) throw stop("L'ordre n'a pas pu être annulé, il n'a pas été remplacé. " + e.text);
      let r2; try { r2 = await send({ type: "order", orders: [n], grouping: o.isPositionTpsl ? "positionTpsl" : "na" }) } catch { throw stop("L'ancien ordre est annulé, mais le nouveau est sans réponse : vérifie tes ordres en attente.") }
      const e2 = explain(r2); if (!e2.ok) throw stop("L'ancien ordre est annulé, mais le nouveau a été refusé. " + e2.text); return r2;
    } });
}
async function askTwap(id, c) { const m = await withMarket(c); if (m) confirmSheet(`Arrêter le TWAP ${coin(c)}`, [["Effet", "Les ordres restants ne seront pas envoyés"], netLine()], "Arrêter le TWAP", () => send({ type: "twapCancel", a: m.id, t: +id }), "short") }
function pickPro() {
  const m = market(ticket.coin); sheet({ title: "Type d'ordre", html: Object.keys(HELP).filter(k => !m?.spot || SPOT.includes(k)).map(k => `<button class="row" data-t="${k}"><b>${TYPES[k]}</b><div class="mut">${HELP[k]}</div></button>`).join(""), tap(b) { if (b.dataset.t) { ticket.type = b.dataset.t; closeSheet(); render(true) } } });
}
function pickGroup() { const m = market(ticket.coin); if (m) sheet({ title: "Regroupement des prix", html: groups(m).map((g, i) => `<button class="row" data-g="${i}"><b>${nfs(g.t)}</b>${i === grp ? ' <span class="mut">actuel</span>' : ""}</button>`).join(""), tap(b) { if (b.dataset.g) { grp = +b.dataset.g; book2 = { coin: "", b: [], a: [], t: 0 }; closeSheet(); paintBook(); feeds() } } }) }

// ---------- connexion par le QR code du site Hyperliquid ----------
// Le site crée une clé API nommée « Mobile QR » (ordres seulement, pas de retrait) et l'affiche dans un QR code : https://app.hyperliquid.xyz/trade#link=<base64 de {address, key}>.
// L'image est lue sur le téléphone, rien n'est envoyé. La clé n'est gardée que si Hyperliquid confirme qu'elle appartient bien à ce compte.
const QR_HOSTS = { "app.hyperliquid.xyz": false, "app.hyperliquid-testnet.xyz": true };
function readLink(txt) {
  let u; try { u = new URL(txt) } catch { return null } if (u.protocol !== "https:" || !(u.hostname in QR_HOSTS)) return null;
  try { const d = JSON.parse(atob(new URLSearchParams(u.hash.slice(1)).get("link"))), addr = String(d.address).toLowerCase(), k = String(d.key); return /^0x[0-9a-f]{40}$/.test(addr) && validKey(k) ? { addr, key: k.startsWith("0x") ? k : "0x" + k, testnet: QR_HOSTS[u.hostname] } : null } catch { return null }
}
const loadQr = () => window.jsQR ? Promise.resolve() : new Promise((ok, ko) => { const e = document.createElement("script"); e.src = "jsqr.js"; e.onload = ok; e.onerror = () => ko(new Error("lecteur")); document.head.append(e) });
function decode(src, w, h, max) { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); const i = x.getImageData(0, 0, c.width, c.height); return window.jsQR(i.data, i.width, i.height)?.data || "" }
function askQr() {
  let stream = null, off = false; const say = (t, bad) => { const e = $("qrm"); if (e) { e.textContent = t; e.className = bad ? "short" : "mut" } };
  const found = txt => { const d = readLink(txt); if (!d) { say("Ce QR code n'est pas un QR de connexion Hyperliquid.", true); return false } off = true; linkAccount(d); return true };
  sheet({ title: "Scanner le QR code Hyperliquid", close() { off = true; stream?.getTracks().forEach(t => t.stop()); stream = null },
    html: `<p class="mut">Sur ton ordinateur, ouvre app.hyperliquid.xyz, touche l'icône ordinateur et téléphone en haut à droite, puis signe. Vise le QR code avec cet écran, pas avec l'appareil photo de l'iPhone.</p><div class="cam"><video id="qrv" playsinline muted></video></div><p class="mut" id="qrm" role="status">Ouverture de la caméra…</p><label class="ghost file">Lire une photo ou une capture du QR code<input type="file" id="qrf" accept="image/*"></label>`,
    async input(t) { if (t.id !== "qrf" || !t.files[0]) return; say("Lecture de l'image…"); try { await loadQr(); const b = await createImageBitmap(t.files[0]); let x = ""; for (const m of [900, 1600, 500]) if (x = decode(b, b.width, b.height, m)) break; t.value = ""; if (!x) return say("Aucun QR code trouvé sur cette image. Cadre-le de plus près.", true); found(x) } catch { say("Cette image n'a pas pu être lue.", true) } } });
  (async () => {
    try {
      await loadQr(); const m = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false }); if (off) return m.getTracks().forEach(t => t.stop()); stream = m;
      const v = $("qrv"); v.srcObject = m; await v.play(); say("Vise le QR code…"); let bad = "";
      const loop = () => { if (off || !stream) return; if (v.videoWidth) { const x = decode(v, v.videoWidth, v.videoHeight, 720); if (x && x !== bad && found(x)) return; if (x) bad = x } setTimeout(loop, 180) }; loop();
    } catch (e) { say(e.name === "NotAllowedError" ? "Caméra refusée. Autorise-la dans les réglages du téléphone, ou utilise une photo du QR code." : "Caméra indisponible. Utilise une photo du QR code.", true) }
  })();
}
async function linkAccount(d) {
  const a = addressOf(d.key), base = d.testnet ? TEST : MAIN, warn = t => sheet({ title: "Connexion impossible", html: `<p>${t}</p>` });
  if (a === d.addr) return warn("Ce QR code contient la clé d'un wallet principal. Elle n'a pas été enregistrée.");
  sheet({ title: "Vérification…", html: `<p class="mut">Hyperliquid confirme la clé.</p>` }); const mine = sh; let ag = null, up = false;
  for (let i = 0; i < 3 && !ag; i++) { if (i) await new Promise(r => setTimeout(r, 1500)); try { ag = (await post({ type: "extraAgents", user: d.addr }, 20, true, base)).find(x => String(x.address).toLowerCase() === a && x.validUntil > Date.now()); up = true } catch {} }
  if (sh !== mine) return;   // panneau fermé entre-temps
  if (!ag) return warn(up ? "Cette clé n'est pas ou plus active sur ce compte. Affiche un nouveau QR code sur le site et recommence." : "Hyperliquid ne répond pas : rien n'a été enregistré.");
  sheet({ title: "Connecter ce compte ?", local: true, label: "Connecter", html: kv([["Compte", short(d.addr)], ["Clé", esc(ag.name || "sans nom")], ["Valable jusqu'au", new Date(ag.validUntil).toLocaleDateString("fr-FR")], ["Réseau", d.testnet ? "Testnet, argent fictif" : "Mainnet, argent réel"], cfg.addr && cfg.addr !== d.addr ? ["Remplace", short(cfg.addr), "warn"] : null]) + `<p class="mut">Cette clé ne peut pas retirer de fonds, mais elle peut passer des ordres : protège-la avec le verrou Face ID. Elle reste sur ce téléphone.</p>`,
    go() { cfg.addr = d.addr; cfg.testnet = d.testnet; store.set("cfg", cfg); saveKey(d.key); resetMe(); toast("Compte connecté"); go("ordre"); feeds(); loadMe(true); selectCoin(ticket.coin) } });
}

// ---------- gestes ----------
function go(h) { if (route() === h) render(true); else location.hash = h }
function btcLink() {   // une notification de gros mouvement ouvre #ordre:MARCHE : on passe le ticket sur ce marché (nom simple uniquement), et on le dit
  const m = /^#ordre:([A-Za-z0-9]{1,12})$/.exec(location.hash); if (!m) return; const c = m[1]; history.replaceState(null, "", "#ordre"); scroll.ordre = 0; ticket.src = "";
  if (ticket.coin !== c) { Object.assign(ticket, { coin: c, px: "", trig: "", tp: "", sl: "", s0: "", s1: "", lev: "", size: "", pct: 0, act: "" }); store.set("coin", c); aad = null; grp = 0; book2 = { coin: "", b: [], a: [], t: 0 }; tape = { coin: "", l: [] }; setTimeout(() => toast("Ticket ouvert sur " + c), 300) }
}
function enter() { const r = route(); feeds(); if (r === "compte" || r === "ordre" || r === "reglages") loadMe(!me.t || Date.now() - me.t > 6e4); if (r === "ordre") selectCoin(ticket.coin); else if (r === "choix") openPicker(); }
addEventListener("hashchange", () => { btcLink(); closeSheet(); render(true); enter() });
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data?.inbox) loadInbox(); if (e.data?.ready) maybeUpdate(); const o = e.data?.open; if (typeof o === "string" && (o === "#trades" || /^#ordre:[A-Za-z0-9]{1,12}$/.test(o)) && location.hash !== o) location.hash = o });   // notification touchée alors que l'app est déjà ouverte
$("refresh").onclick = () => { const r = route(); if (r === "compte" || r === "reglages") { softT = 0; loadMe(true) } else if (r === "choix") { mkErr = ""; cur().mk = {}; stamp(); openPicker() } else if (r === "ordre") { delete cur().mk[dexOf(ticket.coin)]; selectCoin(ticket.coin) } else { refreshPos(); refreshFills(true) } };
function setFav(c) { favs = favs.includes(c) ? favs.filter(x => x !== c) : [...favs, c]; store.set("favs", favs) }
$("view").addEventListener("click", e => {
  const bk = e.target.closest(".bk .br"); if (bk?.dataset.px) { const m = market(ticket.coin), p = raw(rp(+bk.dataset.px, m)); if (ticket.type === "scale") ticket.type = "limit"; if (needTrig() && !needPx()) ticket.trig = p; else { if (!needPx()) ticket.type = "limit"; ticket.px = p } $("tform").innerHTML = vForm(); return calc() }
  const b = e.target.closest("button"); if (!b) return; const g = b.parentElement.id, v = b.dataset.v, d = b.dataset;
  if (d.fav) { setFav(d.fav); return paintPick() }
  if (d.coin) { scroll.ordre = 0; ticket.src = ""; selectCoin(d.coin); return go("ordre") }
  if (d.trade) { scroll.ordre = 0; ticket.src = ""; selectCoin(d.trade); if (route() === "ordre") scrollTo(0, 0); return go("ordre") }
  if (d.close) return askClose(d.close, d.k); if (d.rev) return askReverse(d.rev); if (d.tpsl) return askTpsl(d.tpsl); if (d.margin) return askMargin(d.margin);
  if (d.cancel) return askCancel(d.cancel, d.c); if (d.edit) return askEdit(d.edit); if (d.twap) return askTwap(d.twap, d.c);
  if (d.copy) {
    const [a, c] = d.copy.split("|"), t = curTrader(), p = t && book(t).ps.find(p => p.a === a && p.c === c); if (!p) return;
    scroll.ordre = 0; Object.assign(ticket, { side: Math.sign(p.sz), type: "market", size: "", pct: 0, ro: false }); const s = `Copie de ${name(t)} : ${coin(c)} ${side(p.sz)} ${p.lev ?? "?"}x, ${usd(p.v)}, entrée ${px(p.e)}. Choisis ta taille.`;
    selectCoin(c).then(() => { const m = market(c); if (m && p.lev) { ticket.lev = String(Math.min(p.lev, m.max)); if (route() === "ordre") render(true) } }); ticket.src = s;
    return go("ordre");
  }
  if (b.classList.contains("grpb")) return pickGroup();
  if (b.id === "unit" || b.classList.contains("unitb")) { const m = market(ticket.coin), ref = refPx(m), x = num(ticket.size); ticket.unit = ticket.unit === "coin" ? "usd" : "coin"; store.set("unit", ticket.unit); if (x > 0) ticket.size = raw(ticket.unit === "coin" ? roundSz(x / ref, m.d) : +(x * ref).toFixed(2)); $("tform").innerHTML = vForm(); calc(); return paintBook() }
  if (d.fill === "mid") { const m = market(ticket.coin); ticket.px = raw(rp(m.mid, m)); $("lpx").value = ticket.px; return calc() }
  const act = { pushbtn: pushToggle, qrb: askQr, lockb: lockToggle, pick: () => go("choix"), review, levb: askLever, levb2: askLever, pro: pickPro, closeall: askCloseAll, cancelall: askCancelAll, fav: () => { setFav(ticket.coin); paintHeadBox() }, emab: () => { store.set("ema", ema = !ema); paintPanel() }, tallb: () => { tall = !tall; paintPanel() },
    delkey: () => { saveKey(""); me.agents = null; render(true) }, del: () => { const t = curTrader(); extra = extra.filter(x => x.id !== t.id); store.set("extra", extra); buildTraders(store.get("links", [])); go("traders") } }[b.id];
  if (act) return act();
  if (g === "ptab") { ptab = v; return paintPanel() } if (g === "iv") { store.set("iv", iv = v); paintPanel(); feeds(); return loadCandles() }
  if (g === "atab") { atab = v; paintAcct(); if (v === "funding" || v === "hist") loadExtra(v); return }
  if (g === "cat") pickCat = v; else if (g === "msort") { pickSort = v; b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); return paintPick() }
  else if (g === "sort") store.set("sort", sort = v); else if (g === "period") period = v;
  else if (g === "tv") return go(v);
  else if (g === "side") ticket.side = +v; else if (g === "otype") ticket.type = v;
  else if (g === "slip") { cfg.slip = +v; store.set("cfg", cfg) }
  else if (g === "qamt") { quick.sel = +v; qMsg = { text: "", ok: true }; store.set("quick", quick) }
  else if (g === "quick") {
    if (v === "0") { quick.on = false; store.set("quick", quick) }
    else if (!quick.on) { const e = $("qerr"), bad = !quick.amts.length ? "Enregistre d'abord au moins un montant." : !key ? "Ajoute d'abord ta clé API." : ""; e.hidden = !bad; e.textContent = bad; if (bad) return;
      return sheet({ title: "Activer les ordres en un geste ?", html: `<p>Sur l'écran Trade, maintenir Long ou Short une demi-seconde enverra aussitôt un ordre au marché de ${quick.amts.map(usd).join(", ")}${quick.amts.length > 1 ? " (au choix)" : ""}, avec de l'argent réel hors testnet, sans écran de vérification.</p><p class="mut">Tous les autres ordres gardent leur écran de vérification.</p>`, label: "Activer", local: true, go: () => { quick.on = true; store.set("quick", quick); render(true) } }) }
  }
  else if (g === "net") { if ((v === "test") === cfg.testnet) return; cfg.testnet = v === "test"; store.set("cfg", cfg); resetMe(); feeds(); loadMe(true) }
  else return;
  render(true); if (g === "side" && ticket.pct) fromPct();
});
$("view").addEventListener("pointerdown", e => { const w = e.target.closest?.(".spw"); if (!w) return; scrubW = w; try { w.setPointerCapture(e.pointerId) } catch {} scrubAt(w, e.clientX) });
$("view").addEventListener("pointermove", e => { if (scrubW) return scrubAt(scrubW, e.clientX); const w = e.pointerType === "mouse" && e.target.closest?.(".spw"); if (w) { scrubAt(w, e.clientX); w.onpointerleave = () => w.querySelectorAll(".spl,.spd,.spt").forEach(x => x.hidden = true) } });
for (const ev of ["pointerup", "pointercancel"]) $("view").addEventListener(ev, scrubEnd);
// appui maintenu des ordres en un geste : glisser hors du bouton ou relâcher avant la fin annule
$("view").addEventListener("pointerdown", e => {
  const b = e.target.closest?.(".qb"); if (!b || qHold) return; e.preventDefault();
  if (qBusy || busy || Date.now() - qT < 1500) return;
  qHold = { b, id: e.pointerId, coin: ticket.coin, tm: setTimeout(qFire, HOLD) }; b.classList.add("hold"); try { b.setPointerCapture(e.pointerId) } catch {}
});
$("view").addEventListener("pointermove", e => { if (!qHold || e.pointerId !== qHold.id) return; const r = qHold.b.getBoundingClientRect(); if (e.clientX < r.left - 16 || e.clientX > r.right + 16 || e.clientY < r.top - 16 || e.clientY > r.bottom + 16) qStop(true) });
for (const ev of ["pointerup", "pointercancel"]) $("view").addEventListener(ev, e => { if (qHold && e.pointerId === qHold.id) qStop(true) });
addEventListener("blur", () => qStop()); document.addEventListener("visibilitychange", () => { if (document.hidden) qStop() });
$("view").addEventListener("contextmenu", e => { if (e.target.closest?.(".qb")) e.preventDefault() });
const FIELD = { size: "size", lpx: "px", trig: "trig", tp: "tp", sl: "sl", s0: "s0", s1: "s1", scn: "n", skew: "skew", tmin: "min", gap: "gap", actp: "act" };
$("view").addEventListener("input", e => {
  const t = e.target, k = FIELD[t.id];
  if (k && route() === "ordre") { ticket[k] = t.value; if (k === "size") toPct(); return calc() }
  if (t.id === "pct") { ticket.pct = +t.value; return fromPct() }
  if (t.id === "q") { pickQ = t.value; paintPick() }
});
$("view").addEventListener("change", e => {
  const t = e.target;
  if (t.id === "tif") ticket.tif = t.value; else if (t.id === "rnd") ticket.rnd = t.checked;
  else if (t.id === "ro" || t.id === "tpslb") { ticket[t.id === "ro" ? "ro" : "tpsl"] = t.checked; $("tform").innerHTML = vForm(); if (ticket.pct) fromPct(); calc(); paintBook() }
});
$("view").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target.id, say = (id, m) => { $(id).hidden = !m; $(id).textContent = m };
  if (f === "ren") { const t = curTrader(), v = $("newname").value.trim(); v ? names[t.id] = v : delete names[t.id]; store.set("names", names); document.activeElement.blur(); return render(true) }
  if (f === "setaddr") {
    const a = $("myaddr").value.trim().toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(a)) return say("addrerr", "Cette adresse n'est pas valide : 0x suivi de 40 caractères.");
    if (a === keyAddr) return say("addrerr", "Cette adresse est celle de ta clé API. Indique l'adresse de ton compte principal.");
    cfg.addr = a; store.set("cfg", cfg); resetMe(); document.activeElement.blur(); render(true); feeds(); return loadMe(true);
  }
  if (f === "setkey") {
    const k = $("apikey").value.replace(/[\s"'\u200b]/g, "");
    if (/^(0x)?[0-9a-fA-F]{40}$/.test(k)) return say("keyerr", "C'est l'adresse de la clé API (40 caractères), pas sa clé privée. La clé privée fait 64 caractères : Hyperliquid l'affiche une seule fois, au moment où tu crées la clé. Si tu ne l'as plus, crée une nouvelle clé.");
    if (!validKey(k)) return say("keyerr", `Cette clé n'est pas valide : il faut 64 caractères hexadécimaux (0 à 9, a à f), avec ou sans 0x. Reçu : ${k.replace(/^0x/, "").length} caractères.`);
    const a = addressOf(k); if (a === cfg.addr) return say("keyerr", "C'est la clé de ton wallet principal. Ne l'enregistre pas ici : crée une clé API sur app.hyperliquid.xyz/API.");
    saveKey(k.startsWith("0x") ? k : "0x" + k); softT = 0; $("apikey").value = ""; document.activeElement.blur(); render(true); return loadMe(true);
  }
  if (f === "setquick") {
    const tok = $("qamts").value.trim().split(/[\s;]+/).filter(Boolean), amts = tok.map(x => { const k = /^(\d+(?:[.,]\d+)?)([kKmM]?)$/.exec(x); return k ? Math.round(parseFloat(k[1].replace(",", ".")) * ({ k: 1e3, m: 1e6 }[k[2].toLowerCase()] || 1)) : NaN });
    const bad = tok.length > 3 ? "Trois montants au plus." : amts.some(x => !(x >= 10 && x <= 1e9)) ? "Écris chaque montant sans espace, en dollars : 250000, 250k ou 2M (de 10 $ à 1 Md$)." : "";
    say("qerr", bad); if (bad) return;
    quick.amts = [...new Set(amts)]; quick.sel = 0; if (!quick.amts.length) quick.on = false; store.set("quick", quick); document.activeElement.blur(); toast(quick.amts.length ? "Montants enregistrés : " + quick.amts.map(usd).join(", ") : "Montants effacés, ordres en un geste désactivés"); return render(true);
  }
  if (f !== "add") return;
  const a = $("addr").value.trim().toLowerCase(), bad = !/^0x[0-9a-f]{40}$/.test(a) ? "Cette adresse n'est pas valide : 0x suivi de 40 caractères." : traders.some(t => t.accts.includes(a)) ? "Ce compte est déjà suivi." : "";
  say("adderr", bad); if (bad) return;
  extra.push({ id: a, addr: a }); store.set("extra", extra); const n = $("nick").value.trim(); if (n) { names[a] = n; store.set("names", names) }
  buildTraders(store.get("links", [])); document.activeElement.blur(); location.hash = "t-" + (traders.length - 1);
  Promise.allSettled([loadPos(a, "", true), loadPos(a, "xyz", true), loadFills(a, true)]).then(() => { mergeFeed(); render() });
});

// ---------- notifications de l'app (Web Push) ----------
// L'app s'abonne, chiffre son abonnement pour la clé d'envoi (seule la tâche GitHub « Alertes traders » peut le lire) et le remet par une demande
// (issue) ouverte sur le dépôt avec le compte GitHub du propriétaire : la tâche n'accepte que les siennes. Aucun service tiers.
let push = { can: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window, on: false, link: "", busy: false, err: "" }, pushCfg = null, pushTm = 0;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const ub64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const pushCfgLoad = async () => pushCfg ||= await (await fetch("push.json", { cache: "no-store" })).json();
const pushTitle = () => "Abonnement notifications " + store.get("pushI", "");
async function pushSeal(text, vapid) {   // ECDH P-256 avec la clé publique d'envoi, HKDF, AES-GCM : clé éphémère (65 octets), iv (12), chiffré
  const S = crypto.subtle, eph = await S.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), epub = new Uint8Array(await S.exportKey("raw", eph.publicKey));
  const bits = await S.deriveBits({ name: "ECDH", public: await S.importKey("raw", b64u(vapid), { name: "ECDH", namedCurve: "P-256" }, false, []) }, eph.privateKey, 256);
  const key = await S.deriveKey({ name: "HKDF", hash: "SHA-256", salt: epub, info: new TextEncoder().encode("hl-trading abonnement v1") }, await S.importKey("raw", bits, "HKDF", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await S.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)));
  const out = new Uint8Array(77 + ct.length); out.set(epub); out.set(iv, 65); out.set(ct, 77); return ub64(out);
}
async function pushLink(sub, c) {   // adresse de la demande GitHub déjà remplie
  const j = sub.toJSON(), id = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(j.endpoint)))].slice(0, 4).map(x => x.toString(16).padStart(2, "0")).join("");
  if (store.get("pushI", "") !== id) { store.set("pushI", id); store.set("pushT", 0); store.set("pushOk", 0) }
  const body = "Abonnement chiffré de l'app HL Trading. Touche « Create » sans rien modifier.\n\n" + await pushSeal(JSON.stringify({ endpoint: j.endpoint, keys: j.keys }), c.vapid);
  return `https://github.com/${c.repo}/issues/new?title=${encodeURIComponent(pushTitle())}&body=${encodeURIComponent(body)}`;
}
async function pushCheck(n = 0) {   // la tâche GitHub ferme la demande une fois l'appareil enregistré
  clearTimeout(pushTm); if (push.on || !push.link || !store.get("pushT", 0)) return;
  try {
    const c = await pushCfgLoad(), r = await fetch(`https://api.github.com/repos/${c.repo}/issues?state=all&per_page=30`, { cache: "no-store" });
    const it = r.ok && (await r.json()).find(x => x.title === pushTitle());
    if (it && it.state === "closed") {
      if (it.state_reason === "not_planned") { store.set("pushT", 0); push.err = "L'enregistrement a échoué côté GitHub. Touche « Enregistrer sur GitHub » pour réessayer." }
      else { store.set("pushOk", Date.now()); push.on = true; push.err = "" }
      if (route() === "trades") render(true); return;
    }
  } catch {}
  if (n < 9 && !document.hidden) pushTm = setTimeout(() => pushCheck(n + 1), 2e4);
}
async function pushInit() {
  if (!push.can) return;
  try {
    const reg = await navigator.serviceWorker.register("sw.js"); let sub = await reg.pushManager.getSubscription(); const c = await pushCfgLoad(), k = sub?.options?.applicationServerKey;
    if (sub && (k ? ub64(k) : store.get("pushK", "")) !== c.vapid) { await sub.unsubscribe(); sub = null; store.set("pushT", 0); store.set("pushOk", 0); push.err = "La clé d'envoi des notifications a changé : réactive-les ici." }   // l'ancien abonnement ne recevrait plus rien
    push.link = sub ? await pushLink(sub, c) : ""; push.on = !!sub && store.get("pushOk", 0) > 0;
    pushCheck();
  } catch {}
  if (route() === "trades") render();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { pushCheck(); loadStats() } });
let statsBusy = false;
async function loadStats() {   // lu au plus toutes les 6 heures dans la demande GitHub dont le numéro est dans push.json ; seule celle écrite par la tâche est acceptée
  if (statsBusy || Date.now() - stats.t < (stats.d?.eq ? 6 * 36e5 : 6e4)) return; statsBusy = true;
  try {
    const c = await pushCfgLoad(); if (!c.stats) return;
    const r = await fetch(`https://api.github.com/repos/${c.repo}/issues/${c.stats}`, { cache: "no-store" }); if (!r.ok) throw 0;
    const x = await r.json(), m = x.user?.login === "github-actions[bot]" && /```json\n([\s\S]*?)\n```/.exec(x.body || ""), d = m && JSON.parse(m[1]);
    if (!d || d.v !== 1 || typeof d.traders !== "object" || !d.traders) throw 0;
    for (const s of Object.values(d.traders)) if (![s.n, s.w, s.gw, s.gl, s.since, ...s.l, ...s.s].every(Number.isFinite)) throw 0;
    if (d.eq != null && (typeof d.eq !== "object" || !Object.values(d.eq).every(Number.isFinite))) throw 0;
    stats = { t: Date.now(), d }; store.set("stats", stats); mergeFeed(); render();
  } catch { stats.t = stats.d?.eq ? Date.now() - 6 * 36e5 + 6e5 : Date.now() }   // illisible : nouvel essai dans 10 minutes (1 minute tant que les seuils manquent), on garde les chiffres précédents
  finally { statsBusy = false }
}
loadStats();
document.addEventListener("click", e => { if (e.target.closest?.("#pushgh")) { store.set("pushT", Date.now()); push.err = ""; setTimeout(() => { render(true); pushCheck() }, 1500) } }, true);
async function pushToggle() {
  if (push.busy) return; push.busy = true; push.err = ""; let step = "autorisation";
  const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, ko) => setTimeout(() => ko(new Error("délai dépassé")), 1e4))]);
  try {
    if (push.on || push.link) { const cur = await (await ready()).pushManager.getSubscription(); if (cur) await cur.unsubscribe(); push.on = false; push.link = ""; clearTimeout(pushTm); store.set("pushT", 0); store.set("pushOk", 0) }
    else {
      if (await Notification.requestPermission() !== "granted") throw stop("Les notifications sont refusées pour cette app. Autorise-les dans les réglages du téléphone, puis réessaie.");
      step = "préparation"; const pm = (await ready()).pushManager, c = await pushCfgLoad(), opt = { userVisibleOnly: true, applicationServerKey: b64u(c.vapid) };
      step = "abonnement Apple"; let sub;
      try { sub = await pm.subscribe(opt) } catch { await (await pm.getSubscription())?.unsubscribe(); await new Promise(r => setTimeout(r, 800)); sub = await pm.subscribe(opt) }   // abonnement resté sur l'ancienne clé : on repart de zéro
      step = "chiffrement"; store.set("pushK", c.vapid); push.link = await pushLink(sub, c);
    }
  } catch (e) { push.err = e.sent === false ? e.message : `Échec à l'étape « ${step} » : ${e.name}, ${e.message}` }
  push.busy = false; render(true);
}
const pushBox = () => {
  if (!push.can) return `<p class="note">Notifications : installe l'app sur l'écran d'accueil.</p>`;
  const err = push.err ? `<br><span class="short">${esc(push.err)}</span>` : "", sentAt = store.get("pushT", 0);
  if (push.on) return `<p class="note"><button class="txt" id="pushbtn">Désactiver les notifications</button>${err}</p>`;
  if (push.link) return `<p class="note">
    <a class="txt" id="pushgh" href="${esc(push.link)}" target="_blank" rel="noopener">${sentAt ? "Rouvrir la demande GitHub" : "Enregistrer sur GitHub"}</a> · <button class="txt" id="pushbtn">Annuler</button>${err}</p>`;
  return `<p class="note"><button class="txt" id="pushbtn">Activer les notifications</button>${err}</p>`;
};

// ---------- verrou Face ID ----------
// Une passkey de l'iPhone (Face ID, ou le code de l'iPhone en secours) garde l'app. Quand l'iPhone le permet (extension PRF, iOS 18 et suivants),
// la passkey fournit un secret qui chiffre la clé API : sans Face ID, la clé enregistrée est illisible, même pour une autre page ou un autre code.
let lock = store.get("lock", null), aes = null, locked = false, lockBusy = false, lockErr = "", hiddenAt = 0, resetArm = 0, faceCtl = null;
const LOCK_AFTER = 12e4, rnd = n => crypto.getRandomValues(new Uint8Array(n)), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const aesFrom = async secret => crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: new TextEncoder().encode("hl-trading cle api v1") }, await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
async function faceGet(l, signal) {   // demande Face ID ; renvoie le secret de la passkey s'il existe
  const c = await navigator.credentials.get({ signal, publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: "public-key", id: unb64(l.id) }], userVerification: "required", timeout: 6e4, extensions: l.enc ? { prf: { eval: { first: unb64(l.salt) } } } : {} } });
  if (!(new Uint8Array(c.response.authenticatorData)[32] & 4)) throw stop("L'iPhone n'a pas vérifié ton identité.");
  const x = c.getClientExtensionResults().prf?.results?.first; return x ? new Uint8Array(x) : null;
}
function saveKey(k) {   // seul endroit où la clé API est enregistrée ; k vide = suppression
  key = k; keyAddr = k ? addressOf(k) : "";
  if (!lock?.enc) return k ? store.set("key", k) : store.del("key");
  store.del("key"); delete lock.iv; delete lock.ct; if (!k) return store.set("lock", lock);
  const iv = rnd(12); return crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(k)).then(ct => { if (key !== k) return; lock.iv = b64(iv); lock.ct = b64(ct); store.set("lock", lock) });
}
async function lockOn() {
  if (!window.PublicKeyCredential || !navigator.credentials) throw stop("Cet appareil ne propose pas Face ID aux apps web.");
  const salt = rnd(32), c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: "HL Trading", id: location.hostname }, user: { id: rnd(16), name: "HL Trading", displayName: "HL Trading" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" }, timeout: 6e4, attestation: "none", extensions: { prf: { eval: { first: salt } } } } });
  const x = c.getClientExtensionResults().prf, l = { id: b64(c.rawId), salt: b64(salt), enc: !!(x?.enabled || x?.results?.first) };
  let secret = x?.results?.first ? new Uint8Array(x.results.first) : null;
  if (l.enc && !secret) secret = await faceGet(l).catch(() => null);   // certains iPhone ne donnent le secret qu'à la seconde demande
  if (!secret) l.enc = false;
  const k = key; if (l.enc) aes = await aesFrom(secret); lock = l; store.set("lock", lock); await saveKey(k);
}
async function lockOff() { await faceGet({ ...lock, enc: false }); const k = key; lock = null; aes = null; store.del("lock"); saveKey(k) }
async function lockToggle() {
  if (lockBusy) return; lockBusy = true; lockErr = "";
  try { lock ? await lockOff() : await lockOn() } catch (e) { lockErr = e.sent === false ? e.message : e.name === "NotAllowedError" ? "Face ID annulé ou refusé. Rien n'a changé." : `Impossible : ${e.name}, ${e.message}` }
  lockBusy = false; if (route() === "reglages") render(true);
}
function lockNow() { if (!lock || locked) return; locked = true; key = ""; aes = null; if (!busy) closeSheet(); $("lockm").textContent = ""; $("lockscr").hidden = false }
async function unlock(quiet) {   // un appui sur le bouton remplace une demande restée sans réponse
  if (!locked) return; faceCtl?.abort(); const ctl = faceCtl = new AbortController(), say = t => $("lockm").textContent = t; say("");
  try {
    const secret = await faceGet(lock, ctl.signal); let k = store.get("key", "");
    if (lock.enc) { if (!secret) throw stop("Cet iPhone n'a pas rendu le secret de la passkey. Réessaie."); aes = await aesFrom(secret); k = lock.ct ? new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(lock.iv) }, aes, unb64(lock.ct))) : "" }
    if (ctl !== faceCtl || !locked) return;
    key = k; keyAddr = k ? addressOf(k) : ""; locked = false; $("lockscr").hidden = true; softT = 0; render(true); loadMe(true);
  } catch (e) { if (ctl === faceCtl && quiet !== true) say(e.sent === false ? e.message : e.name === "NotAllowedError" ? "Face ID annulé. Touche le bouton pour réessayer." : `Déverrouillage impossible : ${e.name}`) }
}
function lockReset() {   // passkey perdue : on retire le verrou, et la clé API avec
  const b = $("lockreset"); if (Date.now() - resetArm > 8e3) { resetArm = Date.now(); b.textContent = "Confirmer : retirer le verrou et effacer la clé API de ce téléphone"; return }
  lock = null; aes = null; locked = false; key = keyAddr = ""; store.del("lock"); store.del("key"); resetArm = 0; b.textContent = "Face ID ne marche plus ?"; $("lockscr").hidden = true; render(true);
}
function lockInit() { $("unlockb").onclick = () => unlock(); $("lockreset").onclick = lockReset; if (!lock) return; locked = true; key = ""; $("lockscr").hidden = false; unlock(true) }
document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenAt = Date.now(); else if (lock && !locked && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER) { lockNow(); unlock(true) } });

// ---------- rythme : seulement quand l'app est à l'écran ----------
setInterval(() => { loadStats();   // suivi : positions toutes les minutes, ordres toutes les 2 minutes
  if (document.hidden || ownRoutes.includes(route())) return;
  if (Date.now() - posT > 6e4) refreshPos();   // refreshPos relance lui-même la lecture des ordres des comptes qui ont bougé
}, 5e3);
setInterval(() => {   // secours si le flux en direct est coupé : prix toutes les 3 secondes
  const c = ticket.coin; if (document.hidden || route() !== "ordre" || !market(c)) return;
  if (Date.now() - candles.t > (live.ok() ? 3e5 : 2e4)) loadCandles();
  if (Date.now() - bboT > 6e3) refreshMids(dexOf(c)).then(() => { mkErr = ""; stamp(); tickCandle(market(c).mid); paintHead() }, () => { mkErr = "Prix en retard : Hyperliquid ne répond pas."; stamp() });
}, 3e3);
setInterval(() => { if (!document.hidden && route() === "ordre") { paintHead(); if (myPos().some(p => p.c === ticket.coin) && atab === "pos") soon("acct", paintAcct) } }, 1e3);
setInterval(() => { if (!document.hidden && route() === "choix") for (const d of ["", "xyz"]) if (cur().mk[d]) refreshMids(d).then(paintPick, () => {}) }, 6e3);
let n10 = 0;
setInterval(() => { if (!document.hidden && cfg.addr && ["compte", "ordre"].includes(route())) loadMe(++n10 % 6 === 0) }, 1e4);   // compte toutes les 10 secondes
document.addEventListener("visibilitychange", () => { if (document.hidden) return; loadInbox(); maybeUpdate(); enter(); if (!ownRoutes.includes(route()) && Date.now() - posT > 15e3) refreshPos() });

btcLink(); lockInit(); render(true); enter(); pushInit(); loadInbox(); setTimeout(maybeUpdate, 2500);
fetch(LINKS).then(r => r.json()).then(j => { store.set("links", j.liens || []); buildTraders(j.liens || []) }).catch(() => {})
  .finally(async () => { if (ownRoutes.includes(route())) await new Promise(r => setTimeout(r, 4e3));   // ton compte d'abord, le suivi des traders ensuite
    await refreshPos(); scanDexs().catch(() => {}) });
