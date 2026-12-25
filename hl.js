// Signature et envoi des ordres Hyperliquid. La clé API n'est envoyée nulle part : seule la signature part vers Hyperliquid.
// secp256k1.js : noble-secp256k1 2.3.0. sha3.js : js-sha3 0.9.3, chargé avant ce module (fournit keccak256).
import { getPublicKey, signAsync } from "./secp256k1.js";
const k = b => new Uint8Array(globalThis.keccak256.arrayBuffer(b));

const te = new TextEncoder();
const hex = b => Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
const unhex = s => { s = s.replace(/^0x/, ""); const o = new Uint8Array(s.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16); return o };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length } return o };
const be = (n, bytes) => { const o = new Uint8Array(bytes); let v = BigInt(n); for (let i = bytes - 1; i >= 0; i--) { o[i] = Number(v & 255n); v >>= 8n } return o };

// msgpack, limité à ce que contiennent les actions : objets, listes, textes, entiers, booléens, null
export function pack(v) {
  const out = [];
  const enc = v => {
    if (v === null) out.push(0xc0);
    else if (v === true) out.push(0xc3);
    else if (v === false) out.push(0xc2);
    else if (typeof v === "number") {
      if (!Number.isSafeInteger(v)) throw new Error("Nombre non pris en charge : " + v);
      if (v < 0) {   // retrait de marge isolée
        if (v >= -32) out.push(256 + v); else if (v >= -128) out.push(0xd0, 256 + v); else if (v >= -32768) out.push(0xd1, ...be(65536 + v, 2)); else if (v >= -(2 ** 31)) out.push(0xd2, ...be(2 ** 32 + v, 4)); else out.push(0xd3, ...be(2n ** 64n + BigInt(v), 8));
      } else if (v < 128) out.push(v); else if (v < 256) out.push(0xcc, v); else if (v < 65536) out.push(0xcd, ...be(v, 2)); else if (v < 2 ** 32) out.push(0xce, ...be(v, 4)); else out.push(0xcf, ...be(v, 8));
    } else if (typeof v === "string") {
      const b = te.encode(v);
      if (b.length < 32) out.push(0xa0 | b.length); else if (b.length < 256) out.push(0xd9, b.length); else out.push(0xda, ...be(b.length, 2));
      out.push(...b);
    } else if (Array.isArray(v)) {
      if (v.length < 16) out.push(0x90 | v.length); else out.push(0xdc, ...be(v.length, 2));
      v.forEach(enc);
    } else if (typeof v === "object") {
      const ks = Object.keys(v);
      if (ks.length < 16) out.push(0x80 | ks.length); else out.push(0xde, ...be(ks.length, 2));
      for (const x of ks) { enc(x); enc(v[x]) }
    } else throw new Error("Valeur non prise en charge");
  };
  enc(v); return new Uint8Array(out);
}

const DOMAIN = k(cat(k(te.encode("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)")), k(te.encode("Exchange")), k(te.encode("1")), be(1337, 32), new Uint8Array(32)));
const AGENT = k(te.encode("Agent(string source,bytes32 connectionId)"));

export const validKey = s => /^(0x)?[0-9a-fA-F]{64}$/.test(String(s).trim());
export const addressOf = key => "0x" + hex(k(getPublicKey(unhex(key.trim()), false).slice(1)).slice(12));

export async function signAction(key, action, nonce, testnet, expires) {
  const h = k(cat(pack(action), be(nonce, 8), Uint8Array.of(0), ...(expires ? [Uint8Array.of(0), be(expires, 8)] : [])));
  const digest = k(cat(Uint8Array.of(0x19, 1), DOMAIN, k(cat(AGENT, k(te.encode(testnet ? "b" : "a")), h))));
  const s = await signAsync(digest, unhex(key.trim()));
  return { r: "0x" + s.r.toString(16), s: "0x" + s.s.toString(16), v: 27 + s.recovery };
}

// formats attendus par Hyperliquid
export function wire(x) {
  const s = (+x).toFixed(8);
  if (!isFinite(+x) || Math.abs(+s - x) >= 1e-12) throw new Error("Nombre trop précis : " + x);
  const r = s.replace(/0+$/, "").replace(/\.$/, "");
  return r === "-0" ? "0" : r;
}
export const pxDec = (szDecimals, spot) => Math.max(0, (spot ? 8 : 6) - szDecimals);
export const roundPx = (px, szDecimals, spot) => px >= 1e5 ? Math.round(px) : +(+(+px).toPrecision(5)).toFixed(pxDec(szDecimals, spot));   // 5 chiffres significatifs, 6 - szDecimals décimales (8 au comptant) ; un prix entier est toujours accepté
export const roundSz = (sz, szDecimals) => { const f = 10 ** szDecimals; return Math.floor(+(sz * f).toPrecision(13)) / f };

// Envoi d'une action signée. Jamais de nouvel essai automatique : un ordre ne doit pas partir deux fois.
// expiresAfter : passé 30 secondes, Hyperliquid refuse l'action. Un ordre resté bloqué par le réseau ne part donc pas plus tard à un autre prix.
export async function exchange(base, key, action, testnet) {
  const nonce = Date.now(), expiresAfter = nonce + 3e4, signature = await signAction(key, action, nonce, testnet, expiresAfter);
  const c = new AbortController(), t = setTimeout(() => c.abort(), 2e4);
  try {
    const r = await fetch(base + "/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, nonce, signature, vaultAddress: null, expiresAfter }), signal: c.signal });
    const txt = await r.text();
    try { return JSON.parse(txt) } catch { return { status: "err", response: txt.slice(0, 300) || "Réponse " + r.status } }
  } finally { clearTimeout(t) }
}
