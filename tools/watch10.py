import json, subprocess, time, os, sys, datetime
MIN = {"#1": 3000000, "#2": 3000000, "#3": 2000000, "#4": 1000000, "#5": 2000000, "#6": 1000000, "#7": 1000000, "#8": 1000000, "#9": 2000000, "#10": 1000000,
       "#11": 1000000, "#12": 1000000, "#13": 1000000, "#14": 1000000, "#15": 2000000, "#16": 1000000, "#17": 1000000, "#18": 2000000, "#19": 1000000, "#20": 3000000, "#21": 3000000, "#22": 3000000, "#23": 3000000,
       "#24": 1000000, "#25": 1000000, "#26": 1000000, "#27": 1000000, "#28": 1000000, "#29": 1000000, "#30": 1000000, "#31": 1000000, "#32": 1000000, "#33": 1000000}   # alert threshold in USD per trader
STATE = os.path.expanduser("~/hl_watch10_state.json")
ACCOUNTS = [
 ("#1", "0x45d26f28196d226497130c4bac709d808fed4029", []),
 ("#2", "0x8af700ba841f30e0a3fcb0ee4c4a9d223e1efa05", ["0xb5a31a6f48bfd9e12e6176df363e06aa74d45971","0xa2454b4036314e8460bd7bc99cfbcf3285cce654","0x3f97f6a4692c96e213f818268e0f192cee23ce25"]),
 ("#3", "0x5d2f4460ac3514ada79f5d9838916e508ab39bb7", []),
 ("#4", "0x8e096995c3e4a3f0bc5b3ea1cba94de2aa4d70c9", ["0xa095a64f205c8ccb253b398259b98b68f076c5d6"]),
 ("#5", "0x418aa6bf98a2b2bc93779f810330d88cde488888", []),
 ("#6", "0x6859da14835424957a1e6b397d8026b1d9ff7e1e", ["0xfc722d0de76547188bf2b562c2c3f9fd9035f30e"]),
 ("#7", "0x7a6d5fc57f6906f337c48fe2763c3a501304f79c", ["0x3bffac0b209413d1d04f171cde1e7ceabe2f3cbe"]),
 ("#8", "0xbfc79c444c41a74516bf31237ebf586a231480b4", ["0x674de12cb4f38d9a74e87824d675291a3a11131d"]),
 ("#9", "0x015354106478dda69c4aae3c0cf801290b738052", []),
 ("#10","0xbe19541903f64af97bcf8436f4d15bf3a56b8bd1", []),
 ("#11","0x8bae3527e5a33fa0cf184f37bc112d071463ab6d", []),
 ("#12","0xfce053a5e461683454bf37ad66d20344c0e3f4c0", []),
 ("#13","0x5bc43f38c2ddcd85857f218674cd384f172c3b0c", []),
 ("#14","0xaea8e3bd369217cc6e3e6abddf0da318fba8e59b", ["0xdabc59d832f59256d58c343183eb70073712ba65"]),
 ("#15","0x2d99fe0f36c1aebd28a1a2c0e82e8ca13c2ea351", []),
 ("#16","0x888e000c78b8f1aada5b3c99f880794907b76d77", []),
 ("#17","0x2fcb6898d5a0623de19c3691904927685014c4d8", []),
 ("#18","0xf220c9b7b4c0e5e785ebe4b40b17576ce24473e0", []),
 ("#19","0x1e771e1b95c86491299d6e2a5c3b3842d03b552e", []),
 ("#20","0xb632c6580173a16154f17cdafc6eb27e95cf73b7", []),
 ("#21","0xb695651daa495f59dd2725c6fe98322d8b51a92d", []),
 ("#22","0x218a65e21eddeece7a9df38c6bbdd89f692b7da2", []),
 ("#23","0xca4903c207a0df58bf37d4bc8bbc5210726f53c8", ["0x60a3a8e25a6a57aa65f43a0bacc66c7d4b1c24ec"]),
 ("#24","0xaf0fdd39e5d92499b0ed9f68693da99c0ec1e92e", []),
 ("#25","0x3dc908374e11623d8eb9f07dfc7a2e5e803a54b0", []),
 ("#26","0x519c721de735f7c9e6146d167852e60d60496a47", []),
 ("#27","0xba5d9cc840745aeeeeedac5712e32f13ab8ea352", []),
 ("#28","0xd1dd6d99c5fb5d31ff52eacce5046c7158859e85", []),
 ("#29","0x47f5a6397b79deaaca5c456503e7c1a49357b942", []),
 ("#30","0xfb1898bb5955fdd11704e397104c6a0e0725eb17", []),
 ("#31","0xacb66d1996501bcc82a0e7819c9e041599f5efbd", []),
 ("#32","0x757df2c060ec6c7ba898fa6570aa98c1f46294ba", []),
 ("#33","0xa20fb0c9e04063eec5be286e9269028d966646fa", []),
 ("0x15a4","0x15a4f009bb324a3fb9e36137136b201e3fe0dfdb", ["0xf1b1a8c5f8ef0023875891c2f931acc8df28196e","0x380b7a85ca1db98b6b11008db09454987ecd5b84"]),
]
try:   # portefeuilles rattachés automatiquement (tâche « Portefeuilles liés aux traders suivis »)
    _r = subprocess.run(["curl","-sS","-m","30","https://raw.githubusercontent.com/keujaa-png/bybit-spaghetti/main/linked_wallets.json"],capture_output=True,text=True)
    for _l in json.loads(_r.stdout).get("liens", []):
        _a = str(_l.get("adresse","")).lower()
        for _i, (_lab, _m, _s) in enumerate(ACCOUNTS):
            if _lab == _l.get("trader") and len(_a) == 42 and _a.startswith("0x") and _a not in [_m] + [x.lower() for x in _s]: ACCOUNTS[_i] = (_lab, _m, _s + [_a])
except Exception: pass
ALL_MOVES = {"0x15a4"}          # for these traders every move is reported, not only new positions
TRANSFER_MIN = 100000
def post(body):
    for i in range(3):
        r = subprocess.run(["curl","-sS","-m","40","-X","POST","https://api.hyperliquid.xyz/info","-H","Content-Type: application/json","-d",json.dumps(body)],capture_output=True,text=True)
        try: return json.loads(r.stdout)
        except Exception: time.sleep(5*(i+1))
    return None
def hk(ms): return (datetime.datetime.fromtimestamp(ms/1000, datetime.timezone.utc)+datetime.timedelta(hours=8)).strftime("%d/%m %H:%M")
def usd(x): return ("%.1f M$" % (x/1e6)) if abs(x) >= 1e6 else ("%.0f k$" % (x/1e3))
now = int(time.time()*1000)
start = now - 65*60*1000
if len(sys.argv) > 1: start = now - int(float(sys.argv[1])*3600*1000)   # manual window in hours
else:
    try:
        s = json.load(open(STATE))["last_checked_ms"]
        start = max(int(s), now - 24*3600*1000)
    except Exception: pass
events, errors, seen = [], 0, set()
try: POS = dict(json.load(open(STATE)).get("pos") or {}) if len(sys.argv) <= 1 else {}   # état des positions par compte et marché : armée ou non, ajouts de la dernière heure
except Exception: POS = {}
try: SEUILS = json.loads(os.environ.get("SEUILS") or "{}")   # {trader: [seuil en $, valeur du compte]}, fourni par tools/alerts.py ; sinon les seuils fixes MIN
except Exception: SEUILS = {}
EQ = {k: float(v[1]) for k, v in SEUILS.items()}
for label, main, subs in ACCOUNTS:
    MIN_USD = float(SEUILS[label][0]) if label in SEUILS else MIN.get(label, 0)
    if label in ALL_MOVES:
        sa = post({"type":"subAccounts","user":main})
        if isinstance(sa, list):
            for x in sa:
                a2 = x.get("subAccountUser","").lower()
                if a2 and a2 not in [y.lower() for y in subs]:
                    subs = subs + [a2]   # inclus silencieusement dans le contrôle, sans alerte
    for kind, addr in [("principal", main)] + [("sous-compte", s) for s in subs]:
        fills, st = [], start
        while True:
            b = post({"type":"userFillsByTime","user":addr,"startTime":st,"aggregateByTime":True})
            if not isinstance(b, list): errors += 1; break
            fills += b
            if len(b) < 2000: break
            st = max(f["time"] for f in b) + 1
        by = {}
        for f in sorted(fills, key=lambda f: f["time"]):
            c = f["coin"]
            if c.startswith("@") or "/" in c: continue          # spot
            by.setdefault(c, []).append(f)
        who0 = label + " " + main[:6] + "…" + main[-4:] + ("" if kind == "principal" else " (sous-compte " + addr[:6] + "…)")
        if label in ALL_MOVES:
            led = post({"type":"userNonFundingLedgerUpdates","user":addr,"startTime":start})
            for l in (led if isinstance(led, list) else []):
                d = l.get("delta", {}); amt = abs(float(d.get("usdc", d.get("amount", 0)) or 0))
                if d.get("token", "USDC") in ("USDC", None) and amt >= TRANSFER_MIN and (l["time"], amt) not in seen:
                    seen.add((l["time"], amt))
                    events.append((amt, "%s : mouvement de fonds (%s) de %s à %s (heure de HK)." % (who0, d.get("type","?"), usd(amt), hk(l["time"]))))
            for coin, fs in by.items():
                dirs = {}
                for f in fs: dirs.setdefault(f.get("dir","?"), []).append(f)
                dex = coin.split(":")[0] if ":" in coin else ""
                stt = post({"type":"clearinghouseState","user":addr, **({"dex":dex} if dex else {})})
                cur = None
                if isinstance(stt, dict):
                    for p in stt.get("assetPositions", []):
                        if p["position"]["coin"] == coin: cur = p["position"]
                parts = []; tot = 0.0
                for d, g in dirs.items():
                    z = sum(float(f["sz"]) for f in g); n = sum(float(f["sz"])*float(f["px"]) for f in g); tot += n
                    pnl = sum(float(f.get("closedPnl",0)) for f in g)
                    parts.append("%s %s à %.6g $ en moyenne%s" % (d, usd(n), n/z if z else 0, (" (PnL réalisé %s)" % usd(pnl)) if abs(pnl) > 1 else ""))
                line = "%s : %s sur %s, premier ordre à %s (heure de HK)." % (who0, " ; ".join(parts), coin, hk(fs[0]["time"]))
                if cur and abs(float(cur["szi"])) > 0:
                    line += " Position actuelle : %s %s, entrée %s $, levier affiché %sx, liquidation %s." % ("LONG" if float(cur["szi"]) > 0 else "SHORT", usd(float(cur["positionValue"])), cur["entryPx"], cur["leverage"]["value"], (cur.get("liquidationPx") or "n/d"))
                else:
                    line += " Plus de position sur ce marché."
                events.append((tot, line))
            continue
        # Règle d'alerte, la même que dans l'app (app.js, newTrades) : sur un marché,
        #  - « nouveau » : la position atteint le seuil en partant de moins de la moitié du seuil, ou après un retournement ;
        #  - « renfort » : le trader ajoute en moins d'une heure au moins le seuil à une position déjà connue.
        # Une heure de silence par marché après une alerte. L'état de chaque position est gardé d'un passage à l'autre.
        for coin, fs in by.items():
            key = addr + "|" + coin; k = POS.get(key); thr = MIN_USD
            armed = bool(k["a"]) if k else abs(float(fs[0].get("startPosition", 0))) * float(fs[0]["px"]) < thr / 2
            adds = list(k["adds"]) if k else []; mute = k.get("mute", 0) if k else 0; fired = []; p1 = px = 0.0
            for f in fs:
                p0 = float(f.get("startPosition", 0)); sz = float(f["sz"]); px = float(f["px"]); p1 = p0 + (sz if f["side"] == "B" else -sz)
                n0, n1 = abs(p0) * px, abs(p1) * px; flip = p0 * p1 < 0
                if flip or n0 < thr / 2: armed = True
                if flip: adds = []
                adds = [x for x in adds if f["time"] - x[0] <= 3600e3] + [[f["time"], (abs(p1) - (0 if flip else abs(p0))) * px]]
                grown = sum(x[1] for x in adds)
                if armed and n1 >= thr: armed = False; fired.append(("nouveau", f, flip and n0 >= thr / 2, p0, p1, n1, 0)); adds = []; mute = f["time"] + 3600e3
                elif not armed and f["time"] >= mute and grown >= thr: fired.append(("renfort", f, False, p0, p1, n1, grown)); adds = []; mute = f["time"] + 3600e3
            if abs(p1) * px < 1: POS.pop(key, None)   # position refermée : elle repartira de zéro
            else: POS[key] = {"a": int(armed), "adds": [x for x in adds if now - x[0] <= 3600e3], "mute": mute}
            if not fired: continue
            dex = coin.split(":")[0] if ":" in coin else ""
            stt = post({"type":"clearinghouseState","user":addr, **({"dex":dex} if dex else {})})
            cur = None
            if isinstance(stt, dict):
                for p in stt.get("assetPositions", []):
                    if p["position"]["coin"] == coin: cur = p["position"]
            who = label + " " + main[:6] + "…" + main[-4:] + ("" if kind == "principal" else " (sous-compte " + addr[:6] + "…)")
            for what, f, flipped, pos0, pos1, ntl1, grown in fired:
                side = "LONG" if pos1 > 0 else "SHORT"; share = (", soit %d %% de son compte" % round(100 * ntl1 / EQ[label])) if EQ.get(label, 0) > 0 else ""
                if what == "nouveau": line = "%s : nouveau %s %s de %s%s, vers %.6g $ à %s (heure de HK)." % (who, side, coin, usd(ntl1), share, float(f["px"]), hk(f["time"]))
                else: line = "%s : renforce son %s %s de %s en moins d'une heure, position de %s%s, vers %.6g $ à %s (heure de HK)." % (who, side, coin, usd(grown), usd(ntl1), share, float(f["px"]), hk(f["time"]))
                if flipped: line += " Retournement : il était %s juste avant." % ("LONG" if pos0 > 0 else "SHORT")
                if cur and abs(float(cur["szi"])) > 0:
                    cs = "LONG" if float(cur["szi"]) > 0 else "SHORT"
                    line += " Position actuelle : %s %s, entrée %s $, levier affiché %sx, liquidation %s." % (cs, usd(float(cur["positionValue"])), cur["entryPx"], cur["leverage"]["value"], (cur.get("liquidationPx") or "n/d"))
                else:
                    line += " Position déjà refermée depuis."
                events.append((ntl1, line))
if len(sys.argv) <= 1:
    try: json.dump({"last_checked_ms": now, "pos": POS}, open(STATE, "w"))
    except Exception: pass
if errors >= 5 and not events: print("ERREUR_API")
elif not events: print("AUCUN")
else:
    for _, l in sorted(events, reverse=True): print(l)
