#!/usr/bin/env python3
# Surveille le prix du BTC sur Hyperliquid en continu (flux en direct) et envoie une notification de l'app dès qu'il bouge fort :
# au moins FAST % en une minute, ou au moins SLOW % en cinq minutes. Un quart d'heure de silence par sens ensuite, avec une seule relance si le mouvement atteint MORE %. 
# Lit aussi les canaux Telegram publics de NEWS (page d'aperçu web, sans compte) : le dernier titre récent est joint à l'alerte de prix,
# et un titre publié dans les trois minutes qui suivent une alerte part dans une seconde notification.
# Tourne en arrière-plan pendant toute l'exécution de la tâche « Alertes traders ». Les appareils abonnés sont lus dans state/push_state.json, tenu à jour par tools/alerts.py.
import asyncio, datetime, html, json, os, re, sys, time
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_DIR = os.path.join(ROOT, "state"); SUBS = os.path.join(STATE_DIR, "push_state.json"); STATE = os.path.join(STATE_DIR, "price_state.json")
COIN = "BTC"
FAST, SLOW = float(os.environ.get("BTC_FAST") or 1.5), float(os.environ.get("BTC_SLOW") or 2.5)   # % en 60 secondes, % en 5 minutes (sur six mois : 6 à 7 alertes par mois)
SILENCE = 15 * 60              # secondes sans nouvelle alerte dans le même sens
MORE = 3.0                     # une seconde alerte si le mouvement atteint ce % depuis son point de départ (et un point de plus que la première), pendant le silence
STEP = 0.25                    # un point de prix gardé toutes les 250 ms au plus
NEWS = [("TreeNewsFeed", "Tree News")]   # canaux Telegram publics lus pour les titres : (identifiant du canal, nom affiché)
TG = "https://t.me/s/"         # page d'aperçu publique d'un canal
RECENT = 10 * 60               # un titre de moins de 10 minutes est joint à l'alerte de prix
AFTER = 3 * 60                 # un titre publié dans les 3 minutes après une alerte part en seconde notification
CALM, HOT = 20, 3              # secondes entre deux lectures des canaux : au calme, et quand le prix s'agite ou juste après une alerte

class Detector:
    """Reçoit les prix un par un ; rend une alerte (dict) quand le mouvement dépasse un seuil, sinon None."""
    def __init__(self, last=None):
        self.pts = deque(); self.heat = 0; self.last = dict(last or {})   # last : par sens, {"t", "ref", "more"} de la dernière alerte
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
        self.heat = max((max(abs(px / min(p[1] for p in seg) - 1), abs(px / max(p[1] for p in seg) - 1)) * 100 / pct) for win, pct in ((60, FAST), (300, SLOW)) for seg in [[p for p in self.pts if t - p[0] <= win]])   # 1 = seuil atteint
        for k, d in (("up", 1), ("down", -1)):   # le mouvement s'accentue pendant le silence : une seule relance
            prev = self.last.get(k)
            if prev and not prev["more"] and t - prev["t"] < SILENCE and d * (px / prev["ref"] - 1) * 100 >= max(MORE, prev.get("pct", 0) + 1):   # au moins MORE %, et au moins un point de plus que l'alerte déjà envoyée
                prev["more"] = True
                return {"d": d, "pct": (px / prev["ref"] - 1) * 100, "secs": max(1, round(t - prev["t"])), "from": prev["ref"], "px": px, "kind": "more"}
        return None

def posts(page):
    """Titres d'une page d'aperçu Telegram : liste de (numéro, heure en secondes, texte nettoyé), du plus ancien au plus récent."""
    out = []
    for b in page.split('<div class="tgme_widget_message_wrap')[1:]:
        n = re.search(r'data-post="[^"/]+/(\d+)"', b); t = re.search(r'<time datetime="([^"]+)"', b); x = re.search(r'<div class="tgme_widget_message_text js-message_text"[^>]*>(.*?)</div>', b, re.S)
        if not (n and t and x): continue
        try: ts = datetime.datetime.fromisoformat(t.group(1)).timestamp()
        except ValueError: continue
        s = html.unescape(re.sub(r"<[^>]+>", " ", x.group(1))); s = re.sub(r"https?://\S+", " ", s); s = "".join(c if c.isprintable() else " " for c in s)
        s = " ".join(s.split()).lstrip("* ").strip()
        if s: out.append((int(n.group(1)), ts, s[:140] + ("…" if len(s) > 140 else "")))
    return sorted(out)

class News:
    """Garde les derniers titres de chaque canal. recent(now) rend le titre à joindre à une alerte ; fresh() rend les titres arrivés depuis une alerte."""
    def __init__(self): self.seen = {}; self.last = {}; self.wait = 0; self.err = ""   # seen : canal -> {numéro: (heure, texte)} ; last : canal -> plus grand numéro connu
    def take(self, chan, items):
        new = []
        for n, ts, s in items:
            if n > self.last.get(chan, 0):
                if chan in self.last: new.append((chan, n, ts, s))   # à la première lecture, tout est déjà ancien
                self.seen.setdefault(chan, {})[n] = (ts, s)
        if items: self.last[chan] = max(self.last.get(chan, 0), items[-1][0])
        for k in sorted(self.seen.get(chan, {}))[:-30]: del self.seen[chan][k]
        return new
    def recent(self, now):
        best = None
        for chan, name in NEWS:
            for n, (ts, s) in self.seen.get(chan, {}).items():
                if 0 <= now - ts <= RECENT and (not best or ts > best[0]): best = (ts, name, s)
        return best
    async def poll(self, http):
        import aiohttp
        new = []
        for chan, name in NEWS:
            try:
                async with http.get(TG + chan, headers={"User-Agent": "Mozilla/5.0"}, timeout=aiohttp.ClientTimeout(total=8)) as r:
                    if r.status == 429: self.wait = time.time() + 120; raise ConnectionError("Telegram demande de ralentir, pause de 2 minutes")
                    if r.status != 200: raise ConnectionError("réponse %d" % r.status)
                    first = chan not in self.last; items = posts(await r.text()); new += self.take(chan, items)
                    if first: print("News : %s lu, %d titres, le dernier du %s UTC" % (name, len(items), time.strftime("%d/%m à %H:%M", time.gmtime(items[-1][1])) if items else "?"), flush=True)
                if self.err: print("News : lecture de %s rétablie" % name, flush=True); self.err = ""
            except Exception as e:
                m = str(e) or type(e).__name__
                if m != self.err: print("News : %s illisible (%s)" % (name, m), flush=True); self.err = m
        return new

def ago(s): return "à l'instant" if s < 20 else "il y a %d s" % s if s < 90 else "il y a %d min" % round(s / 60)
def usd(x): return ("%.0f" % x if x >= 1000 else "%.4g" % x).replace(".", ",") if x < 1000 else "{:,.0f}".format(x).replace(",", " ")
def dur(s): return "%d s" % s if s < 90 else "%d min" % round(s / 60)
def text(a, news=None, now=None):
    sign = "+" if a["d"] > 0 else "−"; pct = ("%.1f" % abs(a["pct"])).replace(".", ","); end = "\n%s, %s : %s" % (news[1], ago(max(0, round(now - news[0]))), news[2]) if news else " Touche pour ouvrir le ticket."
    if a["kind"] == "more": return "%s %s%s %% : le mouvement s'accentue" % (COIN, sign, pct), "%s $, parti de %s $.%s" % (usd(a["px"]), usd(a["from"]), end)
    return "%s %s%s %% en %s" % (COIN, sign, pct, dur(a["secs"])), "%s $, contre %s $ %s plus tôt.%s" % (usd(a["px"]), usd(a["from"]), dur(a["secs"]), end)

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
    back = 1; beat = 0; saved = 0; news = News(); hot = [0, 0, ""]   # hot : lecture rapide des canaux jusqu'à cette heure, seconde notification possible jusqu'à cette heure, titre de l'alerte
    loop = asyncio.get_running_loop()
    async def titles(http):   # lit les canaux en continu ; un titre qui arrive juste après une alerte de prix part en seconde notification
        while time.time() < until:
            try:
                if time.time() >= news.wait:
                    for chan, n, ts, s in await news.poll(http):
                        name = dict(NEWS)[chan]; print("News : %s - %s" % (name, s), flush=True)
                        if time.time() <= hot[1] and time.time() - ts <= RECENT:
                            hot[1] = 0; k = await loop.run_in_executor(None, send, "%s, après %s" % (name, hot[2]), s); print("News : titre envoyé à %d appareil(s)" % k, flush=True)
            except Exception as e: print("News : erreur (%s)" % type(e).__name__, flush=True)
            await asyncio.sleep(HOT if time.time() < hot[0] else CALM)
    async with aiohttp.ClientSession() as http:
        bg = asyncio.ensure_future(titles(http))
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
                        if det.heat >= 0.5: hot[0] = max(hot[0], now + 60)   # le prix s'agite : les canaux sont relus toutes les 3 secondes
                        if a:
                            title, body = text(a, news.recent(now), now); hot[0] = now + AFTER; hot[1] = now + AFTER; hot[2] = title.split(" : ")[0].split(" en ")[0]
                            n = await loop.run_in_executor(None, send, title, body)
                            print("Prix : %s - %s - envoyée à %d appareil(s) en %.1f s" % (title, body.replace("\n", " / "), n, time.time() - now), flush=True)
                            save(); saved = now
                        if now - saved > 20: save(); saved = now
                        if now - beat > 600: beat = now; print("Prix %s : %s $" % (COIN, usd(px)), flush=True)
            except Exception as e:
                if time.time() < until: print("Prix : flux coupé (%s), reconnexion dans %d s" % (type(e).__name__, back), flush=True); await asyncio.sleep(back); back = min(15, back * 2)
        bg.cancel()

if __name__ == "__main__":
    os.makedirs(STATE_DIR, exist_ok=True)
    asyncio.run(watch(time.time() + float(os.environ.get("MINUTES", "55")) * 60 + 20))
