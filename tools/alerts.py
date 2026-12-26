#!/usr/bin/env python3
# Envoie les alertes des traders suivis en notifications de l'app (Web Push).
# Les appareils s'inscrivent par une demande (issue) chiffrée ouverte sur le dépôt par son propriétaire : voir read_requests.
# Les règles sont celles des alertes ntfy : tools/watch10.py, repris tel quel (seuils de 1 à 3 M$ selon le trader, tout mouvement de 0x15a4).
import base64, hashlib, json, os, re, subprocess, sys, urllib.request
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
                                 headers={"Accept": "application/vnd.github+json", "Authorization": "Bearer " + TOKEN, "X-GitHub-Api-Version": "2022-11-28"})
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
    if not TOKEN or not OWNER: return new
    try: issues = gh("/issues?state=all&creator=%s&per_page=30" % OWNER)
    except Exception as e:
        print("Demandes d'abonnement illisibles :", type(e).__name__); return new
    for i in reversed(issues):   # de la plus ancienne à la plus récente
        if "pull_request" in i or not i.get("title", "").startswith(TITLE) or i["user"]["login"].lower() != OWNER: continue
        opened = i["state"] == "open"
        if not opened and i.get("state_reason") != "completed": continue
        try: s = unseal(i.get("body"))
        except Exception as e:
            if opened: close(i, False, "Abonnement illisible (%s). Dans l'app : Alertes, « Annuler », puis « Activer les notifications »." % type(e).__name__)
            continue
        known = s["endpoint"] in [x["endpoint"] for x in subs]
        if opened:   # demande à traiter : l'appareil est (ré)enregistré, même s'il avait été écarté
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
    env = {k: v for k, v in os.environ.items() if k not in ("VAPID_PRIVATE_KEY", "GH_TOKEN")}; env["HOME"] = STATE_DIR
    out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "watch10.py")], capture_output=True, text=True, env=env, timeout=480).stdout.strip()
    if out == "ERREUR_API" or not out:   # rien n'est perdu : la prochaine exécution reprendra la même période
        if before is None:
            if os.path.exists(WATCH_STATE): os.remove(WATCH_STATE)
        else: open(WATCH_STATE, "w").write(before)
        print("API Hyperliquid injoignable, nouvel essai à la prochaine exécution."); return []
    return [] if out == "AUCUN" else [l.strip() for l in out.splitlines() if l.strip()]

ready = bool(KEY)
if not ready: print("Clé d'envoi absente : ajoute le secret VAPID_PRIVATE_KEY dans les réglages du dépôt.")
elif public_key(KEY) != CFG["vapid"]: sys.exit("Le secret VAPID_PRIVATE_KEY ne correspond pas à la clé publique de push.json.")
for issue, s in (read_requests() if ready else []):   # la demande n'est fermée comme réussie que si la notification de bienvenue est partie
    ok = send("Notifications activées", "Tu recevras ici les nouveaux trades des traders suivis.", [s]) == 1
    if not ok and s in subs: subs.remove(s)
    print("Demande", issue["number"], ": appareil enregistré, bienvenue envoyée" if ok else ": la notification de bienvenue n'est pas partie, appareil non enregistré")
    close(issue, ok, "Appareil enregistré, notification de bienvenue envoyée." if ok else "La notification de bienvenue n'a pas pu être envoyée à cet appareil : il n'est pas enregistré. Dans l'app : Alertes, « Annuler », puis « Activer les notifications ».")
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
