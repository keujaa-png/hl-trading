#!/usr/bin/env python3
# Calcule le win rate des traders suivis à partir de leurs exécutions publiques sur Hyperliquid et le publie dans une demande (issue)
# du dépôt, que l'app lit. Lancé une fois par jour par la tâche GitHub « Statistiques traders ».
#
# Une sortie = une suite d'exécutions qui réduisent une position sur un marché, jusqu'au prochain renfort ou au retour à zéro.
# Elle est gagnante si le PnL réalisé, frais déduits, est positif. Les sorties de moins de 10 k$ sont ignorées.
# Hyperliquid ne donne que les 10 000 dernières exécutions d'un compte : pour les comptes très actifs, l'historique est donc court.
# Il publie aussi la valeur du compte de chaque trader (« eq »), relue plusieurs fois par jour : le seuil d'alerte en dépend.
import ast, json, os, re, sys, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = json.load(open(os.path.join(ROOT, "push.json")))
REPO = os.environ.get("GITHUB_REPOSITORY") or CFG["repo"]
TOKEN = os.environ.get("GH_TOKEN", "")
LINKS = "https://raw.githubusercontent.com/keujaa-png/bybit-spaghetti/main/linked_wallets.json"
TITLE = "Statistiques des traders"
MIN_USD, PER, CAP, BUDGET = 1e4, 2000, 10000, 800   # BUDGET : points d'API par minute (limite Hyperliquid : 1200)
used = []

def hl(body, w):
    while True:
        now = time.time(); used[:] = [u for u in used if now - u[0] < 60]
        if sum(u[1] for u in used) + w <= BUDGET: break
        time.sleep(1)
    for k in range(6):
        try:
            req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r: d = json.load(r)
            used.append((time.time(), w)); return d
        except urllib.error.HTTPError as e:
            if e.code == 429: used.append((time.time(), 200)); time.sleep(8 * (k + 1))
            elif e.code >= 500: time.sleep(3)
            else: raise
        except (OSError, ValueError): time.sleep(3)
    raise RuntimeError("Hyperliquid ne répond pas")

def fills(addr):   # toutes les exécutions disponibles, de la plus ancienne à la plus récente
    out, seen, start = [], set(), 0
    while True:
        d = hl({"type": "userFillsByTime", "user": addr, "startTime": start, "aggregateByTime": True}, 20 + PER // 20)
        new = [f for f in d if f["tid"] not in seen]; seen.update(f["tid"] for f in new); out += new
        if len(d) < PER or not new: return out
        start = max(f["time"] for f in d)

def is_perp(c): return not c.startswith("@") and "/" not in c

def exits(fl):
    out, cur = [], {}
    def end(c):
        k = cur.pop(c, None)
        if k: out.append(k)
    for f in sorted((f for f in fl if is_perp(f["coin"])), key=lambda f: (f["time"], f["tid"])):
        c, sz, px, before = f["coin"], float(f["sz"]), float(f["px"]), float(f["startPosition"])
        sg = sz if f["side"] == "B" else -sz; after = before + sg; eps = 1e-9 * max(1.0, abs(before), sz)
        if abs(before) > eps and before * sg < 0:   # réduit ou retourne la position
            k = cur.setdefault(c, {"t0": f["time"], "pnl": 0.0, "ntl": 0.0, "dir": 1 if before > 0 else -1})
            k["pnl"] += float(f["closedPnl"]) - float(f.get("fee") or 0); k["ntl"] += min(sz, abs(before)) * px
            if abs(after) < eps or before * after < 0: end(c)
        else: end(c)   # un renfort ferme la sortie en cours
    return out + list(cur.values())

def summary(ex, capped):
    ex = [x for x in ex if x["ntl"] >= MIN_USD]
    if not ex: return None
    win = [x for x in ex if x["pnl"] > 0]; part = lambda d: [sum(x["pnl"] > 0 for x in ex if x["dir"] == d), sum(x["dir"] == d for x in ex)]
    return {"n": len(ex), "w": len(win), "gw": round(sum(x["pnl"] for x in win)), "gl": round(-sum(x["pnl"] for x in ex if x["pnl"] <= 0)),
            "l": part(1), "s": part(-1), "since": min(x["t0"] for x in ex), "cap": capped}

def traders():   # mêmes comptes que les alertes : la liste de tools/watch10.py et les portefeuilles rattachés
    tree = ast.parse(open(os.path.join(ROOT, "tools", "watch10.py"), encoding="utf-8").read())
    out = {lab: [m.lower()] + [s.lower() for s in subs] for lab, m, subs in next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "ACCOUNTS")}
    with urllib.request.urlopen(LINKS, timeout=20) as r: links = json.load(r).get("liens", [])
    for l in links:
        a = str(l.get("adresse", "")).lower()
        if l.get("trader") in out and re.fullmatch("0x[0-9a-f]{40}", a) and a not in out[l["trader"]]: out[l["trader"]].append(a)
    return out

def equity(tr):   # valeur du compte de chaque trader sur Hyperliquid, tous ses comptes réunis : sert au seuil d'alerte (un pourcentage du compte)
    out = {}
    for lab, accts in tr.items():
        v = 0.0
        for a in accts:
            h = dict(hl({"type": "portfolio", "user": a}, 20)).get("day", {}).get("accountValueHistory") or []
            if h: v += float(h[-1][1])
        out[lab] = round(v)
    return out

def current():   # ce qui est déjà publié, pour ne remplacer que l'equity
    n = CFG.get("stats")
    if not n: return None
    i = gh("/issues/%d" % n); m = re.search(r"```json\n(.*?)\n```", i.get("body") or "", re.S)
    return json.loads(m.group(1)) if m and i["user"]["login"] == "github-actions[bot]" else None

def gh(path, data=None, method=None):
    req = urllib.request.Request("https://api.github.com/repos/" + REPO + path, data=None if data is None else json.dumps(data).encode(), method=method,
                                 headers={"Accept": "application/vnd.github+json", "Authorization": "Bearer " + TOKEN, "X-GitHub-Api-Version": "2022-11-28"})
    with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)

def publish(doc):
    body = "Win rate des traders suivis, recalculé chaque jour par la tâche « Statistiques traders » et lu par l'app. Ne pas modifier ni fermer.\n\n```json\n" + json.dumps(doc, separators=(",", ":")) + "\n```\n"
    n = CFG.get("stats")
    if not n:   # première fois : on reprend la demande si elle existe déjà, sinon on la crée ; son numéro va ensuite dans push.json
        n = next((i["number"] for i in gh("/issues?state=open&per_page=100") if i.get("title") == TITLE and i["user"]["login"] == "github-actions[bot]" and "pull_request" not in i), None)
    if n: gh("/issues/%d" % n, {"body": body, "state": "open"}, "PATCH")
    else: n = gh("/issues", {"title": TITLE, "body": body}, "POST")["number"]
    print("Publié dans la demande n°", n)

def main():
    only = [x for x in os.environ.get("ONLY", "").split(",") if x]; out = {}; tr = traders()
    if os.environ.get("EQ_ONLY") == "true":   # passage court, plusieurs fois par jour : seule l'equity est relue
        doc = current()
        if doc:
            doc["eq"] = equity(tr); doc["eq_t"] = int(time.time() * 1000)
            print("Equity relue pour", len(doc["eq"]), "traders"); print(json.dumps(doc["eq"])) if os.environ.get("DRY") else publish(doc); return
        print("Rien de publié pour l'instant : calcul complet.")
    for lab, accts in tr.items():
        if only and lab not in only: continue
        ex, capped, nf = [], False, 0
        for a in accts:
            f = fills(a); nf += len(f); capped |= len(f) >= CAP; ex += exits(f)
        s = summary(ex, capped)
        if s: out[lab] = s
        print("%-7s %6d exécutions, %s" % (lab, nf, "%d sorties, %d %% gagnantes" % (s["n"], round(100 * s["w"] / s["n"])) if s else "aucune sortie"), flush=True)
    doc = {"v": 1, "t": int(time.time() * 1000), "min": MIN_USD, "traders": out, "eq": equity(tr) if not only else {}, "eq_t": int(time.time() * 1000)}
    if os.environ.get("DRY"): print(json.dumps(doc))
    else: publish(doc)

if __name__ == "__main__": main()
