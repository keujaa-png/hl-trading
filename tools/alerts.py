#!/usr/bin/env python3
# Envoie les alertes des traders suivis en notifications de l'app (Web Push).
# Les règles sont celles des alertes ntfy : tools/watch10.py, repris tel quel (seuils de 1 à 3 M$ selon le trader, tout mouvement de 0x15a4).
import base64, hashlib, json, os, subprocess, sys, urllib.request
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_DIR = os.path.join(ROOT, "state")
STATE = os.path.join(STATE_DIR, "push_state.json")
WATCH_STATE = os.path.join(STATE_DIR, "hl_watch10_state.json")
CFG = json.load(open(os.path.join(ROOT, "push.json")))
HOSTS = ("web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", "notify.windows.com")
KEY = os.environ.get("VAPID_PRIVATE_KEY", "").strip()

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

def read_mailbox():   # abonnements déposés par l'app
    new = []
    try:
        with urllib.request.urlopen("https://ntfy.sh/%s/json?poll=1&since=12h" % CFG["mailbox"], timeout=30) as r: lines = r.read().decode().splitlines()
    except Exception as e:
        print("Boîte des abonnements illisible :", type(e).__name__); return new
    for l in lines:
        try:
            s = json.loads(json.loads(l).get("message", "")); u = urlparse(s["endpoint"])
            ok = u.scheme == "https" and any(u.hostname == h or u.hostname.endswith("." + h) for h in HOSTS) and s["keys"]["p256dh"] and s["keys"]["auth"]
        except Exception: continue
        if ok and s["endpoint"] not in gone and s["endpoint"] not in [x["endpoint"] for x in subs]:
            s = {"endpoint": s["endpoint"], "keys": {"p256dh": s["keys"]["p256dh"], "auth": s["keys"]["auth"]}}
            subs.append(s); new.append(s)
    del subs[:-10]
    return new

def send(title, body, only=None):
    from pywebpush import webpush, WebPushException
    data = json.dumps({"title": title, "body": body, "url": "./#trades"}, ensure_ascii=False)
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

def watch():   # lignes d'alerte déjà rédigées, comme pour ntfy
    before = open(WATCH_STATE).read() if os.path.exists(WATCH_STATE) else None
    env = {k: v for k, v in os.environ.items() if k != "VAPID_PRIVATE_KEY"}; env["HOME"] = STATE_DIR
    out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "watch10.py")], capture_output=True, text=True, env=env, timeout=480).stdout.strip()
    if out == "ERREUR_API" or not out:   # rien n'est perdu : la prochaine exécution reprendra la même période
        if before is None:
            if os.path.exists(WATCH_STATE): os.remove(WATCH_STATE)
        else: open(WATCH_STATE, "w").write(before)
        print("API Hyperliquid injoignable, nouvel essai à la prochaine exécution."); return []
    return [] if out == "AUCUN" else [l.strip() for l in out.splitlines() if l.strip()]

new = read_mailbox()
ready = bool(KEY)
if not ready: print("Clé d'envoi absente : ajoute le secret VAPID_PRIVATE_KEY dans les réglages du dépôt.")
elif public_key(KEY) != CFG["vapid"]: sys.exit("Le secret VAPID_PRIVATE_KEY ne correspond pas à la clé publique de push.json.")
if ready and new: print("Nouveaux appareils :", len(new), "- message de bienvenue envoyé à", send("Notifications activées", "Tu recevras ici les nouveaux trades des traders suivis.", new))
if ready and os.environ.get("TEST") == "true": print("Test envoyé à", send("Test", "Les notifications de l'app fonctionnent."), "appareil(s)")

lines = [l for l in watch() if hashlib.sha256(l.encode()).hexdigest()[:16] not in sent]
print("Alertes :", len(lines), "- appareils abonnés :", len(subs))
if ready and subs:
    for l in lines[:8]:
        who, _, rest = l.partition(" : "); label = who.split(" ")[0]
        title = ("Trader " + label if label.startswith("#") else label) + (" (sous-compte)" if "sous-compte" in who else "")
        send(title, rest[:1].upper() + rest[1:])
    if len(lines) > 8: send("Traders suivis", "%d autres mouvements. Ouvre l'app pour les voir." % (len(lines) - 8))
sent += [hashlib.sha256(l.encode()).hexdigest()[:16] for l in lines]
json.dump({"subs": subs, "gone": gone[-50:], "sent": sent[-400:]}, open(STATE, "w"))
