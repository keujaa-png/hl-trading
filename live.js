// Flux en direct de Hyperliquid (WebSocket public, lecture seule) : prix, carnet, trades, bougies, ordres et exécutions du compte.
export function createLive(onMsg, onUp) {
  let ws = null, url = "", want = new Map(), sent = new Set(), last = 0, tries = 0, timer = 0;
  const say = (method, subscription) => ws?.readyState === 1 && ws.send(JSON.stringify({ method, subscription }));
  function sync() {
    if (ws?.readyState !== 1) return;
    for (const k of sent) if (!want.has(k)) { say("unsubscribe", JSON.parse(k)); sent.delete(k) }
    for (const [k, s] of want) if (!sent.has(k)) { say("subscribe", s); sent.add(k) }
  }
  function open() {
    clearTimeout(timer); if (!url || document.hidden || !want.size) return;
    const me = ws = new WebSocket(url); sent = new Set(); last = Date.now();
    me.onopen = () => { if (me !== ws) return; tries = 0; last = Date.now(); sync(); onUp() };
    me.onmessage = e => { if (me !== ws) return; last = Date.now(); let d; try { d = JSON.parse(e.data) } catch { return } if (d.channel !== "pong" && d.channel !== "subscriptionResponse") onMsg(d.channel, d.data) };
    me.onclose = () => { if (me !== ws) return; ws = null; timer = setTimeout(open, Math.min(15e3, 800 * 2 ** tries++)) };
  }
  function close() { clearTimeout(timer); const w = ws; ws = null; sent = new Set(); try { w?.close() } catch {} }
  setInterval(() => {
    if (!ws || document.hidden) return;
    if (Date.now() - last > 4e4) { close(); return open() }              // connexion muette : on la rouvre
    if (ws.readyState === 1 && Date.now() - last > 1e4) ws.send('{"method":"ping"}');
  }, 5e3);
  document.addEventListener("visibilitychange", () => document.hidden ? close() : open());
  return {
    set(base, subs) {   // liste complète des flux voulus ; la différence avec l'existant est envoyée
      want = new Map(subs.map(s => [JSON.stringify(s), s]));
      if (base !== url) { close(); url = base }
      if (!want.size) return close();
      ws ? sync() : open();
    },
    ok: () => ws?.readyState === 1 && Date.now() - last < 15e3
  };
}
