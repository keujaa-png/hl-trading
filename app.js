import { addressOf, validKey, exchange, wire, roundPx, roundSz } from "./hl.js";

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
let used = [], active = 0; const queue = [];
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
const wanted = a => ["", "xyz", ...(dexs[a] || [])];
async function refreshPos() {
  if (posLoading) return; posLoading = true; stamp();
  const jobs = traders.flatMap(t => t.accts.flatMap(a => wanted(a).map(d => loadPos(a, d))));
  const r = await Promise.allSettled(jobs), fail = r.filter(x => x.status === "rejected").length;
  if (fail < jobs.length) { posT = Date.now(); store.set("snap", { t: posT, pos }) }
  posLoading = false;
  errT = fail === jobs.length ? "Hyperliquid ne répond pas. " + (posT ? "Les positions affichées datent de " + hm(posT) + "." : "Vérifie ta connexion, puis touche Actualiser.") : fail ? "Certains comptes n'ont pas répondu : leurs positions peuvent dater du relevé précédent." : "";
  render();
}
// une fois par jour : cherche des positions sur les autres marchés HIP-3
async function scanDexs() {
  if (Date.now() - store.get("scan", 0) < DAY) return;
  const list = (await post({ type: "perpDexs" }, 20)).filter(Boolean).map(d => d.name).filter(n => n !== "xyz");
  for (const a of traders.flatMap(t => t.accts)) await Promise.allSettled(list.map(async d => {
    await loadPos(a, d); if (pos[a + "|" + d].length) addDex(a, d); else if (!(dexs[a] || []).includes(d)) delete pos[a + "|" + d];
  }));
  store.set("scan", Date.now()); render();
}
function addDex(a, d) { if (d && d !== "xyz" && !(dexs[a] ||= []).includes(d)) { dexs[a].push(d); store.set("dexs", dexs) } }

// ---------- exécutions des traders sur 24 h ----------
const fills = {}; let fillsReady = 0, fillsT = 0, fillsLoading = false, partial = new Set();
const isPerp = c => !/^[@#+]/.test(c) && !c.includes("/");
async function loadFills(a, first) {
  const had = fills[a] || [], ids = new Set(had.map(f => f.tid)), from = Date.now() - DAY;
  let st = had.length ? had.at(-1).time : from, all = had.filter(f => f.time >= from), n = 0;
  for (; n < 8; n++) {
    const b = await post({ type: "userFillsByTime", user: a, startTime: Math.floor(st), aggregateByTime: true }, 20, first); used.push([Date.now(), b.length / 20]);
    for (const f of b) if (!ids.has(f.tid)) { ids.add(f.tid); if (isPerp(f.coin)) { all.push({ tid: f.tid, coin: f.coin, time: f.time, side: f.side, px: +f.px, sz: +f.sz, sp: +f.startPosition, pnl: +f.closedPnl }); if (f.coin.includes(":")) addDex(a, f.coin.split(":")[0]) } }
    if (b.length < 2000) break; st = b.at(-1).time;
  }
  n === 8 ? partial.add(a) : partial.delete(a);
  fills[a] = all;
}
async function refreshFills() {
  if (fillsLoading) return; fillsLoading = true; fillsReady = 0;
  const l = traders.flatMap(t => t.accts);
  await Promise.allSettled(l.map(a => loadFills(a).finally(() => { fillsReady++; if (route() === "trades" || fillsReady === l.length) later() })));
  fillsLoading = false; fillsT = Date.now(); mergeFeed(); render();
}
let tick; function later() { clearTimeout(tick); tick = setTimeout(() => { mergeFeed(); render() }, 400) }

// nouveaux trades : la position d'un compte sur un marché franchit 1 M$, ou change de sens à 1 M$ ou plus ; réductions et clôtures ignorées
const NEW = 1e6;
function newTrades(t) {
  const out = [];
  for (const a of t.accts) {
    const by = {}; for (const f of fills[a] || []) (by[f.coin] ||= []).push(f);
    for (const [c, fs] of Object.entries(by)) {
      fs.sort((x, y) => x.time - y.time);
      let armed = Math.abs(fs[0].sp) * fs[0].px < NEW, ev = null;
      for (const f of fs) {
        const p0 = f.sp, p1 = p0 + (f.side === "B" ? 1 : -1) * f.sz, n0 = Math.abs(p0) * f.px, n1 = Math.abs(p1) * f.px, flip = p0 * p1 < 0;
        if (flip || n0 < NEW / 2) armed = true;   // redevient « nouveau » après un retour sous 500 k$ ou un changement de sens
        if (armed && n1 >= NEW) { armed = false; out.push(ev = { k: a + "|" + c + "|" + f.tid, id: t.id, a, c, d: Math.sign(p1), f: flip && n0 >= NEW / 2, t: f.time, n: n1, p: f.px }) }
        else if (ev && Math.sign(p1) === ev.d && f.time - ev.t <= 36e5 && n1 > ev.n) ev.n = n1;   // taille atteinte dans l'heure qui suit
      }
    }
  }
  return out;
}
function mergeFeed() {   // l'historique reste sur ce téléphone, 14 jours
  const have = new Map(feed.map(e => [e.k, e])), n = feed.length; let ch = false;
  for (const e of traders.flatMap(newTrades)) { const o = have.get(e.k); if (!o) { feed.push(e); have.set(e.k, e); ch = true } else if (e.n > o.n) { o.n = e.n; ch = true } }
  feed = feed.filter(e => e.t >= Date.now() - 14 * DAY).sort((x, y) => y.t - x.t).slice(0, 300);
  if (ch || feed.length !== n) store.set("feed", feed);
}

// ---------- marchés (pour les ordres) ----------
const N = { false: { dex: null, mk: {} }, true: { dex: null, mk: {} } }, cur = () => N[!!cfg.testnet];
let mkErr = "";
async function dexNames() { const c = cur(); return c.dex ||= (await post({ type: "perpDexs" }, 20, true, net())).map(d => d ? d.name : "") }
async function loadMarkets(dex) {
  const c = cur(), di = (await dexNames()).indexOf(dex); if (di < 0) throw new Error("dex");
  const [meta, ctx] = await post({ type: "metaAndAssetCtxs", ...(dex ? { dex } : {}) }, 20, true, net());
  c.mk[dex] = { t: Date.now(), list: meta.universe.map((u, i) => ({   // n° d'actif : rang sur le dex principal, 100000 + 10000 × rang du dex + rang sinon
    name: u.name, d: u.szDecimals, max: u.maxLeverage, iso: !!u.onlyIsolated || /isolated|nocross/i.test(u.marginMode || ""), off: !!u.isDelisted, id: di ? 100000 + di * 10000 + i : i,
    mid: +(ctx[i].midPx ?? ctx[i].markPx), prev: +ctx[i].prevDayPx, vol: +ctx[i].dayNtlVlm })) };
}
const dexOf = c => c.includes(":") ? c.split(":")[0] : "";
const market = c => cur().mk[dexOf(c)]?.list.find(m => m.name === c);
async function refreshMids(dex, how = true) {
  const d = await post({ type: "allMids", ...(dex ? { dex } : {}) }, 2, how, net()), k = cur().mk[dex]; if (!k) return;
  for (const m of k.list) if (d[m.name] != null) m.mid = +d[m.name];
  k.t = Date.now();
}
async function needMarket(c) { if (!market(c)) await loadMarkets(dexOf(c)); return market(c) }

// ---------- ton compte ----------
const fresh = () => ({ pos: {}, sum: {}, spot: null, orders: [], fills: null, agents: null, t: 0, err: "" });
let me = fresh(), meGen = 0, meBusy = false, meWant = null, aad = null;
function resetMe() { meGen++; me = fresh(); aad = null; mkErr = "" }
const myPos = () => Object.values(me.pos).flat().sort((x, y) => y.v - x.v);
async function loadMe(full) {
  if (!cfg.addr) return;
  if (meBusy) { meWant = full || meWant; return }
  meBusy = true; const g = meGen, a = cfg.addr, b = net(), u = d => ({ user: a, ...(d ? { dex: d } : {}) });
  try {
    const all = await dexNames(); full ||= !me.t;
    const dl = full ? all : [...new Set(["", ...Object.keys(me.pos).filter(d => me.pos[d].length)])];
    const st = await Promise.all(dl.map(d => post({ type: "clearinghouseState", ...u(d) }, 2, true, b)));
    let x = null;
    if (full) {
      const od = [...new Set(["", "xyz", ...dl.filter((d, i) => st[i].assetPositions?.length)])].filter(d => all.includes(d));
      x = await Promise.all([post({ type: "spotClearinghouseState", user: a }, 2, true, b), post({ type: "userFills", user: a, aggregateByTime: true }, 20, true, b),
        key ? post({ type: "extraAgents", user: a }, 20, true, b) : null, ...od.map(d => post({ type: "frontendOpenOrders", ...u(d) }, 20, true, b))]);
    }
    if (g !== meGen) return;
    dl.forEach((d, i) => { me.pos[d] = mapPos(st[i]); me.sum[d] = { v: +st[i].marginSummary.accountValue, m: +st[i].marginSummary.totalMarginUsed, w: +st[i].withdrawable } });
    if (x) {
      const c = (x[0].balances || []).find(b => b.coin === "USDC"); me.spot = c ? { total: +c.total, hold: +c.hold } : null;
      me.fills = x[1].filter(f => isPerp(f.coin)).sort((p, q) => q.time - p.time).slice(0, 20); me.agents = x[2]; me.orders = x.slice(3).flat();
    }
    me.t = Date.now(); me.err = "";
  } catch { if (g === meGen) me.err = "Hyperliquid ne répond pas. " + (me.t ? "Ton compte affiché date de " + hms(me.t) + "." : "Touche Actualiser pour réessayer.") }
  finally { meBusy = false }
  if (route() === "compte") render();
  if (meWant !== null) { const w = meWant; meWant = null; loadMe(w) }
}

// ---------- graphique en chandeliers ----------
const IV = { "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 };
let iv = store.get("iv", "15m"), candles = { k: "", list: [], t: 0 }, cBusy = "";
async function loadCandles() {
  const c = ticket.coin, k = c + "|" + iv + "|" + cfg.testnet, now = Date.now(); if (cBusy === k) return; cBusy = k;
  if (candles.k !== k) { candles = { k, list: [], t: 0 }; drawChart() }
  try {
    const d = await post({ type: "candleSnapshot", req: { coin: c, interval: iv, startTime: now - 90 * IV[iv], endTime: now } }, 22, true, net());
    if (candles.k === k) { candles.list = d.map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c })); candles.t = now; candles.err = false }
  } catch { if (candles.k === k) { candles.err = true; candles.t = now } }
  if (cBusy === k) cBusy = ""; drawChart();
}
function drawChart() {
  const el = $("chart"); if (!el) return;
  const m = market(ticket.coin), l = candles.k.startsWith(ticket.coin + "|") ? candles.list.slice(-80) : [];
  const W = Math.round(el.getBoundingClientRect().width) || 343, H = 230, R = 64, pw = W - R, ph = H - 28;
  el.setAttribute("viewBox", `0 0 ${W} ${H}`);
  if (!l.length) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mut)" font-size="14">${candles.err ? "Graphique indisponible pour le moment" : "Lecture du graphique…"}</text>`; return }
  const last = l.at(-1); if (m?.mid > 0 && Date.now() - last.t < 2 * IV[iv]) { last.c = m.mid; last.h = Math.max(last.h, m.mid); last.l = Math.min(last.l, m.mid) }
  const mine = cfg.addr ? myPos().find(p => p.c === ticket.coin) : null;
  let lo = Math.min(...l.map(x => x.l)), hi = Math.max(...l.map(x => x.h)); const pad = (hi - lo || hi * 0.01) * 0.06; lo -= pad; hi += pad;
  const y = v => +(6 + ph * (hi - v) / (hi - lo)).toFixed(1), st = pw / l.length, bw = Math.max(1, st * 0.62), fmt = v => v.toLocaleString("fr-FR", { maximumSignificantDigits: 5 });
  const grid = [0.1, 0.37, 0.63, 0.9].map(f => { const v = hi - (hi - lo) * f; return `<line x1="0" x2="${pw}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pw + 6}" y="${y(v) + 4}" fill="var(--mut)" font-size="12">${fmt(v)}</text>` }).join("");
  const body = l.map((x, i) => { const cx = +(st * i + st / 2).toFixed(1), col = `var(--${x.c >= x.o ? "long" : "short"})`;
    return `<line x1="${cx}" x2="${cx}" y1="${y(x.h)}" y2="${y(x.l)}" stroke="${col}"/><rect x="${(cx - bw / 2).toFixed(1)}" y="${y(Math.max(x.o, x.c))}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(y(x.o) - y(x.c))).toFixed(1)}" fill="${col}"/>` }).join("");
  const when = t => { const d = new Date(t); return IV[iv] >= 144e5 ? d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : IV[iv] >= 36e5 ? `${d.getDate()}/${d.getMonth() + 1} ${hm(t)}` : hm(t) };
  const times = [0.16, 0.5, 0.84].map(f => `<text x="${Math.round(pw * f)}" y="${H - 5}" text-anchor="middle" fill="var(--mut)" font-size="12">${when(l[Math.round((l.length - 1) * f)].t)}</text>`).join("");
  const mark = (v, col, txt) => v > lo && v < hi ? `<line x1="0" x2="${pw}" y1="${y(v)}" y2="${y(v)}" stroke="${col}" stroke-dasharray="4 3"/><rect x="${pw}" y="${y(v) - 9}" width="${R}" height="18" fill="${col}"/><text x="${pw + 6}" y="${y(v) + 4}" fill="var(--bg)" font-size="12" font-weight="600">${txt}</text>` : "";
  el.innerHTML = grid + body + times + (mine ? mark(mine.e, "var(--ink)", "Entrée") : "") + mark(last.c, `var(--${last.c >= last.o ? "long" : "short"})`, fmt(last.c));
}

// ---------- ticket d'ordre ----------
let ticket = { coin: store.get("coin", "BTC"), side: 1, type: "market", usd: "", px: "", lev: "", cross: true, ro: false, tp: "", sl: "", src: "" }, pickQ = "";
async function selectCoin(c) {
  if (c !== ticket.coin) { ticket.coin = c; ticket.px = ticket.tp = ticket.sl = ""; ticket.lev = ""; aad = null; store.set("coin", c) }
  const k = cur().mk[dexOf(c)];
  if (!k || Date.now() - k.t > 6e4) { try { await loadMarkets(dexOf(c)); mkErr = market(c) ? "" : "Ce marché n'existe pas sur ce réseau." } catch { mkErr = "Hyperliquid ne répond pas. Touche Actualiser pour réessayer." } }
  if (c === ticket.coin) { render(); loadAad(); loadCandles() }
}
async function loadAad() {   // levier actuel et marge disponible sur ce marché
  const c = ticket.coin; if (!cfg.addr) return;
  try {
    const d = await post({ type: "activeAssetData", user: cfg.addr, coin: c }, 20, true, net()); if (c !== ticket.coin) return;
    aad = { coin: c, lev: d.leverage.value, cross: d.leverage.type === "cross", avail: d.availableToTrade.map(Number) };
    if (!ticket.lev) { ticket.lev = String(aad.lev); ticket.cross = aad.cross; if (route() === "ordre") render() } else live();
  } catch {}
}
const num = s => { const x = parseFloat(String(s).replace(/\s/g, "").replace(",", ".")); return isFinite(x) ? x : 0 };
function buildOrder() {
  const m = market(ticket.coin); if (!m) return { err: "Marché introuvable." };
  if (m.off) return { err: "Ce marché est retiré de la cote." };
  const buy = ticket.side > 0, lim = ticket.type === "limit", u = num(ticket.usd), ref = lim ? roundPx(num(ticket.px), m.d) : m.mid;
  if (!(ref > 0)) return { err: lim ? "Indique un prix limite." : "Prix du marché indisponible." };
  const sz = u > 0 ? roundSz(u / ref, m.d) : 0;
  if (!(sz > 0) || sz * ref < 10) return { err: "La taille minimale d'un ordre est de 10 $." };
  const lev = Math.round(num(ticket.lev)), tp = num(ticket.tp), sl = num(ticket.sl);
  if (!ticket.ro && !(lev >= 1 && lev <= m.max)) return { err: `Le levier doit être compris entre 1 et ${m.max}.` };
  if (ticket.ro && (tp || sl)) return { err: "Un ordre en réduction seule ne prend pas de take profit ni de stop loss." };
  if (tp && (buy ? tp <= ref : tp >= ref)) return { err: `Le take profit doit être ${buy ? "au-dessus" : "en dessous"} du prix d'entrée.` };
  if (sl && (buy ? sl >= ref : sl <= ref)) return { err: `Le stop loss doit être ${buy ? "en dessous" : "au-dessus"} du prix d'entrée.` };
  return { m, buy, lim, sz, ref, lev, cross: m.iso ? false : ticket.cross, ro: ticket.ro, tp, sl };
}
const stop = m => Object.assign(new Error(m), { sent: false });   // erreur avant l'envoi : rien n'est parti
async function freshMid(m) { try { await refreshMids(dexOf(m.name), "now") } catch { throw stop("Hyperliquid ne répond pas : rien n'a été envoyé.") } if (!(m.mid > 0)) throw stop("Prix du marché indisponible : rien n'a été envoyé.") }
const send = action => exchange(net(), key, action, cfg.testnet);
async function sendOrder(o) {
  const m = o.m, s = cfg.slip / 100;
  if (!o.ro && !(aad && aad.coin === m.name && aad.lev === o.lev && aad.cross === o.cross)) {
    let r; try { r = await send({ type: "updateLeverage", asset: m.id, isCross: o.cross, leverage: o.lev }) } catch { throw stop("Hyperliquid ne répond pas : l'ordre n'a pas été envoyé.") }
    if (r.status !== "ok") throw stop("Levier refusé, ordre non envoyé : " + (typeof r.response === "string" ? r.response : JSON.stringify(r.response)));
  }
  let p = o.ref; if (!o.lim) { await freshMid(m); p = m.mid * (o.buy ? 1 + s : 1 - s) }
  const one = (buy, px, ro, t) => ({ a: m.id, b: buy, p: wire(roundPx(px, m.d)), s: wire(o.sz), r: ro, t });
  const trig = (tpx, tpsl) => one(!o.buy, tpx * (o.buy ? 0.9 : 1.1), true, { trigger: { isMarket: true, triggerPx: wire(roundPx(tpx, m.d)), tpsl } });
  const orders = [one(o.buy, p, o.ro, { limit: { tif: o.lim ? "Gtc" : "Ioc" } })];
  if (o.tp) orders.push(trig(o.tp, "tp")); if (o.sl) orders.push(trig(o.sl, "sl"));
  return send({ type: "order", orders, grouping: orders.length > 1 ? "normalTpsl" : "na" });
}
function explain(r) {
  if (r?.status !== "ok") return { ok: false, text: "Refusé par Hyperliquid : " + (typeof r?.response === "string" ? r.response : JSON.stringify(r?.response)) };
  const st = r.response?.data?.statuses || [], t = st.map(s => s?.filled ? `Exécuté : ${s.filled.totalSz} à ${px(+s.filled.avgPx)} en moyenne` : s?.resting ? "Ordre placé dans le carnet" : s?.error ? "Refusé : " + s.error
    : s === "waitingForFill" ? "TP/SL posé, actif dès l'exécution" : s === "waitingForTrigger" ? "TP/SL en attente de déclenchement" : s === "success" ? "Annulé" : typeof s === "string" ? s : JSON.stringify(s));
  return { ok: !st.some(s => s?.error), text: [...new Set(t)].join(". ") || "Fait." };
}

// ---------- formats ----------
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const nf = (x, d) => x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const nfs = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
const usd = x => { const a = Math.abs(x), s = x < 0 ? "−" : ""; return s + (a >= 999500 ? nf(a / 1e6, a < 99.95e6 ? 1 : 0) + " M$" : a >= 1e3 ? nf(a / 1e3, 0) + " k$" : nf(a, 0) + " $") };
const money = x => (x < 0 ? "−" : "") + nf(Math.abs(x), Math.abs(x) < 1e4 ? 2 : 0) + " $";
const sgn = x => (x > 0 ? "+" : "") + usd(x), sgm = x => (x > 0 ? "+" : "") + money(x), cls = x => x < 0 ? "short" : "long";
const px = x => x == null ? "aucune" : x.toLocaleString("fr-FR", { maximumSignificantDigits: Math.abs(x) >= 1e4 ? 7 : 5 }) + " $";
const hm = t => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const hms = t => new Date(t).toLocaleTimeString("fr-FR");
const dhm = t => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const side = d => d > 0 ? "long" : "short";
const short = a => a.slice(0, 6) + "…" + a.slice(-4);
const name = t => names[t.id] || (t.id.startsWith("#") ? "Trader " + t.id : t.mine ? short(t.accts[0]) : t.id);
const coin = c => c.includes(":") ? c.split(":")[1] : c;
const plur = (n, w) => n + " " + w + (n > 1 ? "s" : "");

function book(t) {
  const ps = t.accts.flatMap(a => Object.entries(pos).filter(([k]) => k.startsWith(a + "|")).flatMap(([, l]) => l.map(p => ({ ...p, a })))).sort((x, y) => y.v - x.v);
  const L = ps.filter(p => p.sz > 0).reduce((s, p) => s + p.v, 0), S = ps.filter(p => p.sz < 0).reduce((s, p) => s + p.v, 0);
  return { t, ps, L, S, u: ps.reduce((s, p) => s + p.u, 0) };
}

// ---------- écrans ----------
const $ = i => document.getElementById(i), seg = (id, cur, o) => `<div class="seg" id="${id}">${o.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join("")}</div>`;
const route = () => location.hash.slice(1) || "compte";
const posCard = (p, more = "", acct = "") => `<div class="row"><div class="l1"><b>${esc(coin(p.c))} <span class="${cls(p.sz)}">${side(p.sz)}</span> ${esc(p.lev ?? "?")}x</b><span>${usd(p.v)}</span></div>
  <dl><div><dt>Entrée</dt><dd>${px(p.e)}</dd></div><div><dt>Prix actuel</dt><dd>${px(p.v / Math.abs(p.sz))}</dd></div><div><dt>PnL latent</dt><dd class="${cls(p.u)}">${sgn(p.u)}</dd></div><div><dt>Liquidation</dt><dd>${px(p.liq)}</dd></div>${acct}</dl>${more}</div>`;

const DIR = { "Open Long": "Ouvre long", "Open Short": "Ouvre short", "Close Long": "Clôture long", "Close Short": "Clôture short", "Long > Short": "Retourne en short", "Short > Long": "Retourne en long" };
function vAccount() {
  const addrForm = (label, v = "") => `<form id="setaddr"><input id="myaddr" value="${esc(v)}" placeholder="Adresse 0x…" aria-label="Adresse de ton compte Hyperliquid" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><p class="short" id="addrerr" role="alert" hidden></p><button class="act">${label}</button></form>`;
  const settings = `<h2>Réglages</h2><p class="mut">Glissement maximal des ordres au marché</p>${seg("slip", String(cfg.slip), [["0.5", "0,5 %"], ["1", "1 %"], ["2", "2 %"], ["5", "5 %"]])}
  <p class="mut" style="margin-top:16px">Réseau des ordres et du compte. Le testnet utilise de l'argent fictif.</p>${seg("net", cfg.testnet ? "test" : "main", [["main", "Mainnet"], ["test", "Testnet"]])}`;
  if (!cfg.addr) return `<h1>Ton compte Hyperliquid</h1><p>Entre l'adresse de ton compte pour voir ton solde, tes positions et tes ordres. C'est une adresse publique : elle ne donne aucun accès à tes fonds.</p>${addrForm("Afficher mon compte")}${settings}`;
  const ps = myPos(), S = Object.values(me.sum), V = S.reduce((s, x) => s + x.v, 0), M = S.reduce((s, x) => s + x.m, 0), U = ps.reduce((s, p) => s + p.u, 0), ag = me.agents?.find(a => String(a.address).toLowerCase() === keyAddr);
  return `<h1>${me.t ? money(V) + " sur ton compte perps" : "Lecture de ton compte…"}</h1><p class="mut">${short(cfg.addr)}${me.spot && me.spot.total >= 1 ? `, USDC au comptant : ${money(me.spot.total)}${me.spot.hold >= 1 ? ` dont ${money(me.spot.hold)} bloqués` : ""}` : ""}</p>
  ${me.t ? `<div class="ends" style="margin-top:16px"><div class="${cls(U)}"><b>${sgm(U)}</b>PnL latent</div><div><b>${money(M)}</b>marge utilisée</div><div><b>${money(me.sum[""]?.w ?? 0)}</b>retirable</div></div>` : ""}
  <h2>${ps.length ? plur(ps.length, "position") : "Positions"}</h2>${ps.map(p => posCard(p, `<button class="txt" data-trade="${esc(p.c)}">Nouvel ordre</button>${key ? `<button class="txt short" data-close="${esc(p.c)}">Clôturer</button>` : ""}`)).join("") || `<p class="mut">${me.t ? "Aucune position ouverte." : "Lecture…"}</p>`}
  <h2>${me.orders.length ? plur(me.orders.length, "ordre") + " en attente" : "Ordres en attente"}</h2>${me.orders.map(o => `<div class="row"><div class="l1"><b>${esc(coin(o.coin))} <span class="${o.side === "B" ? "long" : "short"}">${o.side === "B" ? "achat" : "vente"}</span></b><span>${nfs(+o.sz)} ${esc(coin(o.coin))}</span></div>
  <div class="l2"><span>${esc(o.orderType || "Limit")}${o.reduceOnly ? ", réduction seule" : ""}</span><span>${o.isTrigger ? "déclenchement " + px(+o.triggerPx) : px(+o.limitPx)}</span></div>${key ? `<button class="txt short" data-cancel="${esc(o.oid)}" data-c="${esc(o.coin)}">Annuler cet ordre</button>` : ""}</div>`).join("") || `<p class="mut">${me.t ? "Aucun ordre en attente." : "Lecture…"}</p>`}
  <h2>Dernières exécutions</h2>${(me.fills || []).map(f => `<div class="row"><div class="l1"><b>${esc(DIR[f.dir] || f.dir)} ${esc(coin(f.coin))}</b><span>${usd(f.sz * f.px)}</span></div>
  <div class="l2"><span>${dhm(f.time)}, à ${px(+f.px)}</span><span>${Math.abs(+f.closedPnl) >= 0.01 ? `<span class="${cls(+f.closedPnl)}">${sgm(+f.closedPnl)}</span>` : ""}</span></div></div>`).join("") || `<p class="mut">${me.fills ? "Aucune exécution récente." : "Lecture…"}</p>`}
  <h2>Clé API pour passer des ordres</h2>${key ? `<p>Clé active : ${short(keyAddr)}${ag ? ` (${esc(ag.name || "sans nom")}), valable jusqu'au ${new Date(ag.validUntil).toLocaleDateString("fr-FR")}` : ""}. Elle est enregistrée sur ce téléphone uniquement.</p>
  ${me.agents && !ag ? `<p class="short">Cette clé n'apparaît pas parmi les clés API de ce compte : vérifie que tu as collé la bonne.</p>` : ""}<button class="txt short" id="delkey">Supprimer la clé de ce téléphone</button>`
  : `<p class="mut">Crée une clé sur app.hyperliquid.xyz/API, puis colle ici sa clé privée. Elle permet de passer des ordres mais pas de retirer des fonds. Elle reste sur ce téléphone et n'est envoyée nulle part. Ne colle jamais la clé de ton wallet principal.</p>
  <form id="setkey"><input id="apikey" type="password" placeholder="Clé privée de la clé API" aria-label="Clé privée de la clé API" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><p class="short" id="keyerr" role="alert" hidden></p><button class="act">Enregistrer la clé</button></form>`}
  ${settings}<p class="mut" style="margin-top:16px">Adresse du compte</p>${addrForm("Changer d'adresse", cfg.addr)}`;
}

function vOrder() {
  const m = market(ticket.coin), c = esc(coin(ticket.coin)), dx = dexOf(ticket.coin);
  const head = `<button class="mk" id="pick"><span><b>${c}</b>${dx ? ` <span class="mut">${esc(dx)}</span>` : ""}</span><span>Changer de marché</span></button>`;
  if (!m) return head + `<p class="empty">${mkErr ? "" : "Lecture du marché…"}</p>`;
  const ch = m.prev ? (m.mid / m.prev - 1) * 100 : 0, v = k => esc(ticket[k]);
  return `${head}<h1 id="mid">${px(m.mid)}</h1><p class="mut"><span class="${cls(ch)}">${ch > 0 ? "+" : ""}${nf(ch, 2)} %</span> sur 24 h, levier maximal ${m.max}x</p>
  ${seg("iv", iv, [["5m", "5 min"], ["15m", "15 min"], ["1h", "1 h"], ["4h", "4 h"], ["1d", "1 j"]])}<svg id="chart" role="img" aria-label="Graphique des prix"></svg>
  ${ticket.src ? `<p class="note">${esc(ticket.src)}</p>` : ""}
  ${seg("side", String(ticket.side), [["1", "Long (achat)"], ["-1", "Short (vente)"]])}${seg("otype", ticket.type, [["market", "Au marché"], ["limit", "Limite"]])}
  <label>Taille de la position, en $<input id="usd" inputmode="decimal" value="${v("usd")}" placeholder="0" autocomplete="off"></label><p class="mut" id="est"></p>
  ${ticket.type === "limit" ? `<label>Prix limite, en $<input id="lpx" inputmode="decimal" value="${v("px")}" placeholder="${esc(m.mid)}" autocomplete="off"></label>` : ""}
  <label>Levier, de 1 à ${m.max}<input id="lev" inputmode="numeric" value="${v("lev")}" autocomplete="off"></label>
  ${m.iso ? `<p class="mut">Marge isolée uniquement sur ce marché.</p>` : seg("marg", ticket.cross ? "cross" : "iso", [["cross", "Marge croisée"], ["iso", "Marge isolée"]])}
  <div class="two"><label>Take profit, en $<input id="tp" inputmode="decimal" value="${v("tp")}" placeholder="facultatif" autocomplete="off"></label><label>Stop loss, en $<input id="sl" inputmode="decimal" value="${v("sl")}" placeholder="facultatif" autocomplete="off"></label></div>
  <label class="chk"><input type="checkbox" id="ro"${ticket.ro ? " checked" : ""}>Réduction seule : l'ordre ne peut que réduire une position</label>
  <p class="short" id="oerr" role="alert" hidden></p>
  ${key ? `<button class="act" id="review">Vérifier l'ordre</button>` : `<a class="act" href="#compte">Ajouter ma clé API pour envoyer des ordres</a>`}`;
}
function live() {
  const m = market(ticket.coin); if (!m || route() !== "ordre") return;
  const e = $("mid"), est = $("est"); if (e) e.textContent = px(m.mid); if (!est) return;
  const u = num(ticket.usd), ref = ticket.type === "limit" ? num(ticket.px) || m.mid : m.mid, sz = u && ref ? roundSz(u / ref, m.d) : 0, lev = Math.round(num(ticket.lev)) || 1;
  const av = aad?.coin === m.name ? `Marge disponible : ${money(aad.avail[ticket.side > 0 ? 0 : 1])}` : "";
  est.textContent = [sz ? `Environ ${nfs(sz)} ${coin(m.name)}, pour ${money(sz * ref / lev)} de marge` : "", av].filter(Boolean).join(". ");
}
const pickRows = () => {
  const q = pickQ.trim().toUpperCase();
  return Object.values(cur().mk).flatMap(x => x.list).filter(m => !m.off && (!q || m.name.toUpperCase().includes(q))).sort((a, b) => b.vol - a.vol).slice(0, 40).map(m => {
    const ch = m.prev ? (m.mid / m.prev - 1) * 100 : 0;
    return `<button class="row" data-coin="${esc(m.name)}"><div class="l1"><b>${esc(coin(m.name))}${dexOf(m.name) ? ` <span class="mut">${esc(dexOf(m.name))}</span>` : ""}</b><span>${px(m.mid)}</span></div><div class="l2"><span>Volume 24 h : ${usd(m.vol)}</span><span class="${cls(ch)}">${ch > 0 ? "+" : ""}${nf(ch, 2)} %</span></div></button>`;
  }).join("") || `<p class="empty">${Object.keys(cur().mk).length ? "Aucun marché trouvé." : "Lecture des marchés…"}</p>`;
};
const vPicker = () => `<a class="txt" href="#ordre">Retour à l'ordre</a><h1>Choisir un marché</h1><label>Recherche<input id="q" value="${esc(pickQ)}" placeholder="BTC, NVDA, GOLD…" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"></label><div id="mklist">${pickRows()}</div>`;
async function openPicker() {
  const c = cur(); try { for (const d of await dexNames()) if (!c.mk[d]) loadMarkets(d).then(() => { if (route() === "choix" && $("mklist")) $("mklist").innerHTML = pickRows() }, () => { mkErr = "Certains marchés n'ont pas pu être lus. Touche Actualiser pour réessayer."; stamp() }) } catch { mkErr = "Hyperliquid ne répond pas. Touche Actualiser pour réessayer."; stamp() }
}

const tv = v => seg("tv", v, [["traders", "Par trader"], ["marches", "Par marché"]]);
function vTraders() {
  const b = traders.map(book), L = b.reduce((s, x) => s + x.L, 0), S = b.reduce((s, x) => s + x.S, 0), T = L + S;
  if (!T) return `<h1>Traders suivis</h1><p class="empty">${posT ? "Aucune position ouverte chez les traders suivis." : "Lecture des positions en cours…"}</p>`;
  const max = Math.max(...b.map(x => Math.max(x.L, x.S)));
  b.sort({ taille: (x, y) => y.L + y.S - x.L - x.S, pnl: (x, y) => y.u - x.u, rang: () => 0 }[sort]);
  const pc = Math.round(100 * Math.max(L, S) / T);
  return `<h1>${Math.abs(L - S) / T < .04 ? "Tes traders sont partagés entre long et short" : `Tes traders sont à ${pc} % ${L > S ? "long" : "short"}`}</h1>
  <div class="split" aria-hidden="true"><i class="s" style="width:${100 * S / T}%"></i><i class="l" style="width:${100 * L / T}%"></i></div>
  <div class="ends"><div class="short"><b>${usd(S)}</b>en short</div><div class="long"><b>${usd(L)}</b>en long</div></div>
  ${tv("traders")}${seg("sort", sort, [["taille", "Taille"], ["pnl", "PnL latent"], ["rang", "Classement"]])}
  ${b.map(({ t, ps, L, S, u }) => `<a class="row" href="#t-${traders.indexOf(t)}"><div class="l1"><b>${esc(name(t))}</b><span>${ps.length ? usd(L + S) : ""}</span></div>
  ${ps.length ? `<div class="fly" aria-hidden="true"><i class="s" style="width:${S ? `max(2px,${100 * S / max}%)` : 0}"></i><i class="l" style="width:${L ? `max(2px,${100 * L / max}%)` : 0};grid-column:2"></i></div>
  <div class="l2"><span>${ps.slice(0, 2).map(p => `${esc(coin(p.c))} <span class="${cls(p.sz)}">${side(p.sz)}</span>`).join(", ")}${ps.length > 2 ? ` et ${ps.length - 2} de plus` : ""}</span><span class="${cls(u)}">${sgn(u)}</span></div>` : `<div class="l2"><span>Aucune position ouverte</span><span></span></div>`}</a>`).join("")}
  <h2>Ajouter un trader</h2><form id="add"><input id="addr" placeholder="Adresse 0x…" aria-label="Adresse Hyperliquid" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"><input id="nick" placeholder="Nom (facultatif)" aria-label="Nom du trader" autocomplete="off"><p class="short" id="adderr" role="alert" hidden></p><button class="act">Suivre ce trader</button></form>
  <p class="mut">Les ajouts restent sur ce téléphone et ne déclenchent pas d'alerte ntfy.</p>`;
}
function tradeRow(e, who = true) {
  const t = traders.find(t => t.id === e.id); if (!t) return "";
  const p = book(t).ps.find(p => p.a === e.a && p.c === e.c), open = p && Math.sign(p.sz) === e.d;
  const what = `${e.f ? "Retourne en" : "Nouveau"} <span class="${cls(e.d)}">${side(e.d)}</span> ${esc(coin(e.c))}`;
  return `<${who ? `a href="#t-${traders.indexOf(t)}"` : "div"} class="row"><div class="l1"><b>${e.t > newSince && newSince ? '<i class="dot" title="Nouveau"></i>' : ""}${who ? esc(name(t)) : what}</b><span>${usd(e.n)}</span></div>
  ${who ? `<div>${what}</div>` : ""}
  <div class="l2"><span>${who ? hm(e.t) : dhm(e.t)}, vers ${px(e.p)}</span><span>${!posT ? "" : open ? "encore ouverte, " + usd(p.v) : "refermée depuis"}</span></div></${who ? "a" : "div"}>`;
}
function vTrades() {
  const total = traders.flatMap(t => t.accts).length, load = fillsReady < total && !fillsT, l = feed.filter(e => traders.some(t => t.id === e.id)), n = l.filter(e => e.t > Date.now() - DAY).length;
  let d = "";
  const rows = l.map(e => { const x = new Date(e.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }), h = x !== d ? `<p class="day">${x[0].toUpperCase() + x.slice(1)}</p>` : ""; d = x; return h + tradeRow(e) }).join("");
  return `<h1>${n ? `${n} ${n > 1 ? "nouveaux trades" : "nouveau trade"} en 24 h` : load ? "Nouveaux trades" : "Aucun nouveau trade en 24 h"}</h1>
  <p class="mut">Positions ouvertes ou retournées à 1 M$ et plus chez les traders suivis. Les réductions et les clôtures ne sont pas listées.</p>
  ${pushBox()}
  ${load ? `<p class="mut">Lecture des ordres : ${fillsReady} comptes sur ${total}</p>` : ""}
  ${rows || (load ? "" : `<p class="empty">Rien pour l'instant. Les nouveaux trades s'ajoutent ici au fil des jours.</p>`)}
  ${partial.size ? `<p class="mut">Un trader passe trop d'ordres pour être lu en entier : ses trades peuvent être incomplets.</p>` : ""}`;
}
function vMarkets() {
  const by = {};
  for (const b of traders.map(book)) { const c = {}; for (const p of b.ps) c[p.c] = (c[p.c] || 0) + (p.sz > 0 ? p.v : -p.v); for (const [k, v] of Object.entries(c)) if (Math.abs(v) >= 1e4) { const o = by[k] ||= { L: 0, S: 0, nl: 0, ns: 0 }; v > 0 ? (o.L += v, o.nl++) : (o.S -= v, o.ns++) } }
  const l = Object.entries(by).sort((x, y) => y[1].L + y[1].S - x[1].L - x[1].S).slice(0, 40);
  if (!l.length) return `<h1>Marchés</h1>${tv("marches")}<p class="empty">${posT ? "Aucune position ouverte." : "Lecture des positions en cours…"}</p>`;
  const max = Math.max(...l.map(([, o]) => Math.max(o.L, o.S))), [c, o] = l[0];
  return `<h1>${esc(coin(c))} : ${plur(o.ns, "trader")} short, ${o.nl} long</h1><p class="mut">Position nette de chaque trader, au-dessus de 10 k$</p>${tv("marches")}
  ${l.map(([c, o]) => `<button class="row" data-trade="${esc(c)}"><div class="l1"><b>${esc(coin(c))}</b><span>${usd(o.L + o.S)}</span></div>
  <div class="fly" aria-hidden="true"><i class="s" style="width:${o.S ? `max(2px,${100 * o.S / max}%)` : 0}"></i><i class="l" style="width:${o.L ? `max(2px,${100 * o.L / max}%)` : 0};grid-column:2"></i></div>
  <div class="l2"><span class="short">${o.ns ? `${o.ns} short, ${usd(o.S)}` : ""}</span><span class="long">${o.nl ? `${o.nl} long, ${usd(o.L)}` : ""}</span></div></button>`).join("")}`;
}
const port = {};   // historique de PnL par trader
async function loadPort(t) {
  if (port[t.id]) return; port[t.id] = { load: true };
  const r = (await Promise.allSettled(t.accts.map(a => post({ type: "portfolio", user: a }, 20, true)))).filter(x => x.status === "fulfilled").map(x => Object.fromEntries(x.value));
  port[t.id] = r.length ? { r } : { fail: true }; if (route() === "t-" + traders.indexOf(t)) render();
}
function pnlCurve(t) {
  const p = port[t.id]; if (!p?.r) return null;
  const s = p.r.map(x => (x[period]?.pnlHistory || []).map(([a, b]) => [a, +b])).filter(x => x.length > 1); if (!s.length) return null;
  const a = Math.min(...s.map(x => x[0][0])), b = Math.max(...s.map(x => x.at(-1)[0])), n = 80;
  return Array.from({ length: n + 1 }, (_, i) => { const T = a + (b - a) * i / n; return s.reduce((q, x) => { let v = 0; for (const [k, y] of x) { if (k > T) break; v = y } return q + v }, 0) });
}
function vTrader(t) {
  const { ps, L, S, u } = book(t); loadPort(t);
  const c = pnlCurve(t), P = port[t.id], ms = feed.filter(e => e.id === t.id).slice(0, 40);
  let chart = `<p class="mut">${P?.fail ? "Historique indisponible pour le moment." : P?.load ? "Lecture de l'historique…" : "Pas d'historique sur cette période."}</p>`;
  if (c) {
    const lo = Math.min(0, ...c), hi = Math.max(0, ...c), y = v => 104 - 98 * (v - lo) / (hi - lo || 1), e = c.at(-1);
    chart = `<div class="big ${cls(e)}">${sgn(e)}</div><svg viewBox="0 0 320 110" preserveAspectRatio="none" role="img" aria-label="Évolution du PnL"><line x1="0" x2="320" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)" vector-effect="non-scaling-stroke"/><path d="M${c.map((v, i) => (i * 4) + " " + y(v).toFixed(1)).join("L")}" fill="none" stroke="var(--${e < 0 ? "short" : "long"})" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  return `<a class="txt" href="#traders">Retour aux traders</a><h1>${esc(name(t))}</h1><p class="mut">${short(t.accts[0])}${t.accts.length > 1 ? ` et ${plur(t.accts.length - 1, "compte")} lié${t.accts.length > 2 ? "s" : ""}` : ""}${t.mine ? "" : `, alerte ${t.id === "0x15a4" ? "à chaque mouvement" : "dès " + usd(t.min)}`}</p>
  ${ps.length ? `<div class="ends" style="margin-top:16px"><div class="short"><b>${usd(S)}</b>en short</div><div class="long"><b>${usd(L)}</b>en long</div><div class="${cls(u)}"><b>${sgn(u)}</b>latent</div></div>` : ""}
  <h2>PnL</h2>${chart}${seg("period", period, [["day", "24 h"], ["week", "7 j"], ["month", "30 j"], ["allTime", "Total"]])}
  <h2>${ps.length ? plur(ps.length, "position") : "Positions"}</h2>${ps.map(p => posCard(p, `<button class="txt" data-copy="${esc(p.a)}|${esc(p.c)}">Copier cette position</button>`, t.accts.length > 1 ? `<div style="grid-column:span 2"><dt>Compte</dt><dd>${p.a === t.accts[0] ? "principal" : short(p.a)}</dd></div>` : "")).join("") || `<p class="mut">Aucune position ouverte.</p>`}
  <h2>Nouveaux trades</h2>${ms.map(e => tradeRow(e, false)).join("") || `<p class="mut">${fills[t.accts[0]] ? "Aucun nouveau trade de 1 M$ ou plus ces derniers jours." : "Lecture des ordres…"}</p>`}
  <h2>Nom affiché</h2><form id="ren"><input id="newname" value="${esc(names[t.id] || "")}" placeholder="${esc(name(t))}" aria-label="Nom affiché" autocomplete="off"><button class="act">Enregistrer le nom</button></form>
  <a class="txt" href="https://hypurrscan.io/address/${t.accts[0]}" target="_blank" rel="noopener">Voir sur Hypurrscan</a>${t.mine ? `<button class="txt short" id="del">Ne plus suivre</button>` : ""}`;
}

// ---------- affichage ----------
let last = "", scroll = {};
const curTrader = () => { const r = route(); return /^t-\d+$/.test(r) && traders[+r.slice(2)] };
function render(nav) {
  const r = route(), ae = document.activeElement;
  if (nav !== true && ae?.tagName === "INPUT" && r === last) return stamp();   // ne coupe pas une saisie en cours
  const t = curTrader(), v = $("view"), y = scrollY;
  if (r === "trades" && (!seen || feed.some(e => e.t > seen))) store.set("seen", seen = Date.now());
  v.innerHTML = t ? vTrader(t) : r === "compte" ? vAccount() : r === "ordre" ? vOrder() : r === "choix" ? vPicker() : r === "trades" ? vTrades() : r === "marches" ? vMarkets() : vTraders();
  if (r !== last) { scroll[last] = y; scrollTo(0, t || r === "choix" ? 0 : scroll[r] || 0); last = r } else scrollTo(0, y);
  const tab = r === "compte" || r === "trades" ? r : r === "ordre" || r === "choix" ? "ordre" : "traders";
  document.querySelectorAll("nav a").forEach(a => a.getAttribute("href") === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const n = seen ? feed.filter(e => e.t > seen).length : 0; $("badge").textContent = n || "";
  stamp(); live(); drawChart();
}
function stamp() {
  const r = route(), own = r === "compte", ord = r === "ordre" || r === "choix", k = cur().mk[dexOf(ticket.coin)];
  $("stamp").textContent = own ? (!cfg.addr ? "Compte à configurer" : me.t ? "Compte à " + hms(me.t) : "Lecture du compte…") : ord ? (k ? "Prix à " + hms(k.t) : "Lecture du marché…")
    : posLoading ? (posT ? "Mise à jour…" : "Chargement des positions…") : posT ? "Positions à " + hm(posT) : "Hors ligne";
  $("nettag").hidden = !cfg.testnet;
  const e = own ? me.err : ord ? mkErr : errT; $("err").hidden = !e; $("err").textContent = e;
}

// ---------- confirmation avant tout envoi ----------
let pending = null, busy = false;
function confirmSheet(title, lines, label, go, tone = "") {
  pending = go; busy = false;
  $("st").textContent = title; $("sb").innerHTML = lines.map(([a, b]) => `<div class="kv"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
  $("sr").textContent = ""; const g = $("sgo"); g.hidden = false; g.disabled = false; g.textContent = label; g.className = "act " + tone;
  $("sx").textContent = "Retour"; $("sheet").hidden = false;
}
$("sx").onclick = () => { if (!busy) { $("sheet").hidden = true; pending = null } };
$("sgo").onclick = async () => {
  if (busy || !pending) return; busy = true; const g = $("sgo"), go = pending; pending = null; g.disabled = true; g.textContent = "Envoi…";
  let res;
  try { res = explain(await go()) }
  catch (e) { res = { ok: false, text: e.sent === false ? e.message : "Pas de réponse d'Hyperliquid. L'ordre est peut-être passé : vérifie tes positions et tes ordres en attente avant de recommencer." } }
  busy = false; g.hidden = true; $("sr").textContent = res.text; $("sr").className = res.ok ? "long" : "short"; $("sx").textContent = "Fermer";
  if (res.ok) ticket.src = "";
  loadMe(true); aad = null; loadAad();
};
const slipTxt = () => String(cfg.slip).replace(".", ",") + " %";
function review() {
  const o = buildOrder(), e = $("oerr"); e.hidden = !o.err; e.textContent = o.err || ""; if (o.err) return;
  const m = o.m, s = cfg.slip / 100, l = [["Marché", coin(m.name) + (dexOf(m.name) ? " (" + dexOf(m.name) + ")" : "")], ["Sens", o.buy ? "Achat (long)" : "Vente (short)"],
    ["Taille", `${nfs(o.sz)} ${coin(m.name)}, soit ${money(o.sz * o.ref)}`],
    ["Prix", o.lim ? "Limite à " + px(o.ref) : `Au marché, ${o.buy ? "au plus" : "au moins"} ${px(roundPx(m.mid * (o.buy ? 1 + s : 1 - s), m.d))}`]];
  l.push(o.ro ? ["Option", "Réduction seule"] : ["Levier", `${o.lev}x, marge ${o.cross ? "croisée" : "isolée"}, environ ${money(o.sz * o.ref / o.lev)}`]);
  if (o.tp) l.push(["Take profit", px(roundPx(o.tp, m.d))]); if (o.sl) l.push(["Stop loss", px(roundPx(o.sl, m.d))]);
  l.push(["Réseau", cfg.testnet ? "Testnet, argent fictif" : "Mainnet, argent réel"]);
  confirmSheet("Vérifie ton ordre", l, o.buy ? "Envoyer l'achat" : "Envoyer la vente", () => sendOrder(o), o.buy ? "long" : "short");
}
async function askClose(c) {
  const p = myPos().find(p => p.c === c); if (!p) return;
  let m; try { m = await needMarket(c) } catch {} if (!m) { me.err = "Marché indisponible pour le moment : la position n'a pas été touchée."; return stamp() }
  confirmSheet(`Clôturer ${coin(c)} ${side(p.sz)}`, [["Taille", `${nfs(Math.abs(p.sz))} ${coin(c)}, soit ${money(p.v)}`], ["Prix", `Au marché, glissement maximal ${slipTxt()}`], ["PnL latent", sgm(p.u)], ["Réseau", cfg.testnet ? "Testnet, argent fictif" : "Mainnet, argent réel"]],
    "Clôturer la position", async () => {
      await freshMid(m); const buy = p.sz < 0, s = cfg.slip / 100;
      return send({ type: "order", orders: [{ a: m.id, b: buy, p: wire(roundPx(m.mid * (buy ? 1 + s : 1 - s), m.d)), s: wire(Math.abs(p.sz)), r: true, t: { limit: { tif: "Ioc" } } }], grouping: "na" });
    }, "short");
}
async function askCancel(oid, c) {
  const o = me.orders.find(o => String(o.oid) === String(oid)); if (!o) return;
  let m; try { m = await needMarket(c) } catch {} if (!m) { me.err = "Marché indisponible pour le moment : l'ordre n'a pas été touché."; return stamp() }
  confirmSheet("Annuler cet ordre", [["Ordre", `${o.side === "B" ? "Achat" : "Vente"} ${nfs(+o.sz)} ${coin(c)}`], ["Prix", o.isTrigger ? "Déclenchement à " + px(+o.triggerPx) : px(+o.limitPx)]], "Annuler l'ordre", () => send({ type: "cancel", cancels: [{ a: m.id, o: +o.oid }] }), "short");
}

// ---------- gestes ----------
function go(h) { if (route() === h) render(true); else location.hash = h }
function enter() { const r = route(); if (r === "compte") loadMe(!me.t || Date.now() - me.t > 6e4); else if (r === "ordre") selectCoin(ticket.coin); else if (r === "choix") openPicker() }
addEventListener("hashchange", () => { render(true); enter() });
$("refresh").onclick = () => { const r = route(); if (r === "compte") loadMe(true); else if (r === "choix") { mkErr = ""; stamp(); openPicker() } else if (r === "ordre") { delete cur().mk[dexOf(ticket.coin)]; selectCoin(ticket.coin) } else { refreshPos(); refreshFills() } };
$("view").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const g = b.parentElement.id, v = b.dataset.v, d = b.dataset;
  if (d.coin) { selectCoin(d.coin); return go("ordre") }
  if (d.trade) { ticket.src = ""; selectCoin(d.trade); return go("ordre") }
  if (d.close) return askClose(d.close);
  if (d.cancel) return askCancel(d.cancel, d.c);
  if (d.copy) {
    const [a, c] = d.copy.split("|"), t = curTrader(), p = t && book(t).ps.find(p => p.a === a && p.c === c); if (!p) return;
    ticket = { ...ticket, side: Math.sign(p.sz), type: "market", usd: "", ro: false, src: `Copie de ${name(t)} : ${coin(c)} ${side(p.sz)} ${p.lev ?? "?"}x, ${usd(p.v)}, entrée ${px(p.e)}. Choisis ta taille.` };
    selectCoin(c).then(() => { const m = market(c); if (m && p.lev) { ticket.lev = String(Math.min(p.lev, m.max)); if (route() === "ordre") render(true) } });
    return go("ordre");
  }
  if (b.id === "pushbtn") return pushToggle();
  if (b.id === "pick") return go("choix");
  if (b.id === "review") return review();
  if (b.id === "delkey") { key = keyAddr = ""; store.del("key"); me.agents = null; return render(true) }
  if (b.id === "del") { const t = curTrader(); extra = extra.filter(x => x.id !== t.id); store.set("extra", extra); buildTraders(store.get("links", [])); return go("traders") }
  if (g === "sort") store.set("sort", sort = v); else if (g === "period") period = v;
  else if (g === "tv") return go(v);
  else if (g === "side") ticket.side = +v; else if (g === "otype") ticket.type = v; else if (g === "marg") ticket.cross = v === "cross";
  else if (g === "iv") { store.set("iv", iv = v); loadCandles() }
  else if (g === "slip") { cfg.slip = +v; store.set("cfg", cfg) }
  else if (g === "net") { if ((v === "test") === cfg.testnet) return; cfg.testnet = v === "test"; store.set("cfg", cfg); resetMe(); loadMe(true) }
  else return;
  render(true);
});
$("view").addEventListener("input", e => {
  const t = e.target, k = { usd: "usd", lpx: "px", lev: "lev", tp: "tp", sl: "sl" }[t.id];
  if (k) { ticket[k] = t.value; live() } else if (t.id === "ro") ticket.ro = t.checked;
  else if (t.id === "q") { pickQ = t.value; $("mklist").innerHTML = pickRows() }
});
$("view").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target.id, say = (id, m) => { $(id).hidden = !m; $(id).textContent = m };
  if (f === "ren") { const t = curTrader(), v = $("newname").value.trim(); v ? names[t.id] = v : delete names[t.id]; store.set("names", names); document.activeElement.blur(); return render(true) }
  if (f === "setaddr") {
    const a = $("myaddr").value.trim().toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(a)) return say("addrerr", "Cette adresse n'est pas valide : 0x suivi de 40 caractères.");
    if (a === keyAddr) return say("addrerr", "Cette adresse est celle de ta clé API. Indique l'adresse de ton compte principal.");
    cfg.addr = a; store.set("cfg", cfg); resetMe(); document.activeElement.blur(); render(true); return loadMe(true);
  }
  if (f === "setkey") {
    const k = $("apikey").value.replace(/[\s"'\u200b]/g, "");
    if (/^(0x)?[0-9a-fA-F]{40}$/.test(k)) return say("keyerr", "C'est l'adresse de la clé API (40 caractères), pas sa clé privée. La clé privée fait 64 caractères : Hyperliquid l'affiche une seule fois, au moment où tu crées la clé. Si tu ne l'as plus, crée une nouvelle clé.");
    if (!validKey(k)) return say("keyerr", `Cette clé n'est pas valide : il faut 64 caractères hexadécimaux (0 à 9, a à f), avec ou sans 0x. Reçu : ${k.replace(/^0x/, "").length} caractères.`);
    const a = addressOf(k); if (a === cfg.addr) return say("keyerr", "C'est la clé de ton wallet principal. Ne l'enregistre pas ici : crée une clé API sur app.hyperliquid.xyz/API.");
    key = k.startsWith("0x") ? k : "0x" + k; keyAddr = a; store.set("key", key); $("apikey").value = ""; document.activeElement.blur(); render(true); return loadMe(true);
  }
  if (f !== "add") return;
  const a = $("addr").value.trim().toLowerCase(), bad = !/^0x[0-9a-f]{40}$/.test(a) ? "Cette adresse n'est pas valide : 0x suivi de 40 caractères." : traders.some(t => t.accts.includes(a)) ? "Ce compte est déjà suivi." : "";
  say("adderr", bad); if (bad) return;
  extra.push({ id: a, addr: a }); store.set("extra", extra); const n = $("nick").value.trim(); if (n) { names[a] = n; store.set("names", names) }
  buildTraders(store.get("links", [])); document.activeElement.blur(); location.hash = "t-" + (traders.length - 1);
  Promise.allSettled([loadPos(a, "", true), loadPos(a, "xyz", true), loadFills(a, true)]).then(() => { mergeFeed(); render() });
});

// ---------- notifications de l'app (Web Push) ----------
// L'app s'abonne et dépose son abonnement dans une boîte ; la tâche GitHub « Alertes traders » la lit et envoie les notifications.
let push = { can: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window, on: false, busy: false, err: "" }, pushCfg = null;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const pushCfgLoad = async () => pushCfg ||= await (await fetch("push.json", { cache: "no-store" })).json();
async function pushSend(sub) { await fetch("https://ntfy.sh/" + (await pushCfgLoad()).mailbox, { method: "POST", body: JSON.stringify(sub) }); store.set("pushT", Date.now()) }
async function pushInit() {
  if (!push.can) return;
  try {
    const reg = await navigator.serviceWorker.register("sw.js"), sub = await reg.pushManager.getSubscription(); push.on = !!sub;
    if (sub && Date.now() - store.get("pushT", 0) > 6 * 36e5) pushSend(sub).catch(() => {});   // rappel régulier, au cas où la tâche GitHub aurait perdu l'abonnement
  } catch {}
  if (route() === "trades") render();
}
async function pushToggle() {
  if (push.busy) return; push.busy = true; push.err = "";
  try {
    if (push.on) { const reg = await navigator.serviceWorker.ready, cur = await reg.pushManager.getSubscription(); if (cur) await cur.unsubscribe(); push.on = false }
    else {
      if (await Notification.requestPermission() !== "granted") throw stop("Les notifications sont refusées pour cette app. Autorise-les dans les réglages du téléphone, puis réessaie.");
      const reg = await navigator.serviceWorker.ready, cfg = await pushCfgLoad();
      await pushSend(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cfg.vapid) })); push.on = true;
    }
  } catch (e) { push.err = e.sent === false ? e.message : "Activation impossible pour le moment. Réessaie dans un instant." }
  push.busy = false; render(true);
}
const pushBox = () => !push.can ? `<p class="note">Pour recevoir les alertes en notification, installe l'app sur l'écran d'accueil (Partager, puis « Sur l'écran d'accueil ») et ouvre-la depuis son icône.</p>`
  : `<p class="note">${push.on ? "Notifications activées sur cet appareil, aux mêmes seuils que ntfy." : "Reçois une notification à chaque nouveau trade, aux mêmes seuils que ntfy."} <button class="txt" id="pushbtn">${push.on ? "Désactiver" : "Activer les notifications"}</button>${push.err ? `<br><span class="short">${esc(push.err)}</span>` : ""}</p>`;

// ---------- rythme : seulement quand l'app est à l'écran ----------
const onTraders = () => !["compte", "ordre", "choix"].includes(route());
setInterval(() => {   // suivi : positions toutes les minutes, ordres toutes les 2 minutes
  if (document.hidden || !onTraders()) return;
  if (Date.now() - posT > 6e4) refreshPos(); if (fillsT && Date.now() - fillsT > 12e4) refreshFills();
}, 5e3);
setInterval(() => {   // prix du marché choisi toutes les 3 secondes
  const c = ticket.coin; if (document.hidden || route() !== "ordre" || !market(c) || !$("sheet").hidden) return;
  if (Date.now() - candles.t > 2e4) loadCandles();
  refreshMids(dexOf(c)).then(() => { mkErr = ""; stamp(); live(); drawChart() }, () => { mkErr = "Prix en retard : Hyperliquid ne répond pas."; stamp() });
}, 3e3);
let n10 = 0;
setInterval(() => { if (!document.hidden && route() === "compte" && cfg.addr) loadMe(++n10 % 6 === 0) }, 1e4);   // compte toutes les 10 secondes
document.addEventListener("visibilitychange", () => { if (document.hidden) return; enter(); if (onTraders() && Date.now() - posT > 15e3) { refreshPos(); if (fillsT) refreshFills() } });

render(true); enter(); pushInit();
fetch(LINKS).then(r => r.json()).then(j => { store.set("links", j.liens || []); buildTraders(j.liens || []) }).catch(() => {})
  .finally(async () => { await refreshPos(); await refreshFills(); scanDexs().catch(() => {}) });
