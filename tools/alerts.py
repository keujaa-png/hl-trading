#!/usr/bin/env python3
# Envoie les alertes des traders suivis en notifications de l'app (Web Push).
# Les appareils s'inscrivent par une demande (issue) chiffrée ouverte sur le dépôt par son propriétaire : voir read_requests.
# Les règles sont dans tools/watch10.py : nouvelle position ou gros renfort d'au moins 50 % du compte du trader (1 M$ au minimum), tout mouvement de 0x15a4.
import ast, base64, hashlib, json, os, re, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_DIR = os.path.join(ROOT, "state")
STATE = os.path.join(STATE_DIR, "push_state.json")
WATCH_STATE = os.path.join(STATE_DIR, "hl_watch10_state.json")
CFG = json.load(open(os.path.join(ROOT, "push.json")))
HOSTS = ("web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", "notify.windows.com")
KEY = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
REPO = os.environ.get("GITHUB_REPOSITORY") or CFG["repo"]
API, OWNER, TOKEN = "https://api.github.com/repos/" + REPO, REPO.split("/")[0].lower(), os.environ.get("GH_TOKEN", "")
TITLE = "Abonnement notifications"
SERVER = os.environ.get("SERVER") == "1"   # lancé par tools/server.py sur le serveur permanent : pas de jeton GitHub, lecture seule des demandes d'abonnement
PCT, FLOOR = 0.5, 1e6   # seuil d'alerte : 50 % de la valeur du compte du trader, 1 M$ au minimum. Mêmes valeurs dans app.js (A_PCT, A_MIN).
# Alerte funding : moyenne sur 7 jours et sur 24 heures, en % par an. Un marché signalé ne l'est à nouveau qu'après être repassé sous F_OFF.
F_ON, F_DAY, F_OFF, F_OI, F_VOL = 25, 20, 12.5, 30e6, 5e6   # et au moins 30 M$ de positions ouvertes et 5 M$ de volume sur 24 h
# Gain potentiel : après les 36 alertes que cette règle aurait données en 2025-2026, le funding des 30 jours suivants a fait de 35 à 68 % du taux signalé (moitié centrale des cas).
# Au-delà de 40 %/an, le taux retombe plus vite : le calcul s'arrête à 40.
F_KEEP, F_CAP = (.35, .68), 40
# Seulement des marchés dont on peut acheter le sous-jacent en face du short. Ni pétrole ni gaz : leur funding compense le changement mensuel de contrat, ce n'est pas un gain.
F_MAIN = "BTC ETH SOL HYPE XRP".split()
F_XYZ = ("NVDA GOOGL MU CRCL AAPL TSLA NBIS SNDK INTC MSTR META AMZN MSFT AMD PLTR TSM IREN COIN TLT NET ORCL HOOD MRVL LITE CRWV LLY COST AVGO BABA BMNR MRNA NFLX "
         "USAR RKLB BE CRWD SMH PURRDAT GOLD SILVER SPCX CBRS DRAM SKHY SP500 XYZ100").split()
LINKS = "https://raw.githubusercontent.com/keujaa-png/bybit-spaghetti/main/linked_wallets.json"

os.makedirs(STATE_DIR, exist_ok=True)
try: st = json.load(open(STATE))
except Exception: st = {}
subs, gone, sent = st.get("subs", []), st.get("gone", []), st.get("sent", [])

def public_key(private):   # clé publique correspondant à la clé d'envoi, au format de push.json
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import serialization
    d = int.from_bytes(base64.urlsafe_b64decode(private + "=" * (-len(private) % 4)), "big")
    pub = ec.derive_private_key(d, ec.SECP256R1()).public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(pub).decode().rstrip("=")

def gh(path, data=None, method=None):   # API GitHub du dépôt, avec le jeton de l'exécution
    req = urllib.request.Request(API + path, data=None if data is None else json.dumps(data).encode(), method=method,
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "hl-trading", **({"Authorization": "Bearer " + TOKEN} if TOKEN else {})})
    with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)

def unseal(text):   # abonnement chiffré par l'app pour la clé d'envoi : clé éphémère (65 octets), iv (12), AES-GCM
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives import hashes
    blob = re.search(r"[A-Za-z0-9_-]{200,}", text or "").group(0); raw = base64.urlsafe_b64decode(blob + "=" * (-len(blob) % 4))
    d = int.from_bytes(base64.urlsafe_b64decode(KEY + "=" * (-len(KEY) % 4)), "big")
    shared = ec.derive_private_key(d, ec.SECP256R1()).exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw[:65]))
    key = HKDF(hashes.SHA256(), 32, salt=raw[:65], info=b"hl-trading abonnement v1").derive(shared)
    s = json.loads(AESGCM(key).decrypt(raw[65:77], raw[77:], None)); u = urlparse(s["endpoint"])
    if not (u.scheme == "https" and any(u.hostname == h or u.hostname.endswith("." + h) for h in HOSTS) and s["keys"]["p256dh"] and s["keys"]["auth"]): raise ValueError("abonnement refusé")
    return {"endpoint": s["endpoint"], "keys": {"p256dh": s["keys"]["p256dh"], "auth": s["keys"]["auth"]}}

def read_requests():   # demandes « Abonnement notifications … » ouvertes sur le dépôt par son propriétaire ; celles des autres comptes sont ignorées
    new = []
    if not OWNER or (not TOKEN and not SERVER): return new
    if SERVER and time.time() - st.get("req_t", 0) < 300: return new   # sans jeton, GitHub limite à 60 lectures par heure : une toutes les 5 minutes suffit
    try: issues = gh("/issues?state=all&creator=%s&per_page=30" % OWNER); st["req_t"] = time.time()
    except Exception as e:
        print("Demandes d'abonnement illisibles :", type(e).__name__); return new
    for i in reversed(issues):   # de la plus ancienne à la plus récente
        if "pull_request" in i or not i.get("title", "").startswith(TITLE) or i["user"]["login"].lower() != OWNER: continue
        opened = i["state"] == "open"
        if not opened and i.get("state_reason") != "completed": continue
        try: s = unseal(i.get("body"))
        except Exception as e:
            if opened and TOKEN: close(i, False, "Abonnement illisible (%s). Dans l'app : Alertes, « Annuler », puis « Activer les notifications »." % type(e).__name__)
            continue
        known = s["endpoint"] in [x["endpoint"] for x in subs]
        if opened and not TOKEN:   # serveur : l'appareil est pris en compte tout de suite ; la bienvenue et la fermeture de la demande restent à la tâche GitHub
            if not known and s["endpoint"] not in gone: subs.append(s)
        elif opened:   # demande à traiter : l'appareil est (ré)enregistré, même s'il avait été écarté
            if s["endpoint"] in gone: gone.remove(s["endpoint"])
            if not known: subs.append(s)
            new.append((i, s))
        elif not known and s["endpoint"] not in gone: subs.append(s)   # demande déjà traitée : sert de sauvegarde si l'état de la tâche a été perdu
    del subs[:-10]
    return new

def close(issue, ok, text):
    try:
        gh("/issues/%d/comments" % issue["number"], {"body": text})
        gh("/issues/%d" % issue["number"], {"state": "closed", "state_reason": "completed" if ok else "not_planned"}, "PATCH")
    except Exception as e: print("Demande", issue["number"], "non fermée :", type(e).__name__)

def send(title, body, only=None, **extra):
    from pywebpush import webpush, WebPushException
    data = json.dumps({"title": title, "body": body, "url": "./#trades", **extra}, ensure_ascii=False)
    n = 0
    for s in list(only if only is not None else subs):
        try:
            webpush(s, data, vapid_private_key=KEY, vapid_claims={"sub": CFG["contact"]}, ttl=3600, headers={"Urgency": "high"}); n += 1
        except WebPushException as e:
            code = getattr(e.response, "status_code", 0)
            if code in (404, 410) and s in subs: subs.remove(s); gone.append(s["endpoint"])
            print("Envoi refusé par", urlparse(s["endpoint"]).hostname, ": code", code)
        except Exception as e:
            print("Envoi impossible :", type(e).__name__)
    return n

def thresholds():   # seuil par trader, d'après la valeur des comptes publiée par la tâche « Statistiques traders » ; à défaut, les dernières valeurs connues
    try:
        if SERVER and st.get("eq") and time.time() - st.get("eq_t", 0) < 1800: raise StopIteration
        i = gh("/issues/%d" % CFG["stats"]); st["eq_t"] = time.time(); d = json.loads(re.search(r"```json\n(.*?)\n```", i.get("body") or "", re.S).group(1))
        if i["user"]["login"] != "github-actions[bot]": raise ValueError("auteur inattendu")
        st["eq"] = {k: float(v) for k, v in d["eq"].items() if float(v) >= 0}
        st["wr"] = {k: round(100 * int(v["w"]) / int(v["n"])) for k, v in (d.get("traders") or {}).items() if isinstance(v, dict) and int(v.get("n") or 0) > 0 and 0 <= int(v.get("w") or 0) <= int(v["n"])}   # win rate de chaque trader, en %
    except StopIteration: pass
    except Exception as e: print("Valeur des comptes illisible (%s) : %s." % (type(e).__name__, "dernières valeurs connues" if st.get("eq") else "seuils fixes"))
    return {lab: [max(FLOOR, PCT * v), v] for lab, v in (st.get("eq") or {}).items()}

BY_WR = {"#20"}   # ces traders sont nommés par leur seul win rate (« 33 % ») dans le titre des notifications, comme dans l'app (app.js, BY_WR)
def shown(label, wr=None):
    """Nom du trader dans le titre d'une notification."""
    wr = (st.get("wr") or {}) if wr is None else wr
    if label in BY_WR and label in wr: return "%d %%" % wr[label]
    return "Trader " + label if label.startswith("#") else label

def watch():   # lignes d'alerte déjà rédigées
    before = open(WATCH_STATE).read() if os.path.exists(WATCH_STATE) else None
    env = {k: v for k, v in os.environ.items() if k not in ("VAPID_PRIVATE_KEY", "GH_TOKEN")}; env["HOME"] = STATE_DIR; env["SEUILS"] = json.dumps(thresholds())
    out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "watch10.py")], capture_output=True, text=True, env=env, timeout=480).stdout.strip()
    if out == "ERREUR_API" or not out:   # rien n'est perdu : la prochaine exécution reprendra la même période
        if before is None:
            if os.path.exists(WATCH_STATE): os.remove(WATCH_STATE)
        else: open(WATCH_STATE, "w").write(before)
        print("API Hyperliquid injoignable, nouvel essai à la prochaine exécution."); return []
    return [] if out == "AUCUN" else [l.strip() for l in out.splitlines() if l.strip()]

def standby():   # tâche GitHub : si le serveur permanent répond et tourne bien, c'est lui qui envoie ; cette tâche continue de tout suivre, sans envoyer, prête à reprendre
    u = CFG.get("server")
    if SERVER or not u: return False
    try:
        with urllib.request.urlopen(urllib.request.Request(u.rstrip("/") + "/health", headers={"User-Agent": "hl-trading"}), timeout=6) as r: d = json.load(r)
        return bool(d.get("ok")) and abs(time.time() - float(d["t"])) < 120 and float(d["prix"]) < 60 and float(d["traders"]) < 200 and int(d["subs"]) >= 1
    except Exception: return False
ready = bool(KEY)
if not ready: print("Clé d'envoi absente : ajoute le secret VAPID_PRIVATE_KEY dans les réglages du dépôt.")
elif public_key(KEY) != CFG["vapid"]: sys.exit("Le secret VAPID_PRIVATE_KEY ne correspond pas à la clé publique de push.json.")
for issue, s in (read_requests() if ready else []):   # la demande n'est fermée comme réussie que si la notification de bienvenue est partie
    ok = send("Notifications activées", "Tu recevras ici les nouveaux trades des traders suivis.", [s]) == 1
    if not ok and s in subs: subs.remove(s)
    print("Demande", issue["number"], ": appareil enregistré, bienvenue envoyée" if ok else ": la notification de bienvenue n'est pas partie, appareil non enregistré")
    close(issue, ok, "Appareil enregistré, notification de bienvenue envoyée." if ok else "La notification de bienvenue n'a pas pu être envoyée à cet appareil : il n'est pas enregistré. Dans l'app : Alertes, « Annuler », puis « Activer les notifications ».")
if ready and os.environ.get("TEST") == "true": print("Test envoyé à", send("Test", "Les notifications de l'app fonctionnent."), "appareil(s)")

def hl(body):
    req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r: return json.load(r)

def traders():   # mêmes comptes que les alertes : la liste de tools/watch10.py et les portefeuilles rattachés
    tree = ast.parse(open(os.path.join(ROOT, "tools", "watch10.py"), encoding="utf-8").read())
    out = {lab: [m.lower()] + [s.lower() for s in subs] for lab, m, subs in next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "ACCOUNTS")}
    with urllib.request.urlopen(LINKS, timeout=20) as r: links = json.load(r).get("liens", [])
    for l in links:
        a = str(l.get("adresse", "")).lower()
        if l.get("trader") in out and re.fullmatch("0x[0-9a-f]{40}", a) and a not in out[l["trader"]]: out[l["trader"]].append(a)
    return out

def direction(L, S):   # même règle que l'app : long ou short si l'écart dépasse 5 % du total (et 10 k$), neutre sinon
    g, n = L + S, L - S
    return 0 if g < 1e4 or abs(n) < max(1e4, .05 * g) else (1 if n > 0 else -1)

def majority():   # compte les traders long et short, toutes les 4 minutes environ, et prévient quand la majorité change de camp
    if time.time() - st.get("maj_t", 0) < 230: return
    try:
        tr = traders(); jobs = [(lab, a, d) for lab, accts in tr.items() for a in accts for d in ("", "xyz")]
        with ThreadPoolExecutor(6) as ex: res = list(ex.map(lambda j: hl({"type": "clearinghouseState", "user": j[1], **({"dex": j[2]} if j[2] else {})}), jobs))
        tot = {lab: [0.0, 0.0] for lab in tr}
        for (lab, _, _), r in zip(jobs, res):
            for p in r["assetPositions"]: tot[lab][0 if float(p["position"]["szi"]) > 0 else 1] += float(p["position"]["positionValue"])
    except Exception as e:
        print("Vue d'ensemble : lecture incomplète (%s), nouvel essai au prochain passage." % type(e).__name__); return
    st["maj_t"] = time.time()
    d = [direction(L, S) for L, S in tot.values()]; L, S = d.count(1), d.count(-1); N = len(d) - L - S
    side = "long" if L >= S + 2 else "short" if S >= L + 2 else None   # il faut deux traders d'avance pour changer de camp : pas d'aller-retour à égalité
    prev = st.get("maj")
    print("Vue d'ensemble : %d long, %d short, %d neutres - majorité %s" % (L, S, N, side or ("inchangée (%s)" % prev["side"] if prev else "indécise")))
    if side and prev and prev["side"] != side and STANDBY: print("Bascule de la majorité vers", side, "- laissée au serveur")
    elif side and prev and prev["side"] != side:
        n = send("Bascule : majorité %s" % side, "%d traders long, %d short, %d neutres. Avant : %d long, %d short." % (L, S, N, prev["L"], prev["S"])) if ready and subs else 0
        print("Bascule de la majorité vers", side, "- notification envoyée à", n, "appareil(s)")
    if side: st["maj"] = {"side": side, "L": L, "S": S, "N": N}

def funding_due(now, h):   # h : funding horaire (temps en ms, taux), du plus ancien au plus récent. Rend les moyennes 7 jours et 24 heures en % par an, None si l'historique est incomplet
    w = [r for t, r in h if t > (now - 7 * 86400) * 1000]; d = [r for t, r in h if t > (now - 86400) * 1000]
    return (sum(w) / len(w) * 876000, sum(d) / len(d) * 876000) if len(w) >= 160 and len(d) >= 22 else None

def gain(w, fee):   # pour 1 M$ de position short et autant de sous-jacent, sur 30 jours, frais d'entrée et de sortie déduits (fee, en % de la position)
    a, b = (round(max(0, min(w, F_CAP) * k * 30 / 365 - fee) * 10) for k in F_KEEP)   # 1 % de 1 M$ = 10 k$
    return "%d à %d k$" % (a, b)

def funding():   # une fois par heure : prévient quand le funding d'un marché liquide reste élevé (les longs paient les shorts)
    if time.time() - st.get("fund_t", 0) < 3600: return
    on = dict(st.get("fund") or {}); new = []; now = time.time()
    try:
        m = {}
        for dex, names in (("", F_MAIN), ("xyz", F_XYZ)):
            meta, ctx = hl({"type": "metaAndAssetCtxs", **({"dex": dex} if dex else {})})
            for u, c in zip(meta["universe"], ctx):
                if u["name"].split(":")[-1] in names and not u.get("isDelisted"): m[u["name"]] = (float(c["funding"] or 0) * 876000, float(c["openInterest"]) * float(c["markPx"] or 0), float(c["dayNtlVlm"]), .25 if not dex else .12 if u.get("growthMode") == "enabled" else .28)
        # l'historique n'est lu que pour les marchés déjà signalés et ceux dont le taux du moment est élevé, pour ménager la limite de requêtes
        todo = [c for c, (f, oi, v, _) in sorted(m.items(), key=lambda x: -x[1][0]) if c in on or (f >= .6 * F_DAY and oi >= F_OI and v >= F_VOL)][:10]
        for c in todo:
            a = funding_due(now, [(x["time"], float(x["fundingRate"])) for x in hl({"type": "fundingHistory", "coin": c, "startTime": int((now - 7 * 86400) * 1000)})]); time.sleep(2)
            if not a: continue
            if c in on:
                if a[0] < F_OFF: del on[c]
            elif a[0] >= F_ON and a[1] >= F_DAY: on[c] = round(now); new.append((c, *a))
    except Exception as e:
        print("Funding : lecture incomplète (%s), nouvel essai au prochain passage." % type(e).__name__); return
    st["fund_t"] = now
    n = 0
    if new and ready and subs and not STANDBY:
        name = lambda c: c.split(":")[-1]
        if len(new) == 1:
            c, w, d = new[0]; n = send("Funding élevé : " + name(c), "%.0f %%/an sur 7 jours, %.0f %% sur 24 h.\nGain potentiel : %s en 30 jours pour 1 M$ de position, frais déduits." % (w, d, gain(w, m[c][3])), url="./", quiet=1)
        else:
            more = " +%d" % (len(new) - 4) if len(new) > 4 else ""
            n = send("Funding élevé : " + ", ".join(name(x[0]) for x in new[:4]) + more, "\n".join("%s : %.0f %%/an, %s" % (name(c), w, gain(w, m[c][3])) for c, w, d in new[:4]) + "\nGain potentiel en 30 jours pour 1 M$ de position, frais déduits.", url="./", quiet=1)
        if not n:   # rien n'est parti : ces marchés seront signalés au prochain contrôle
            for x in new: on.pop(x[0], None)
    st["fund"] = on
    print("Funding : %d marchés lus sur %d, signalés en cours : %s%s" % (len(todo), len(m), ", ".join(on) or "aucun", " - notification envoyée à %d appareil(s)" % n if new and not STANDBY else ""))

STANDBY = standby()
majority()
lines = [l for l in watch() if hashlib.sha256(l.encode()).hexdigest()[:16] not in sent]
print("Alertes :", len(lines), "- appareils abonnés :", len(subs), "- serveur actif, cette tâche reste en secours" if STANDBY else "")
if ready and subs and not STANDBY:
    for l in lines[:8]:
        who, _, rest = l.partition(" : "); label = who.split(" ")[0]
        title = shown(label) + (" (sous-compte)" if "sous-compte" in who else "")
        send(title, rest[:1].upper() + rest[1:], who=label)   # who : l'app retrouve le trader même quand le titre ne porte pas son numéro
    if len(lines) > 8: send("Traders suivis", "%d autres mouvements. Ouvre l'app pour les voir." % (len(lines) - 8))
sent += [hashlib.sha256(l.encode()).hexdigest()[:16] for l in lines]
funding()   # en dernier, juste avant d'enregistrer l'état : une panne ailleurs ne peut pas faire renvoyer la même alerte
json.dump({"subs": subs, "gone": gone[-50:], "sent": sent[-400:], "maj": st.get("maj"), "maj_t": st.get("maj_t", 0), "eq": st.get("eq"), "wr": st.get("wr"), "eq_t": st.get("eq_t", 0), "req_t": st.get("req_t", 0), "fund": st.get("fund"), "fund_t": st.get("fund_t", 0)}, open(STATE, "w"))
