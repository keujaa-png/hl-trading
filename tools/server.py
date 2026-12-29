#!/usr/bin/env python3
# Serveur permanent des alertes (Railway ou autre hébergeur, lancé par le Dockerfile) : fait tourner sans interruption ce que la tâche GitHub
# « Alertes traders » fait par tranches de 55 minutes. Trois choses en parallèle :
#   - tools/price.py : prix et news en direct, alertes « gros mouvement + news » ;
#   - tools/alerts.py : un passage par minute sur les traders suivis (nouveaux trades, bascule de la majorité) ;
#   - une page /health, que la tâche GitHub consulte : tant qu'elle répond que tout tourne, GitHub n'envoie rien et reste en secours.
# Seule la variable VAPID_PRIVATE_KEY est nécessaire. Aucun jeton GitHub : les appareils abonnés sont relus dans les demandes du dépôt, en lecture seule.
import asyncio, json, os, sys, time
os.environ["SERVER"] = "1"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, "tools"))
import price
from aiohttp import web

STATE_DIR = os.path.join(ROOT, "state"); WATCH = os.path.join(STATE_DIR, "hl_watch10_state.json"); SUBS = os.path.join(STATE_DIR, "push_state.json")
PERIOD = float(os.environ.get("PERIODE") or 60)   # secondes entre deux passages sur les traders
T = {"start": time.time(), "traders": 0.0, "cle": "?", "passages": 0}

async def traders():
    if not os.path.exists(WATCH):   # démarrage à froid : on part de maintenant (moins 90 secondes), pour ne pas renvoyer les alertes de la dernière heure à chaque redémarrage
        json.dump({"last_checked_ms": int((time.time() - 90) * 1000), "pos": {}}, open(WATCH, "w"))
    while True:
        t = time.time()
        try:
            p = await asyncio.create_subprocess_exec(sys.executable, os.path.join(ROOT, "tools", "alerts.py"), stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, cwd=ROOT)
            out = (await asyncio.wait_for(p.communicate(), 600))[0].decode("utf-8", "replace").strip()
            if out: print(out, flush=True)
            T["cle"] = "absente" if "Clé d'envoi absente" in out else "fausse" if "ne correspond pas" in out else "ok"
            if p.returncode == 0 and T["cle"] == "ok" and "injoignable" not in out: T["traders"] = time.time(); T["passages"] += 1
        except Exception as e: print("Traders : passage en erreur (%s)" % type(e).__name__, flush=True)
        await asyncio.sleep(max(5, PERIOD - (time.time() - t)))

async def prices():
    while True:   # par tranches de 12 heures : la liste des marchés suivis et leurs seuils sont relus à chaque tranche
        try: await price.watch(time.time() + 12 * 3600)
        except Exception as e: print("Prix : arrêt inattendu (%s), relance dans 5 s" % type(e).__name__, flush=True); await asyncio.sleep(5)

async def health(request):
    now = time.time()
    try: n = len(json.load(open(SUBS)).get("subs") or [])
    except Exception: n = 0
    d = {"t": round(now), "depuis": round(now - T["start"]), "prix": round(now - price.LAST["px"], 1) if price.LAST["px"] else 9999, "news": bool(price.LAST["news"]),
         "traders": round(now - T["traders"]) if T["traders"] else 9999, "passages": T["passages"], "subs": n, "cle": T["cle"]}
    d["ok"] = d["cle"] == "ok" and d["prix"] < 60 and d["traders"] < 200
    return web.json_response(d, headers={"Cache-Control": "no-store"})

async def main():
    os.makedirs(STATE_DIR, exist_ok=True)
    app = web.Application(); app.router.add_get("/health", health); app.router.add_get("/", health)
    run = web.AppRunner(app, access_log=None); await run.setup(); await web.TCPSite(run, "0.0.0.0", int(os.environ.get("PORT") or 8080)).start()
    print("Serveur d'alertes démarré", flush=True)
    await asyncio.gather(traders(), prices())

if __name__ == "__main__": asyncio.run(main())
