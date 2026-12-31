#!/usr/bin/env python3
# Surveille en continu (flux en direct d'Hyperliquid) le prix des marchés où il y a du volume, et les titres de Tree News (flux gratuit, sans clé).
# Envoie une notification de l'app quand un marché bouge fort ET qu'une news y est associée : une dépêche, ou (hors BTC et ETH) un titre qui cite
# ce marché sans se contenter de commenter le prix, publiés dans les dix minutes avant le mouvement ou les trois minutes après. Sans news, pas d'alerte.
# Suite d'une dépêche : si une dépêche cite un marché suivi et que ce marché s'écarte ensuite d'au moins DRIFT % (× sa volatilité) du prix qu'il avait
# à la dépêche, dans les 30 minutes, l'alerte part aussi, même si la hausse ou la baisse est progressive.
# Une même news n'est jamais envoyée deux fois : une relance ou un autre marché qui bouge ensuite ne part que si une autre news y est associée.
# Mouvement fort, pour le BTC : au moins FAST % en une minute, ou au moins SLOW % en cinq minutes. Pour les autres marchés, ces seuils sont multipliés
# par leur volatilité habituelle comparée à celle du BTC. Un quart d'heure de silence par marché et par sens ensuite, avec une seule relance si le
# mouvement s'accentue. Quand tout le marché bouge ensemble, une seule notification.
# Rien de récurrent : quand une dépêche publie une statistique économique ou une décision de taux (CPI, emploi, Fed…), les alertes sont suspendues
# 30 minutes et ces titres ne sont jamais retenus.
# Tourne en arrière-plan pendant toute l'exécution de la tâche « Alertes traders ». Les appareils abonnés sont lus dans state/push_state.json, tenu à jour par tools/alerts.py.
import asyncio, json, os, re, sys, time, urllib.request
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_DIR = os.path.join(ROOT, "state"); SUBS = os.path.join(STATE_DIR, "push_state.json"); STATE = os.path.join(STATE_DIR, "price_state.json")
FAST, SLOW = float(os.environ.get("BTC_FAST") or 1.5), float(os.environ.get("BTC_SLOW") or 2.5)   # seuils du BTC : % en 60 secondes, % en 5 minutes
SILENCE = 15 * 60              # secondes sans nouvelle alerte sur le même marché dans le même sens
MORE = 3.0                     # une seconde alerte si le mouvement du BTC atteint ce % depuis son point de départ (et un point de plus que la première), pendant le silence
STEP = 0.25                    # un point de prix gardé toutes les 250 ms au plus
ALWAYS = ["BTC", "ETH", "SOL", "HYPE", "ZEC", "PUMP"]   # marchés toujours suivis
VOL_MIN, MAX_COINS = 50e6, 8   # s'y ajoutent les marchés à plus de 50 M$ de volume sur 24 h, 8 marchés au plus
K0 = {"BTC": 1.0, "ETH": 1.4, "SOL": 1.5, "HYPE": 2.0, "ZEC": 2.8, "PUMP": 2.6}   # volatilité comparée au BTC, si Hyperliquid ne répond pas au départ
K_MAX, K_AGE = 6.0, 12 * 3600  # multiplicateur plafonné ; recalculé toutes les 12 heures
BUSY = 0.25                    # journée agitée : chaque notification de prix envoyée dans l'heure relève tous les seuils de 25 %
GROUP = 5 * 60                 # mouvement d'ensemble : pendant 5 minutes, les autres marchés qui suivent dans le même sens ne sont pas notifiés à part
TREE = "wss://news.treeofalpha.com/ws"   # flux en direct de Tree News, ouvert à tous ; en gratuit, les blogs et les sources officielles arrivent avec 5 secondes de retard
BREAKING = {"aggrnews": "Aggr News", "treenewsfeed": "Tree News"}   # comptes X qui ne publient que des dépêches : toujours retenus
MEDIA = {"theblockco", "coindesk", "wublockchain", "lookonchain"}   # comptes X de médias : retenus pour le BTC quand ils en parlent
WIRES = ("Terminal", "Bloomberg")   # sources de dépêches du flux, retenues si elles arrivent
MACRO = re.compile(r"\b(CPI|PPI|PCE|NFP|NON-?FARM|PAYROLLS?|JOBLESS CLAIMS|UNEMPLOYMENT RATE|GDP|RETAIL SALES|ISM|PMI|JOLTS|CONSUMER (PRICES?|SENTIMENT|CONFIDENCE)|PRODUCER PRICES?|INFLATION (RATE|DATA|REPORT)|FOMC|RATE DECISION|(FED|ECB|BOJ|BOE|PBOC) (RAISES|HIKES|CUTS|LOWERS|HOLDS|LEAVES|KEEPS|MAINTAINS)|(RAISES|HIKES|CUTS|LOWERS|HOLDS|LEAVES|KEEPS) (INTEREST )?RATES?)\b", re.I)   # statistiques économiques et décisions de taux, publiées à heure fixe : jamais retenues
MUTE = 30 * 60                 # après une telle publication, annoncée par une dépêche : aucune alerte de prix pendant 30 minutes, sur aucun marché
SLOT, HOLD = 45, 4             # ces publications tombent à l'heure pile ou à la demie : une alerte dans les 45 secondes qui suivent attend 4 secondes de voir si une dépêche l'explique
STRICT = {"BTC", "ETH"}        # marchés dont tout le monde parle en permanence : seule une dépêche compte comme news associée
COMMENT = re.compile(r"\b(price|prices|falls?|fell|drops?|dropped|plunges?|plummets?|slides?|slips?|sinks?|sank|crash(es|ed)?|tumbles?|dips?|surges?|soars?|jumps?|rall(y|ies|ied)|spikes?|climbs?|rebounds?|reclaims?|recovers?|liquidat\w*|sell-?off|all-time high)\b|[+-]\d+(\.\d+)? ?%|\b\d+(\.\d+)? ?% (up|down|gain|drop|loss)", re.I)   # un titre qui commente le prix raconte le mouvement, il ne l'explique pas
RECENT = 10 * 60               # news associée : publiée dans les 10 minutes avant le mouvement…
AFTER = 3 * 60                 # … ou dans les 3 minutes après (l'alerte part alors à l'arrivée de la news)
DRIFT, FOLLOW = 1.0, 30 * 60   # suite d'une dépêche qui cite un marché : alerte si ce marché s'écarte d'au moins DRIFT % (BTC ; × volatilité pour les autres) de son prix à la dépêche, dans les 30 minutes

SERVER = os.environ.get("SERVER") == "1"   # lancé par tools/server.py sur le serveur permanent
LAST = {"px": 0.0, "news": 0.0}   # heure du dernier prix reçu et de la dernière connexion au flux de news : lus par le serveur pour dire s'il tourne bien
STANDBY = {"on": False}        # tâche GitHub : le serveur permanent tourne, c'est lui qui envoie

class Detector:
    """Un marché. Reçoit ses prix un par un ; rend une alerte (dict) quand le mouvement dépasse un seuil, sinon None. k : volatilité comparée au BTC."""
    def __init__(self, last=None, k=1.0):
        self.pts = deque(); self.last = dict(last or {}); self.fast, self.slow, self.more = FAST * k, SLOW * k, MORE * k   # last : par sens, {"t", "ref", "more", "pct"} de la dernière alerte
    def feed(self, t, px, x=1.0):   # x : relèvement des seuils quand la journée est agitée
        if self.pts and t - self.pts[-1][0] < STEP: return None
        self.pts.append((t, px))
        while t - self.pts[0][0] > 300: self.pts.popleft()
        for win, pct in ((60, self.fast * x), (300, self.slow * x)):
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
            if prev and not prev["more"] and t - prev["t"] < SILENCE and d * (px / prev["ref"] - 1) * 100 >= max(self.more, prev.get("pct", 0) + self.fast * 2 / 3):   # au moins MORE %, et nettement plus que l'alerte déjà envoyée
                prev["more"] = True
                return {"d": d, "pct": (px / prev["ref"] - 1) * 100, "secs": max(1, round(t - prev["t"])), "from": prev["ref"], "px": px, "kind": "more"}
        return None
    def drift(self, d, t):
        """Mouvement en cours dans le sens d : (% sur cinq minutes, part du seuil atteinte, de 0 à 1 et plus)."""
        if not self.pts or t - self.pts[-1][0] > 30: return 0, 0
        px = self.pts[-1][1]; best = (0, 0)
        for win, pct in ((60, self.fast), (300, self.slow)):
            seg = [p[1] for p in self.pts if t - p[0] <= win]
            if seg: m = (px / (min(seg) if d > 0 else max(seg)) - 1) * 100; best = (m, max(best[1], d * m / pct))
        return best

class Market:
    """Tous les marchés suivis. feed() rend l'alerte à notifier, ou None : quand tout le marché bouge ensemble, seule la première alerte part, et elle cite les autres marchés qui bougent."""
    def __init__(self, ks, last=None):
        self.det = {c: Detector((last or {}).get(c), k) for c, k in ks.items()}; self.sent = {}; self.log = deque()   # sent : ("BTC", "MKT" ou "ALT", sens) -> heure de la dernière notification ; log : heures des notifications de la dernière heure
    def feed(self, coin, t, px):
        while self.log and t - self.log[0] > 3600: self.log.popleft()
        a = self.det[coin].feed(t, px, 1 + BUSY * len(self.log))
        if not a: return None
        d = a["d"]; a["coin"] = coin
        mkt = coin != "BTC" and "BTC" in self.det and self.det["BTC"].drift(d, t)[1] >= 0.5   # le BTC bouge aussi dans ce sens : c'est un mouvement d'ensemble
        if coin != "BTC":
            if t - self.sent.get(("BTC", d), 0) < GROUP: return None   # le BTC vient d'être annoncé dans ce sens : ce marché suit
            if mkt and t - self.sent.get(("MKT", d), 0) < GROUP: return None   # le mouvement d'ensemble vient d'être annoncé avec un autre marché
        elif a["kind"] == "move" and t - self.sent.get(("MKT", d), 0) < GROUP: return None   # déjà annoncé avec un autre marché, qui citait le BTC ; la relance du BTC reste possible
        if a["kind"] == "move": self.sent[("BTC" if coin == "BTC" else "MKT" if mkt else "ALT", d)] = t
        self.log.append(t)
        o = [(c, x.drift(d, t)) for c, x in self.det.items() if c != coin]
        a["others"] = [(c, m) for c, (m, h) in sorted(o, key=lambda y: -y[1][1]) if h >= 0.5][:3]   # les autres marchés qui bougent dans le même sens
        return a
    def after(self, coin, t, px, ref, t0):
        """Suite d'une dépêche parue à l'heure t0, quand le marché valait ref : rend l'alerte s'il s'en est écarté d'au moins DRIFT % (× sa volatilité), sinon None."""
        while self.log and t - self.log[0] > 3600: self.log.popleft()
        det = self.det[coin]; move = (px / ref - 1) * 100; d = 1 if move > 0 else -1; k = "up" if d > 0 else "down"; prev = det.last.get(k)
        if abs(move) < DRIFT * det.fast / FAST * (1 + BUSY * len(self.log)): return None
        if prev and t - prev["t"] < SILENCE: return None   # ce mouvement vient d'être annoncé
        if coin != "BTC" and t - self.sent.get(("BTC", d), 0) < GROUP: return None   # le BTC vient d'être annoncé dans ce sens : ce marché suit
        det.last[k] = {"t": t, "ref": ref, "more": False, "pct": abs(move)}; self.sent[("BTC" if coin == "BTC" else "ALT", d)] = t; self.log.append(t)
        return {"d": d, "pct": move, "secs": max(1, round(t - t0)), "from": ref, "px": px, "kind": "move", "coin": coin, "others": []}

class Follow:
    """Dépêches à suivre : marché -> {"t", "px", "end", "h"}. add() ouvre une fenêtre de 30 minutes pour chaque marché suivi que la dépêche cite ; get() rend la fenêtre encore ouverte."""
    def __init__(self, old=None):
        self.w = {}
        for c, v in (old.items() if isinstance(old, dict) else ()):
            try: h = v["h"]; self.w[str(c)] = {"t": float(v["t"]), "px": float(v["px"]), "end": float(v["end"]), "h": (float(h[0]), int(h[1]), str(h[2]), str(h[3]), {str(x) for x in h[4]})}
            except Exception: pass
    def add(self, h, now, px):   # px : marché -> dernier prix connu
        if h[1] != 1: return
        for c, p in px.items():
            if alias(c) in h[4] and p > 0 and (c not in self.w or now > self.w[c]["end"]): self.w[c] = {"t": now, "px": p, "end": now + FOLLOW, "h": h}
    def get(self, c, now):
        w = self.w.get(c)
        if w and now > w["end"]: del self.w[c]; return None
        return w
    def dump(self): return {c: {"t": w["t"], "px": w["px"], "end": w["end"], "h": list(w["h"][:4]) + [sorted(w["h"][4])]} for c, w in self.w.items()}

def clean(s, n=140):
    s = re.sub(r"https?://\S+", " ", str(s)); s = "".join(c if c.isprintable() else " " for c in s); s = re.sub(r"^\s*\[[^\]]{1,4}\]\s*", "", s)
    s = " ".join(s.split()).lstrip("* ").strip(); return s[:n] + ("…" if len(s) > n else "")
def macro(d):
    """Ce message est-il une dépêche qui publie une statistique économique ou une décision de taux ?"""
    h = parse(d); return bool(h and h[0] == 1 and MACRO.search(h[2]))
def headline(d):
    """Lit un message du flux Tree News. Rend (rang, nom de la source, texte, marchés cités) ou None s'il ne nous sert pas.
    Rang 1 : dépêche. Rang 2 : média qui parle du BTC. Rang 3 : autre titre qui cite un marché."""
    h = parse(d)
    if not h or MACRO.search(h[2]): return None
    rank, name, txt, coins = h
    if re.search(r"\b(BTC|BITCOIN)\b", txt, re.I): coins.add("BTC")
    elif rank == 2: rank = 3   # un média qui ne parle pas du BTC ne vaut que pour les marchés qu'il cite
    if rank == 3 and not coins: return None
    return rank, name, txt, coins
def parse(d):
    if not isinstance(d, dict) or not isinstance(d.get("title"), str): return None
    info = d.get("info") if isinstance(d.get("info"), dict) else {}; src = d.get("source"); title = d["title"]; body = d.get("body") if isinstance(d.get("body"), str) else ""
    if info.get("isReply") or info.get("isRetweet"): return None
    sug = d.get("suggestions") if isinstance(d.get("suggestions"), list) else []
    coins = {str(s.get("coin")).upper() for s in sug if isinstance(s, dict) and isinstance(s.get("coin"), str) and 1 <= len(s["coin"]) <= 12}
    if isinstance(d.get("coin"), str) and 1 <= len(d["coin"]) <= 12: coins.add(d["coin"].upper())
    m = re.match(r"\s*(.{1,60}?)\s*\(@(\w{1,30})\)\s*:?\s*", title)   # message venu de X : « Nom (@compte): texte », ou le texte dans body
    if m and (src in (None, "Twitter") or info.get("twitterId")):
        acct = m.group(2).lower(); txt = clean(title[m.end():] or body); name = BREAKING.get(acct) or clean(m.group(1), 30); rank = 1 if acct in BREAKING else 2 if acct in MEDIA else 3
    elif src in WIRES: txt = clean(title); name = "Bloomberg" if src == "Bloomberg" else "Tree News"; rank = 1
    elif src in ("Blogs", "usGov"):
        head, sep, rest = title.partition(": "); ok = sep and len(head) <= 30 and clean(rest)
        txt = clean(rest) if ok else clean(title); name = (clean(head, 30).title() if head.isupper() and len(head) > 4 else clean(head, 30)) if ok else "Tree News"; rank = 2
    elif isinstance(src, str) and src:   # annonces d'exchanges (Binance, Upbit, Bithumb…) : la traduction anglaise quand elle existe
        txt = clean(d["en"] if isinstance(d.get("en"), str) and d["en"].strip() else title); name = clean(src, 20); rank = 3
    else: return None
    if txt.upper().startswith(name.upper() + ": "): txt = txt[len(name) + 2:].strip()   # « THE BLOCK: … » publié par le compte The Block
    return (rank, name, txt, coins) if txt else None

def assoc(h, coin):
    """Ce titre est-il une news associée à un mouvement de ce marché ? Une dépêche l'est toujours. Hors BTC et ETH, un titre qui cite le marché aussi, sauf s'il ne fait que commenter le prix."""
    return h[0] == 1 or (coin not in STRICT and alias(coin) in h[3] and not COMMENT.search(h[2]))
def alias(coin): return coin[1:] if len(coin) > 1 and coin[0] == "k" and coin[1:].isupper() else coin.upper()   # kPEPE sur Hyperliquid = PEPE dans les titres

def same(a, b):
    """Deux titres disent-ils la même chose ? Même texte, ou au moins 60 % des mots du plus court en commun (la même dépêche reprise avec une variante)."""
    if a == b: return True
    A, B = set(re.findall(r"[A-Z0-9$]{4,}", a.upper())), set(re.findall(r"[A-Z0-9$]{4,}", b.upper())); n = min(len(A), len(B))
    return n >= 4 and len(A & B) / n >= 0.6

class News:
    """Garde les titres récents. add() range un message du flux ; recent() rend la news associée à un mouvement ; use() note qu'elle a été envoyée : une même news n'est jamais envoyée deux fois."""
    def __init__(self): self.items = deque(maxlen=400); self.ids = deque(maxlen=3000); self.n = 0; self.used = deque(maxlen=100)
    def use(self, x): self.used.append(x[3])
    def sent(self, x): return any(same(x[3], u) for u in self.used)
    def add(self, d, now):
        h = headline(d)
        if not h: return None
        k = str(d.get("_id") or h[2])
        if k in self.ids or any(x[3] == h[2] for x in self.items): return None   # déjà reçu (le même titre revient parfois par deux sources)
        t = d.get("time"); ts = t / 1000 if isinstance(t, (int, float)) and not isinstance(t, bool) and abs(t / 1000 - now) < 3600 else now
        self.ids.append(k); x = (ts,) + h; self.items.append(x); self.n += 1; return x
    def recent(self, now, coin="BTC"):
        ok = [x for x in self.items if -30 <= now - x[0] <= RECENT and assoc(x[1:], coin) and not self.sent(x)]
        return max(ok, key=lambda x: (alias(coin) in x[4], x[1] == 1, x[0])) if ok else None   # un titre qui cite ce marché d'abord, puis une dépêche, puis le plus récent

def ago(s): return "à l'instant" if s < 20 else "il y a %d s" % s if s < 90 else "il y a %d min" % round(s / 60)
def usd(x): return "{:,.0f}".format(x).replace(",", " ") if x >= 1000 else ("%.2f" % x if x >= 10 else "%.4g" % x).replace(".", ",")
def dur(s): return "%d s" % s if s < 90 else "%d min" % round(s / 60)
def pc(x): return ("+" if x > 0 else "−") + ("%.1f" % abs(x)).replace(".", ",") + " %"
def text(a, news=None, now=None, since=0):   # since : secondes écoulées depuis le mouvement, quand l'alerte a attendu sa news
    coin = a.get("coin", "BTC"); end = ""; pre = "Il y a %s : " % dur(round(since)) if since >= 20 else ""
    if a.get("others"): end += "\nAussi : " + ", ".join("%s %s" % (c, pc(m)) for c, m in a["others"])
    if news: end += "\n%s, %s : %s" % (news[2], ago(max(0, round(now - news[0]))), news[3])
    if not end: end = " Touche pour ouvrir le ticket."
    if a["kind"] == "more": return "%s %s : le mouvement s'accentue" % (coin, pc(a["pct"])), "%s%s $, parti de %s $.%s" % (pre, usd(a["px"]), usd(a["from"]), end)
    return "%s %s en %s" % (coin, pc(a["pct"]), dur(a["secs"])), "%s%s $, contre %s $ %s plus tôt.%s" % (pre, usd(a["px"]), usd(a["from"]), dur(a["secs"]), end)

def send(title, body, coin="BTC"):
    from pywebpush import webpush
    try: cfg = json.load(open(os.path.join(ROOT, "push.json"))); subs = json.load(open(SUBS)).get("subs") or []
    except Exception: subs = []
    key = os.environ.get("VAPID_PRIVATE_KEY", "").strip(); n = 0
    if not key or STANDBY["on"]: return 0
    data = json.dumps({"title": title, "body": body, "url": "./#ordre:" + coin}, ensure_ascii=False)
    for s in subs:
        try: webpush(s, data, vapid_private_key=key, vapid_claims={"sub": cfg["contact"]}, ttl=120, headers={"Urgency": "high"}); n += 1   # périmée au bout de 2 minutes : une alerte de prix en retard ne sert à rien
        except Exception as e: print("Prix : envoi impossible (%s)" % type(e).__name__, flush=True)
    return n

def hl(body):
    return json.loads(urllib.request.urlopen(urllib.request.Request("https://api.hyperliquid.xyz/info", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}), timeout=15).read())
def markets(known=()):
    """Marchés à suivre : ceux d'ALWAYS, plus ceux qui ont le plus de volume sur 24 heures. known : ceux de l'exécution précédente, gardés si Hyperliquid ne répond pas."""
    for k in range(2):
        try:
            meta, ctx = hl({"type": "metaAndAssetCtxs"}); vol = {u["name"]: float(c["dayNtlVlm"]) for u, c in zip(meta["universe"], ctx) if not u.get("isDelisted")}
            base = [c for c in ALWAYS if c in vol]; more = [c for c in sorted(vol, key=vol.get, reverse=True) if vol[c] >= VOL_MIN and c not in ALWAYS and re.fullmatch(r"[A-Za-z0-9]{1,12}", c)]
            return (base + more)[:max(MAX_COINS, len(base))]
        except Exception as e:
            print("Prix : liste des marchés illisible (%s %s)%s" % (type(e).__name__, getattr(e, "code", ""), ", nouvel essai dans 10 s" if k == 0 else ", marchés précédents gardés"), flush=True)
            if k == 0: time.sleep(10)
    return list(ALWAYS) + [c for c in known if c not in ALWAYS and re.fullmatch(r"[A-Za-z0-9]{1,12}", str(c))][:max(0, MAX_COINS - len(ALWAYS))]
def vols(coins):
    """Volatilité de chaque marché comparée au BTC : mouvement moyen sur 15 minutes, sur les dix derniers jours. Lève une erreur si Hyperliquid ne répond pas."""
    v = {}
    for c in coins:
        r = hl({"type": "candleSnapshot", "req": {"coin": c, "interval": "15m", "startTime": int((time.time() - 10 * 86400) * 1000), "endTime": int(time.time() * 1000)}})
        x = [abs(float(k["c"]) / float(k["o"]) - 1) for k in r if float(k["o"]) > 0]; v[c] = sum(x) / len(x) if len(x) >= 96 else None; time.sleep(5)   # espacé, pour ne pas gêner la surveillance des traders
    if not v.get("BTC"): raise ValueError("pas de prix BTC")
    return {c: 1.0 if c == "BTC" else round(min(K_MAX, max(1.0, v[c] / v["BTC"])), 2) if v.get(c) else K0.get(c, 3.0) for c in coins}

async def watch(until):
    import aiohttp
    try: old = json.load(open(STATE))
    except Exception: old = {}
    loop = asyncio.get_running_loop(); oks = old.get("ks") if isinstance(old.get("ks"), dict) else {}; coins = await loop.run_in_executor(None, markets, list(oks))
    ks = {c: 1.0 if c == "BTC" else float(oks.get(c) or K0.get(c, 3.0)) for c in coins}; ks_t = float(old.get("ks_t") or 0) if all(c in oks for c in coins) else 0
    last = old.get("last") if isinstance(old.get("last"), dict) and all(isinstance(v, dict) and set(v) <= {"up", "down"} for v in old["last"].values()) else {}
    mk = Market(ks, last); pts = old.get("pts") if isinstance(old.get("pts"), dict) else {}
    for c, det in mk.det.items(): det.pts.extend((t, px) for t, px in pts.get(c) or [] if 0 < time.time() - t <= 300)   # prix des cinq dernières minutes, gardés d'une exécution à l'autre : un mouvement pendant le relais est vu à la reprise
    follow = Follow(old.get("follow")); news = News(); news.used.extend(u for u in (old.get("used") if isinstance(old.get("used"), list) else []) if isinstance(u, str))   # gardés d'une exécution à l'autre : fenêtres ouvertes, news déjà envoyées
    def show(): print("Prix : marchés suivis et seuils (%% en 1 min, %% en 5 min) : %s" % ", ".join("%s %.1f/%.1f" % (c, d.fast, d.slow) for c, d in mk.det.items()), flush=True)
    show()
    def save():
        out = {}
        for c, det in mk.det.items():
            keep = []
            for p in det.pts:
                if not keep or p[0] - keep[-1][0] >= 5: keep.append(p)
            out[c] = keep
        try: json.dump({"last": {c: d.last for c, d in mk.det.items()}, "pts": out, "ks": ks, "ks_t": ks_t, "follow": follow.dump(), "used": list(news.used)}, open(STATE + ".tmp", "w")); os.replace(STATE + ".tmp", STATE)
        except Exception: pass
    async def refresh():   # volatilités recalculées toutes les 12 heures, en arrière-plan : la surveillance démarre tout de suite avec les valeurs gardées
        nonlocal ks, ks_t
        await asyncio.sleep(45)
        for k in range(3):
            if time.time() - ks_t <= K_AGE or time.time() > until - 120: return
            try: new = await loop.run_in_executor(None, vols, list(mk.det))
            except Exception as e: print("Prix : volatilités illisibles (%s %s), valeurs gardées" % (type(e).__name__, getattr(e, "code", "")), flush=True); await asyncio.sleep(300); continue
            ks = new; ks_t = time.time()
            for c, d in mk.det.items(): d.fast, d.slow, d.more = FAST * ks[c], SLOW * ks[c], MORE * ks[c]
            show(); save(); return
    mute = [0.0, ""]   # aucune alerte de prix jusqu'à cette heure, et la dépêche qui l'a décidé
    pending = {}   # marché -> (alerte, heure) : mouvement détecté sans news associée, gardé 3 minutes au cas où elle arrive
    back = 1; beat = 0; saved = 0; hot = {}   # hot : marché -> (seconde notification possible jusqu'à cette heure, titre de l'alerte)
    async def backup(http):   # tâche GitHub seulement : toutes les 45 secondes, regarde si le serveur permanent tourne ; si oui, rien n'est envoyé d'ici
        try: url = json.load(open(os.path.join(ROOT, "push.json"))).get("server")
        except Exception: url = None
        while url and not SERVER and time.time() < until:
            try:
                async with http.get(url.rstrip("/") + "/health", timeout=aiohttp.ClientTimeout(total=6)) as r: d = await r.json()
                on = bool(d.get("ok")) and abs(time.time() - float(d["t"])) < 120 and float(d["prix"]) < 60 and int(d["subs"]) >= 1
            except Exception: on = False
            if on != STANDBY["on"]: STANDBY["on"] = on; print("Prix : %s" % ("serveur actif, cette tâche reste en secours" if on else "serveur muet, cette tâche reprend les envois"), flush=True)
            await asyncio.sleep(45)
    async def titles(http):   # reçoit les titres en continu ; un titre qui arrive juste après une alerte de prix part en seconde notification
        wait = 1; told = time.time()
        while time.time() < until:
            try:
                async with http.ws_connect(TREE, heartbeat=20, timeout=aiohttp.ClientWSTimeout(ws_close=5), max_msg_size=1 << 20) as ws:
                    print("News : flux Tree News connecté", flush=True); t0 = time.time(); LAST["news"] = t0
                    while time.time() < until:
                        try: m = await ws.receive(timeout=60)
                        except asyncio.TimeoutError: continue   # pas de titre pendant une minute : normal aux heures creuses, le ping garde la ligne ouverte
                        if m.type != aiohttp.WSMsgType.TEXT: raise ConnectionError("flux fermé")
                        if time.time() - t0 > 60: wait = 1
                        try: d = json.loads(m.data)
                        except ValueError: continue
                        now = time.time()
                        if macro(d):
                            t = d.get("time"); age = now - t / 1000 if isinstance(t, (int, float)) and not isinstance(t, bool) else 0
                            if age < 120: mute[0] = now + MUTE; mute[1] = parse(d)[2][:80]; hot.clear(); pending.clear(); follow.w.clear(); print("News : publication à heure fixe (%s) - alertes de prix suspendues %d minutes" % (mute[1], MUTE // 60), flush=True)
                            continue
                        h = news.add(d, now)
                        if not h: continue
                        if h[1] == 1: print("News : %s - %s" % (h[2], h[3]), flush=True)
                        if news.sent(h): continue   # reprise d'une news déjà envoyée
                        if now >= mute[0]: follow.add(h, now, {c: det.pts[-1][1] for c, det in mk.det.items() if det.pts and now - det.pts[-1][0] < 30})   # dépêche qui cite un marché suivi : son prix est noté, pour 30 minutes
                        for x in [x for x, (_, t) in pending.items() if now - t > AFTER]: pending.pop(x)
                        ready = [c for c in pending if now - h[0] <= RECENT and assoc(h[1:], c)]   # des mouvements attendaient leur news : elle arrive, l'alerte part (une seule, pour le marché le plus concerné)
                        who = [c for c, (end, _) in hot.items() if now <= end and now - h[0] <= RECENT and assoc(h[1:], c)]
                        if ready:
                            c = max(ready, key=lambda c: (alias(c) in h[4], abs(pending[c][0]["pct"]) / mk.det[c].fast)); a, t = pending[c]
                            for x in ready: pending.pop(x, None)
                            for x in who: hot.pop(x, None)
                            title, body = text(a, h, now, now - t); mk.log.append(now); hot[c] = (now + AFTER, title.split(" : ")[0].split(" en ")[0]); news.use(h)
                            k = await loop.run_in_executor(None, send, title, body, c); print("Prix : %s - %s - envoyée à %d appareil(s), %d s après le mouvement" % (title, body.replace("\n", " / "), k, now - t), flush=True)
                        elif who:
                            c = max(who, key=lambda c: (alias(c) in h[4], hot[c][0])); label = hot[c][1]
                            for x in who: hot.pop(x, None)
                            news.use(h); k = await loop.run_in_executor(None, send, "%s, après %s" % (h[2], label), h[3], c); print("News : %s - %s - envoyé à %d appareil(s) après %s" % (h[2], h[3], k, label), flush=True)
                        if now - told > 1800: told = now; print("News : %d titres retenus depuis le départ" % news.n, flush=True)
            except Exception as e:
                if time.time() < until: print("News : flux coupé (%s), reconnexion dans %d s" % (type(e).__name__, wait), flush=True); await asyncio.sleep(wait); wait = min(60, wait * 2)
    async with aiohttp.ClientSession() as http:
        bg = asyncio.ensure_future(titles(http)); bg2 = asyncio.ensure_future(refresh()); bg3 = asyncio.ensure_future(backup(http))
        while time.time() < until:
            try:
                async with http.ws_connect("wss://api.hyperliquid.xyz/ws", heartbeat=20, timeout=aiohttp.ClientWSTimeout(ws_close=5)) as ws:
                    for c in mk.det: await ws.send_json({"method": "subscribe", "subscription": {"type": "bbo", "coin": c}})
                    print("Prix : flux en direct connecté pour %d marchés" % len(mk.det), flush=True); back = 1; ping = time.time()
                    while time.time() < until:
                        try: m = await ws.receive(timeout=15)
                        except asyncio.TimeoutError: raise ConnectionError("flux muet")
                        if m.type != aiohttp.WSMsgType.TEXT: raise ConnectionError("flux fermé")
                        now = time.time()
                        if now - ping > 30: await ws.send_json({"method": "ping"}); ping = now
                        d = json.loads(m.data)
                        if d.get("channel") != "bbo": continue
                        c = d["data"].get("coin"); b = d["data"].get("bbo") or []
                        if c not in mk.det or len(b) < 2 or not b[0] or not b[1]: continue
                        px = (float(b[0]["px"]) + float(b[1]["px"])) / 2; LAST["px"] = now
                        a = mk.feed(c, now, px)
                        if a and now >= mute[0] and now % 1800 < SLOT: await asyncio.sleep(HOLD)   # juste après l'heure pile ou la demie : laisse à la dépêche le temps d'arriver
                        if a and time.time() < mute[0]:
                            mk.log.pop(); pending.pop(c, None); print("Prix : %s - non envoyée, publication à heure fixe (%s)" % (text(a)[0], mute[1]), flush=True); a = None; save(); saved = now
                        if a and not news.recent(now, c):   # pas de news associée : pas d'alerte, sauf si la news arrive dans les 3 minutes
                            mk.log.pop(); pending[c] = (a, now); print("Prix : %s - gardée 3 minutes en attente d'une news associée" % text(a)[0], flush=True); a = None
                        if a:
                            pending.pop(c, None); nw = news.recent(now, c); title, body = text(a, nw, now); hot[c] = (now + AFTER, title.split(" : ")[0].split(" en ")[0]); news.use(nw)
                            n = await loop.run_in_executor(None, send, title, body, c)
                            print("Prix : %s - %s - envoyée à %d appareil(s) en %.1f s" % (title, body.replace("\n", " / "), n, time.time() - now), flush=True)
                            save(); saved = now
                        w = None if a or now < mute[0] else follow.get(c, now)   # suite d'une dépêche : le marché qu'elle cite s'est-il écarté de son prix d'alors ?
                        if w and news.sent(w["h"]): follow.w.pop(c, None); w = None   # cette dépêche est déjà partie avec une autre alerte
                        f = mk.after(c, now, px, w["px"], w["t"]) if w else None
                        if f:
                            follow.w.pop(c, None); title, body = text(f, w["h"], now); news.use(w["h"]); n = await loop.run_in_executor(None, send, title, body, c)
                            print("Prix : %s - %s - suite de dépêche, envoyée à %d appareil(s)" % (title, body.replace("\n", " / "), n), flush=True); save(); saved = now
                        if now - saved > 20: save(); saved = now
                        if now - beat > 600 and c == "BTC": beat = now; print("Prix BTC : %s $" % usd(px), flush=True)
            except Exception as e:
                if time.time() < until: print("Prix : flux coupé (%s), reconnexion dans %d s" % (type(e).__name__, back), flush=True); await asyncio.sleep(back); back = min(15, back * 2)
        bg.cancel(); bg2.cancel(); bg3.cancel()

if __name__ == "__main__":
    os.makedirs(STATE_DIR, exist_ok=True)
    asyncio.run(watch(time.time() + float(os.environ.get("MINUTES", "55")) * 60 + 20))
