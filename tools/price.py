#!/usr/bin/env python3
# Surveille le prix du BTC sur Hyperliquid en continu (flux en direct) et envoie une notification de l'app dès qu'il bouge fort :
# au moins FAST % en une minute, ou au moins SLOW % en cinq minutes. Un quart d'heure de silence par sens ensuite, avec une seule relance si le mouvement atteint MORE %. 
# Tourne en arrière-plan pendant toute l'exécution de la tâche « Alertes traders ». Les appareils abonnés sont lus dans state/push_state.json, tenu à jour par tools/alerts.py.
import asyncio, json, os, sys, time
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_DIR = os.path.join(ROOT, "state"); SUBS = os.path.join(STATE_DIR, "push_state.json"); STATE = os.path.join(STATE_DIR, "price_state.json")
COIN = "BTC"
FAST, SLOW = float(os.environ.get("BTC_FAST") or 1.5), float(os.environ.get("BTC_SLOW") or 2.5)   # % en 60 secondes, % en 5 minutes (sur six mois : 6 à 7 alertes par mois)
SILENCE = 15 * 60              # secondes sans nouvelle alerte dans le même sens
MORE = 3.0                     # une seconde alerte si le mouvement atteint ce % depuis son point de départ (et un point de plus que la première), pendant le silence
STEP = 0.25                    # un point de prix gardé toutes les 250 ms au plus

class Detector:
    """Reçoit les prix un par un ; rend une alerte (dict) quand le mouvement dépasse un seuil, sinon None."""
    def __init__(self, last=None):
        self.pts = deque(); self.last = dict(last or {})   # last : par sens, {"t", "ref", "more"} de la dernière alerte
    def feed(self, t, px):
        if self.pts and t - self.pts[-1][0] < STEP: return None
        self.pts.append((t, px))
        while t - self.pts[0][0] > 300: self.pts.popleft()
        for win, pct in ((60, FAST), (300, SLOW)):
            seg = [p for p in reversed(self.pts) if t - p[0] <= win]   # du plus récent au plus ancien : à prix égal, on part de l'extrême le plus récent
            lo = min(seg, key=lambda p: p[1]); hi = max(seg, key=lambda p: p[1])
            for d, ref in ((1, lo), (-1, hi)):
                move = (px / ref[1] - 1) * 100
                if d * move < pct: continue
                k = "up" if d > 0 else "down"; prev = self.last.get(k)
                if prev and t - prev["t"] < SILENCE: continue
                self.last[k] = {"t": t, "ref": ref[1], "more": False, "pct": abs(move)}
                return {"d": d, "pct": move, "secs": max(1, round(t - ref[0])), "from": ref[1], "px": px, "kind": "move"}
        for k, d in (("up", 1), ("down", -1)):   # le mouvement s'accentue pendant le silence : une seule relance
            prev = self.last.get(k)
            if prev and not prev["more"] and t - prev["t"] < SILENCE and d * (px / prev["ref"] - 1) * 100 >= max(MORE, prev.get("pct", 0) + 1):   # au moins MORE %, et au moins un point de plus que l'alerte déjà envoyée
                prev["more"] = True
                return {"d": d, "pct": (px / prev["ref"] - 1) * 100, "secs": max(1, round(t - prev["t"])), "from": prev["ref"], "px": px, "kind": "more"}
        return None

def usd(x): return ("%.0f" % x if x >= 1000 else "%.4g" % x).replace(".", ",") if x < 1000 else "{:,.0f}".format(x).replace(",", " ")
def dur(s): return "%d s" % s if s < 90 else "%d min" % round(s / 60)
def text(a):
    sign = "+" if a["d"] > 0 else "−"; pct = ("%.1f" % abs(a["pct"])).replace(".", ",")
    if a["kind"] == "more": return "%s %s%s %% : le mouvement s'accentue" % (COIN, sign, pct), "%s $, parti de %s $. Touche pour ouvrir le ticket." % (usd(a["px"]), usd(a["from"]))
    return "%s %s%s %% en %s" % (COIN, sign, pct, dur(a["secs"])), "%s $, contre %s $ %s plus tôt. Touche pour ouvrir le ticket." % (usd(a["px"]), usd(a["from"]), dur(a["secs"]))

def send(title, body):
    from pywebpush import webpush
    try: cfg = json.load(open(os.path.join(ROOT, "push.json"))); subs = json.load(open(SUBS)).get("subs") or []
    except Exception: subs = []
    key = os.environ.get("VAPID_PRIVATE_KEY", "").strip(); n = 0
    if not key: return 0
    data = json.dumps({"title": title, "body": body, "url": "./#ordre:" + COIN}, ensure_ascii=False)
    for s in subs:
        try: webpush(s, data, vapid_private_key=key, vapid_claims={"sub": cfg["contact"]}, ttl=120, headers={"Urgency": "high"}); n += 1   # périmée au bout de 2 minutes : une alerte de prix en retard ne sert à rien
        except Exception as e: print("Prix : envoi impossible (%s)" % type(e).__name__, flush=True)
    return n

async def watch(until):
    import aiohttp
    try:
        old = json.load(open(STATE)); det = Detector(old.get("last"))
        det.pts.extend((t, px) for t, px in old.get("pts") or [] if 0 < time.time() - t <= 300)   # prix des cinq dernières minutes, gardés d'une exécution à l'autre : un mouvement pendant le relais est vu à la reprise
    except Exception: det = Detector()
    def save():
        keep = []
        for p in det.pts:
            if not keep or p[0] - keep[-1][0] >= 5: keep.append(p)
        try: json.dump({"last": det.last, "pts": keep}, open(STATE + ".tmp", "w")); os.replace(STATE + ".tmp", STATE)
        except Exception: pass
    back = 1; beat = 0; saved = 0
    async with aiohttp.ClientSession() as http:
        while time.time() < until:
            try:
                async with http.ws_connect("wss://api.hyperliquid.xyz/ws", heartbeat=20, timeout=aiohttp.ClientWSTimeout(ws_close=5)) as ws:
                    await ws.send_json({"method": "subscribe", "subscription": {"type": "bbo", "coin": COIN}})
                    print("Prix %s : flux en direct connecté, alerte à %s %% en 1 min ou %s %% en 5 min" % (COIN, FAST, SLOW), flush=True); back = 1; ping = time.time()
                    while time.time() < until:
                        try: m = await ws.receive(timeout=15)
                        except asyncio.TimeoutError: raise ConnectionError("flux muet")
                        if m.type != aiohttp.WSMsgType.TEXT: raise ConnectionError("flux fermé")
                        now = time.time()
                        if now - ping > 30: await ws.send_json({"method": "ping"}); ping = now
                        d = json.loads(m.data)
                        if d.get("channel") != "bbo": continue
                        b = d["data"].get("bbo") or []
                        if len(b) < 2 or not b[0] or not b[1]: continue
                        px = (float(b[0]["px"]) + float(b[1]["px"])) / 2
                        a = det.feed(now, px)
                        if a:
                            title, body = text(a); n = await asyncio.get_running_loop().run_in_executor(None, send, title, body)
                            print("Prix : %s - %s - envoyée à %d appareil(s) en %.1f s" % (title, body, n, time.time() - now), flush=True)
                            save(); saved = now
                        if now - saved > 20: save(); saved = now
                        if now - beat > 600: beat = now; print("Prix %s : %s $" % (COIN, usd(px)), flush=True)
            except Exception as e:
                if time.time() < until: print("Prix : flux coupé (%s), reconnexion dans %d s" % (type(e).__name__, back), flush=True); await asyncio.sleep(back); back = min(15, back * 2)

if __name__ == "__main__":
    os.makedirs(STATE_DIR, exist_ok=True)
    asyncio.run(watch(time.time() + float(os.environ.get("MINUTES", "55")) * 60 + 20))
