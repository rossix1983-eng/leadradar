# Scan réel & Intégrations gérées depuis les Paramètres — Design

**Date** : 2026-06-24
**Statut** : approuvé (brainstorming)
**Module** : Buyer Discovery Engine + Paramètres

## Contexte

Le Buyer Discovery Engine possède déjà des connecteurs réels (Hacker News,
Reddit, StackExchange, YouTube) dans `server/src/discovery/`, mais :

- ils ne s'activent que via la variable d'environnement `DISCOVERY_LIVE` ;
- en cas d'échec ou de résultat vide, le service **retombe silencieusement** sur
  le jeu de données seedé (perçu comme une « version démo ») ;
- les clés API se configurent dans des fichiers `.env`, pas dans l'application ;
- `ANTHROPIC_API_KEY` et `YOUTUBE_API_KEY` ne sont pas configurées ;
- il manque les connecteurs X / Twitter et Quora / forums / blogs exigés par le
  cahier des charges.

L'utilisateur dispose des clés (Anthropic, YouTube, Reddit OAuth, X) et veut les
saisir depuis l'écran **Paramètres**, avec un scan 100 % réel et **aucun repli
sur la démo** côté utilisateur.

## Objectif

1. Gérer les identifiants de connecteurs depuis un nouvel onglet
   **Paramètres → Intégrations** (secrets chiffrés au repos).
2. Activer le scan réel automatiquement dès qu'une source est configurée.
3. Supprimer tout repli silencieux sur les données seedées côté utilisateur :
   états vides réels à la place.
4. Ajouter les connecteurs X / Twitter et Recherche web (Quora / forums / blogs).

## Décisions validées

- **Fallback démo** : supprimé côté utilisateur. États vides réels.
- **Plateformes de cette itération** : Reddit + YouTube, Hacker News +
  StackExchange, X / Twitter, **et** Quora / forums / blogs (via un connecteur
  unique « recherche web » avec filtres `site:`).
- **Configuration** : dans l'app (onglet Intégrations), pas dans `.env`. Seule
  `SECRETS_KEY` (clé maître de chiffrement) reste en variable d'environnement.

## Connecteurs

| Connecteur | Identifiants requis | Statut |
|---|---|---|
| Hacker News | aucun | déjà codé, gratuit, toujours actif |
| StackExchange | aucun (clé optionnelle pour quota) | déjà codé, toujours actif |
| Reddit | client_id + client_secret (OAuth app) | à fiabiliser via OAuth |
| YouTube | API key (Data API v3) | à brancher sur la DB |
| X / Twitter | Bearer token | **nouveau connecteur** |
| Quora / forums / blogs | clé d'API de recherche web (Brave / Bing / SerpAPI) | **nouveau connecteur web-search** unique |
| Anthropic (analyse + scoring) | API key | branché sur la DB |

> Note : Quora, forums et blogs n'ont pas d'API officielle. Ils passent par un
> connecteur unique « recherche web » qui interroge un provider configurable
> (Brave / Bing / SerpAPI) avec des filtres `site:quora.com`, `site:*` forums,
> etc. C'est le connecteur le plus fragile ; il est isolé pour cette raison.

## Modèle de données

Nouvelle table Prisma `Integration` (une ligne par connecteur) :

```prisma
model Integration {
  id         String   @id           // "reddit" | "youtube" | "x" | "anthropic" | "websearch" | ...
  provider   String                 // valeur lisible, = id
  enabled    Boolean  @default(false)
  secretEnc  String   @default("")  // JSON des secrets, chiffré AES-256-GCM
  meta       String   @default("{}")// métadonnées non sensibles (provider de recherche choisi…)
  lastTestAt DateTime?
  lastTestOk Boolean?
  updatedAt  DateTime @updatedAt
}
```

### Chiffrement

Nouvel utilitaire `server/src/common/secret-crypto.ts` :

- `encryptSecret(plain: string): string` → `iv:authTag:ciphertext` en base64url,
  AES-256-GCM ;
- `decryptSecret(enc: string): string` ;
- clé dérivée de `process.env.SECRETS_KEY` via `scrypt` ; fallback dérivé de
  `JWT_SECRET` en dev avec un warning au démarrage.

### Exposition API (jamais de secret en clair)

Le serializer renvoie uniquement : `id`, `enabled`, `configured` (booléen, secret
non vide), un **aperçu masqué** (`••••••1a2b`), `lastTestAt`, `lastTestOk`,
`meta`. Les secrets ne quittent jamais le serveur après écriture.

### Audit

Chaque création / modification / suppression / test écrit dans `AuditLog`
(`integration.update`, `integration.delete`, `integration.test`), comme les clés
API existantes.

## Backend

Nouveau module `server/src/integrations/` :

- **`integrations.controller.ts`** (routes protégées, rôle admin) :
  - `GET /integrations` → liste masquée de tous les connecteurs ;
  - `PUT /integrations/:id` → upsert `{ enabled, secrets:{...}, meta:{...} }`
    (chiffre, persiste, audit) ;
  - `DELETE /integrations/:id` → efface les secrets, désactive ;
  - `POST /integrations/:id/test` → ping réel léger (Reddit token, YouTube 1
    résultat, X recent search 1 page, web-search 1 requête) → met à jour
    `lastTestAt/lastTestOk`, renvoie `{ ok, message }`.
- **`integrations.service.ts`** : CRUD + `getCredentials(id)` (déchiffré, **usage
  interne serveur uniquement**) + cache mémoire court (TTL ~30 s) pour éviter de
  déchiffrer à chaque scan.

### Refonte du DiscoveryService et des connecteurs

- Les connecteurs reçoivent leurs identifiants **en paramètre** au lieu de lire
  `process.env`. Ex. `searchYouTube(query, limit, { apiKey })`,
  `searchReddit(query, limit, { token })`.
- Nouveaux fichiers :
  - `reddit-oauth.ts` — obtient un bearer via `client_credentials`, le met en
    cache jusqu'à expiration ;
  - `x.ts` — X recent search (`/2/tweets/search/recent`) → OpportunityDto ;
  - `websearch.ts` — Quora / forums / blogs via provider configurable + `site:`.
- Le registre `sources` est **construit dynamiquement** : un connecteur n'est
  inclus que si son intégration est `enabled` ET `configured`. Hacker News et
  StackExchange restent toujours présents (sans clé).
- `scanLive` devient le **chemin par défaut** dès qu'au moins une source est
  active.
- **Plus de fallback démo** :
  - 0 source configurée → `{ opportunities: [], reason: "no_integration" }` ;
  - sources configurées mais 0 résultat → `[]` (état vide « aucune opportunité ») ;
  - le seed n'est **jamais** renvoyé à l'utilisateur.
- L'analyse d'offre et le re-scoring lisent la clé Anthropic depuis l'intégration
  `anthropic` (fallback `process.env.ANTHROPIC_API_KEY` conservé pour le dev).

### Tests

- Chaque nouveau connecteur (`x.spec.ts`, `websearch.spec.ts`,
  `reddit-oauth.spec.ts`) : parsing + mapping → OpportunityDto avec `fetch` mocké.
- `secret-crypto.spec.ts` : round-trip encrypt/decrypt, rejet d'un payload
  altéré (authTag).
- `integrations.service.spec.ts` : masquage des secrets, audit, cache.
- `discovery.service.spec.ts` : construction dynamique du registre, **absence de
  fallback seed** quand le live est actif.

## Frontend

### Onglet « Intégrations » (`settings-tabs.tsx`)

Inséré entre « API & Webhooks » et « Journal d'audit ».

- Une **carte par connecteur** (Reddit, YouTube, X, Recherche web, Anthropic, +
  Hacker News / StackExchange affichés « actifs, sans clé requise »).
- Chaque carte : badge d'état (`Configuré` / `Non configuré` / `Désactivé`),
  toggle activer/désactiver, champs secret (`type=password`, jamais pré-remplis
  avec la vraie valeur — affichage masqué `••••1a2b`), bouton **« Tester la
  connexion »** (retour vert succès / rouge erreur + message), boutons
  **Enregistrer** et **Supprimer**.
- Le connecteur « Recherche web » a un `Select` de provider (Brave / Bing /
  SerpAPI) + champ clé.
- Accessibilité WCAG AA, navigation clavier, skeletons de chargement, conforme au
  design system existant.

### UX du scan (`discovery-engine.tsx` / `scan-results.tsx`)

- États vides professionnels distincts :
  - **Aucune intégration** → message « Activez une source pour lancer un scan
    réel » + bouton vers `/settings` (onglet Intégrations) ;
  - **Aucun résultat** → « Aucune opportunité détectée pour ces mots-clés » +
    suggestion d'élargir.
- Pendant le scan : loader élégant indiquant les sources interrogées.
- Badge **« Live »** quand les résultats viennent de sources réelles.

### Client de données

- `src/lib/data/http/integrations.http.ts` (list / save / test / delete) ;
- équivalent mock dans `src/lib/data/mock/` pour que l'app tourne sans backend.

## Hors périmètre (YAGNI)

- Rotation automatique des clés et coffre-fort externe (Vault) — `SECRETS_KEY`
  suffit pour cette itération.
- OAuth utilisateur interactif pour Reddit/X (on utilise les identifiants
  d'application fournis par l'utilisateur).
- Scraping HTML avancé / contournement anti-bot pour les forums — on s'appuie
  sur un provider de recherche web officiel.
