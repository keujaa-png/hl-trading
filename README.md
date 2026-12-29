# Hyperliquid trading

App web personnelle pour iPhone, non officielle et sans lien avec Hyperliquid : marchés, graphique, carnet et trades en direct, passage d'ordres, compte, et suivi des traders (positions, nouveaux trades de 1 M$ et plus, copie d'une position).

## Écrans

- Marchés : perps, actions, indices, matières et spot, avec recherche, tri et favoris.
- Trade : graphique, carnet, derniers trades, ticket d'ordre, puis positions, ordres, soldes, TWAP, exécutions, funding et historique.
- Traders et Alertes : suivi des traders et notifications.
- Compte : valeur, PnL, marge, frais. Les réglages (adresse, clé API, glissement, réseau) sont derrière l'icône en haut à droite.

Ordres : marché, limite (GTC, IOC, post only), stop et take (marché ou limite), stop suiveur, échelonné, TWAP, TP/SL, réduction seule, levier, marge croisée ou isolée, clôture partielle ou totale, inversion, modification et annulation. Chaque envoi passe par un écran de confirmation et expire au bout de 30 secondes.

Ordres en un geste (désactivé par défaut, à activer dans les Réglages avec un à trois montants) : sur l'écran Trade, maintenir Long ou Short une demi-seconde envoie un ordre au marché du montant choisi, sans écran de confirmation, avec le levier déjà réglé sur le marché. Relâcher ou glisser hors du bouton avant la fin n'envoie rien. C'est le seul envoi sans confirmation.

Pas dans l'app : dépôts et retraits (la clé API ne le permet pas), ordres « chase », TWAP avec prix de déclenchement ou prix limite (absents de l'API documentée).

## Mise en ligne (GitHub Pages)

1. Crée un dépôt public sur GitHub, par exemple `hl-trading`.
2. Dépose à la racine les fichiers de ce dossier.
3. Dans Settings > Pages, choisis « Deploy from a branch », branche `main`, dossier `/ (root)`.
4. L'app est à l'adresse `https://<ton-compte>.github.io/hl-trading/`.

## Installation sur iPhone

Ouvre l'adresse dans Safari, touche Partager, puis « Sur l'écran d'accueil ».

## Réglage

Dans Compte, icône des réglages :

- Connexion rapide : « Scanner le QR code » lit le QR affiché par app.hyperliquid.xyz sur ordinateur (icône ordinateur et téléphone). Il contient l'adresse du compte et une clé API nommée « Mobile QR ». La clé n'est enregistrée que si Hyperliquid confirme qu'elle est active sur ce compte.
- Verrou Face ID : une passkey de l'iPhone garde l'app à chaque ouverture et après 2 minutes en arrière-plan. Sur iOS 18 et suivants, la passkey fournit un secret (extension PRF de WebAuthn) qui chiffre la clé API en AES-GCM : la clé enregistrée est illisible sans Face ID. « Face ID ne marche plus ? » retire le verrou et efface la clé.
- Compte : colle l'adresse publique de ton compte Hyperliquid.
- Ordres : crée une clé sur app.hyperliquid.xyz/API et colle sa clé privée dans les réglages. Elle peut passer des ordres, pas retirer des fonds ; volée, elle permet quand même de faire perdre de l'argent au compte par des ordres. Elle reste dans le stockage de l'app sur le téléphone et n'est envoyée qu'à Hyperliquid, sous forme de signature.
- Ne colle jamais la clé de ton wallet principal.
- Le réglage « Testnet » permet d'essayer avec de l'argent fictif.

## Notifications

Dans l'onglet Alertes, « Activer les notifications » abonne l'appareil (sur iPhone, l'app doit être installée sur l'écran d'accueil). L'app chiffre alors l'abonnement pour la clé d'envoi et ouvre une demande (issue) déjà remplie sur ce dépôt : il reste à toucher « Create ». La tâche n'accepte que les demandes du propriétaire du dépôt, envoie la notification de bienvenue, puis ferme la demande. La tâche GitHub Actions « Alertes traders » tourne en continu (une vérification par minute, par exécutions de 55 minutes qui s'enchaînent), applique les règles de `tools/watch10.py` (les mêmes que pour ntfy) et envoie les notifications avec la clé du secret `VAPID_PRIVATE_KEY`. La clé publique et le nom du dépôt sont dans `push.json`.

Win rate : la tâche « Statistiques traders » (`tools/stats.py`, une fois par jour) relit les exécutions publiques des traders, calcule la part de leurs sorties gagnantes et la publie dans une demande (issue) du dépôt, dont le numéro est dans `push.json` (`stats`). L'app la lit au plus toutes les 6 heures et n'accepte que le texte écrit par la tâche. Une sortie est une réduction ou une clôture de position d'au moins 10 k$, frais déduits ; Hyperliquid ne donne que les 10 000 dernières exécutions d'un compte.

Gros mouvement du BTC : pendant chaque exécution de la tâche, `tools/price.py` suit le prix du BTC sur le flux en direct d'Hyperliquid et envoie une notification dès 1,5 % en une minute ou 2,5 % en cinq minutes (6 à 7 fois par mois sur les six derniers mois). Un quart d'heure de silence par sens ensuite, avec une seule relance si le mouvement atteint 3 %. La notification expire au bout de deux minutes et ouvre le ticket BTC. Limites : environ une minute sans surveillance à chaque relais entre deux exécutions (les prix des cinq dernières minutes sont gardés, un mouvement survenu pendant le relais est vu à la reprise), et le délai de livraison dépend d'Apple.

Titres de news : `tools/price.py` lit aussi la page d'aperçu publique du canal Telegram Tree News (`t.me/s/TreeNewsFeed`, sans compte ni clé), toutes les 20 secondes, et toutes les 3 secondes quand le prix s'agite ou dans les 3 minutes qui suivent une alerte. Un titre de moins de 10 minutes est joint à l'alerte de prix ; un titre publié dans les 3 minutes après une alerte part dans une seconde notification (une seule par alerte). Le canal ne publie que les grosses news, environ 7 par mois. Pour ajouter un canal public, compléter la liste `NEWS` en tête du fichier.

Ordres en attente : la fiche d'un trader liste ses ordres en attente de 1 M$ et plus (limites, stops, take profit), regroupés par marché et par sens, avec leur distance au prix. Ils sont publics sur Hyperliquid.

Seuil d'alerte : 50 % de la valeur du compte du trader sur Hyperliquid, tous ses comptes réunis, avec un minimum de 1 M$ (`A_PCT` et `A_MIN` dans `app.js`, `PCT` et `FLOOR` dans `tools/alerts.py`, à garder identiques). La valeur des comptes est relue quatre fois par jour par la tâche « Statistiques traders » et publiée avec les win rates. Deux cas déclenchent une alerte sur un marché : une position qui atteint le seuil en partant de moins de la moitié du seuil ou après un retournement, et un renfort d'au moins le seuil en moins d'une heure sur une position déjà là. Une heure de silence par marché après une alerte. 0x15a4 garde en plus une notification à chaque mouvement.

Vue d'ensemble : l'écran Traders compte les traders long, short et neutres (long ou short quand l'écart entre les longs et les shorts d'un trader dépasse 5 % de leur total et 10 k$). La tâche fait le même compte toutes les 4 minutes environ, sur les traders de `tools/watch10.py`, et envoie « Bascule : majorité long » ou « short » quand la majorité change de camp, avec au moins deux traders d'avance.

## Fichiers

- `app.js` : écrans et logique. La liste des traders suivis est en haut du fichier.
- `hl.js` : signature et envoi des ordres. Signatures vérifiées identiques au SDK Python officiel, pour chaque type d'action.
- `live.js` : flux en direct (WebSocket public de Hyperliquid).
- `lightweight-charts.js` : TradingView Lightweight Charts 5.4.0 (copie exacte du paquet npm `lightweight-charts`, fichier dist/lightweight-charts.standalone.production.mjs, licence Apache 2.0).
- `jsqr.js` : jsQR 1.4.0 (copie exacte du paquet npm `jsqr`, fichier dist/jsQR.js, licence Apache 2.0), chargé seulement au moment du scan.
- `secp256k1.js` : noble-secp256k1 2.3.0 (copie exacte de github.com/paulmillr/noble-secp256k1, fichier index.js).
- `sha3.js` : js-sha3 0.9.3 (copie exacte de github.com/emn178/js-sha3, fichier src/sha3.js).

Les bibliothèques sont incluses dans le dépôt pour ne dépendre d'aucun serveur tiers.

La page n'autorise de connexions que vers api.hyperliquid.xyz et api.hyperliquid-testnet.xyz (HTTPS et WebSocket), raw.githubusercontent.com et api.github.com (pour savoir si la demande d'abonnement aux notifications a été traitée).

Après une modification de `app.js`, `hl.js` ou `live.js`, augmente le numéro `?v=` dans `index.html` et en haut de `app.js` : sinon le téléphone peut garder l'ancienne version quelques minutes.
