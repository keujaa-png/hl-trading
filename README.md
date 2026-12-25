# Hyperliquid trading

App web pour iPhone : ton compte Hyperliquid, le passage d'ordres, et le suivi des traders (positions, nouveaux trades de 1 M$ et plus, copie d'une position).

## Mise en ligne (GitHub Pages)

1. Crée un dépôt public sur GitHub, par exemple `hl-trading`.
2. Dépose à la racine les fichiers de ce dossier : `index.html`, `app.js`, `hl.js`, `secp256k1.js`, `sha3.js`, `icon.png`, `manifest.webmanifest`.
3. Dans Settings > Pages, choisis « Deploy from a branch », branche `main`, dossier `/ (root)`.
4. L'app est à l'adresse `https://<ton-compte>.github.io/hl-trading/`.

## Installation sur iPhone

Ouvre l'adresse dans Safari, touche Partager, puis « Sur l'écran d'accueil ».

## Réglage

- Compte : colle l'adresse publique de ton compte Hyperliquid.
- Ordres : crée une clé sur app.hyperliquid.xyz/API et colle sa clé privée dans l'onglet Compte. Elle peut passer des ordres, pas retirer des fonds. Elle reste dans le stockage de l'app sur le téléphone et n'est envoyée qu'à Hyperliquid, sous forme de signature.
- Ne colle jamais la clé de ton wallet principal.
- Le réglage « Testnet » permet d'essayer avec de l'argent fictif.

## Notifications

Dans l'onglet Trades, « Activer les notifications » abonne l'appareil (sur iPhone, l'app doit être installée sur l'écran d'accueil). La tâche GitHub Actions « Alertes traders » tourne toutes les 5 minutes environ, applique les règles de `tools/watch10.py` (les mêmes que pour ntfy) et envoie les notifications avec la clé du secret `VAPID_PRIVATE_KEY`. La clé publique et le nom de la boîte des abonnements sont dans `push.json`.

## Fichiers

- `app.js` : écrans et logique. La liste des traders suivis est en haut du fichier.
- `hl.js` : signature et envoi des ordres. Signatures vérifiées identiques au SDK Python officiel.
- `secp256k1.js` : noble-secp256k1 2.3.0 (copie exacte de github.com/paulmillr/noble-secp256k1, fichier index.js).
- `sha3.js` : js-sha3 0.9.3 (copie exacte de github.com/emn178/js-sha3, fichier src/sha3.js).

Les deux bibliothèques sont incluses dans le dépôt pour ne dépendre d'aucun serveur tiers.

La page n'autorise de connexions que vers api.hyperliquid.xyz, api.hyperliquid-testnet.xyz, raw.githubusercontent.com et ntfy.sh (dépôt de l'abonnement aux notifications).
