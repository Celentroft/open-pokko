# Architecture

[English](../architecture.md)

Une seule application **Next.js 16** (App Router, React 19, Tailwind CSS 4) dans `web/`. Le serveur
Next fait tout : interface, API, planificateur, bots. Pas de base externe, pas de file de
messages : SQLite intégré à Node (`node:sqlite`).

```
                 ┌──────────────────────── serveur Next.js ────────────────────────┐
navigateur ────► │ app/ (pages, API)                                                │
                 │   │                                                              │
                 │   ├─ lib/server/conversation.ts ─► fournisseur IA (OpenAI-compat.)│
                 │   │        └─ tools.ts (web, mémoire, rappels, ask_agent…)       │
                 │   │                                                              │
                 │ scheduler.ts ─► rappels, réunions ─► bots.ts ─► Telegram/Discord │
Discord Gateway ◄┤ discord.ts (un WebSocket par bot) ─► conversation.ts             │
                 │                                                                  │
                 │ db.ts ─► SQLite (POKKO_DATA_DIR/pokko.db)                      │
                 └──────────────────────────────────────────────────────────────────┘
```

`instrumentation.ts` démarre au lancement du serveur le planificateur et les bots Discord.

## Organisation du code

```
web/
├── app/                   pages, icônes, manifeste, routes API (app/api/*/route.ts)
├── components/
│   ├── app/               coquille : navigation, palette de commandes, vues
│   ├── agents/            chat, écran, formulaires d'agent
│   ├── beautiful-ui/      éléments de conversation (réflexion, outils, validations)
│   ├── team/ settings/ onboarding/ auth/ brand/
│   └── ui/                composants de base (Button, Combobox, Field, Modal, Menu…)
├── lib/
│   ├── agents.ts format.ts theme.ts …   partagés client/serveur
│   └── server/
│       ├── db.ts          schéma SQLite, journal d'activité
│       ├── secret.ts      chiffrement AES-256-GCM, dossier de données
│       ├── api.ts         sessions, authentification des routes
│       ├── ai.ts          fournisseurs IA, streaming (texte, réflexion, appels d'outils)
│       ├── relay.ts       passage d'un fournisseur au suivant en cas de panne
│       ├── conversation.ts boucle d'une réponse : prompt, historique, outils, journalisation
│       ├── tools.ts       outils des agents et validations
│       ├── crew-tools.ts  outils pour créer, modifier, supprimer un Pok
│       ├── handy-tools.ts liste, fichiers, graphiques, calcul, météo, change, flux
│       ├── mini-apps.ts   pages gardées : versions, données, réécriture par un modèle
│       ├── pokapp-file.ts fichiers .pokapp : export, aperçu, import
│       ├── mini-app-shop.ts catalogue des mini-apps : signature, empreintes, mises à jour, apps retirées
│       ├── documents.ts   documents confiés aux Poks : découpe, recherche FTS5, sources
│       ├── push.ts        notifications sur les appareils (Web Push, table push_devices)
│       ├── backup.ts     une copie de la base par jour (data/backups, 7 gardées)
│       ├── groups.ts      groupes : tours de parole, tables groups et group_messages
│       ├── history.ts     messages : chargement, recherche, remplacement du dernier
│       ├── docker.ts      seul passage vers Docker, par l’intermédiaire qui filtre
│       ├── burrows.ts     bureaux créés depuis l’app
│       ├── house.ts       la maison des Poks : état de ce qui tourne autour, voix et notes en un clic
│       ├── scheduler.ts   réveil toutes les 30 s : rappels, réunions, discussions
│       ├── bots.ts        envoi Telegram/Discord, vérification des tokens
│       ├── discord.ts     Gateway, identité (nom, avatar, rôle), mentions, interactions
│       ├── discord-ui.ts  encarts, boutons, menus, formulaires
│       ├── friends.ts     dates entre amis : qui on peut contacter, questions, réponses, refus
│       ├── friend-messages.ts  le texte exact des messages aux amis, pour la carte et pour Discord
│       ├── friend-talks.ts  discuter avec des amis : l'IA à part, ses limites, le compte rendu
│       └── free-time.ts   moments libres d'après les agendas, à l'heure de l'instance
└── Dockerfile
```

## Une réponse d'agent

1. Le message arrive par `POST /api/chat` (flux NDJSON vers le navigateur) ou par le Gateway Discord.
2. `startConversation` construit le prompt (instructions du Pok, date, collègues), charge
   les 12 derniers échanges et ouvre le flux du modèle.
3. `run` lit le flux : texte, réflexion, appels d'outils. Les outils s'exécutent, leurs résultats
   repartent au modèle (16 tours au plus).
4. Les outils à validation créent une ligne `approvals` au lieu d'agir ; l'utilisateur accepte dans
   l’app (`POST /api/approvals/[id]`).
5. La question, la réponse et les tokens consommés sont enregistrés dans `activity`.

`ask_agent` relance ce même cycle pour le collègue consulté, avec la chaîne des agents déjà engagés
pour empêcher les boucles.

**Écrire un outil ?** Lis d'abord [`web/lib/server/OUTILS.md`](../../web/lib/server/OUTILS.md) : comment faire des outils que n'importe quel modèle, même petit, utilise correctement, avec les pièges déjà rencontrés et une liste de contrôle.

## Les pages écrites par un Pok

Leur code est hostile (un Pok a pu lire un site piégé), et il ne tourne jamais à notre adresse. `public/mini-app.html` est une page
vide, avec ses propres en-têtes (`next.config.mjs`), chargée dans un cadre `sandbox="allow-scripts"`. `cage.tsx` lui envoie le
code, les données et un tuyau privé (`MessagePort`) ; elle pose ses verrous, puis se réécrit avec l'app. Sans ses en-têtes, elle
ne demande rien. Par le tuyau, l'app ne peut envoyer que ce qu'elle range dans `localStorage` : `AppData` (`lib/mini-apps.ts`) le regroupe et l'envoie avec le numéro du dernier
enregistrement qu'il connaît (`rev`). Si un autre appareil a écrit depuis, le serveur refuse et rend ses données, et `AppData`
mélange les deux.

`create_mini_app` (`lib/server/mini-kit/`) fait une app avec n'importe quel modèle, même petit. Le modèle n'écrit ni HTML ni CSS : il écrit un
court script avec un kit tout prêt (`kit.ts`, `style.ts`, que `guide.ts` lui explique), et `page.ts` monte la page. Avant que quelqu'un
la voie, `trial.ts` l'ouvre dans Chromium, hors ligne et dans la même cage, touche chaque bouton, remplit les formulaires, la rouvre,
et renvoie au modèle ce qui casse. Sans navigateur sur le serveur, le code est seulement lu.

Pour changer une app, `update_mini_app` donne son code (sans le kit) à un modèle sans outils, puis essaie la nouvelle version de la même
façon. Une app faite sans le kit est seulement lue (`pageFault`), jamais exécutée. Pour essayer de s'évader, dans de vrais navigateurs : `node web/tests/e2e/cage.mjs`.

Le catalogue est dans [son propre dépôt](https://github.com/open-pokko/mini-apps). C'est le serveur qui le télécharge, jamais le navigateur, et il le vérifie
comme le décrit [le format .pokapp](pokapp.md). `lib/pokapp.ts`, `lib/pokapp-node.ts`, `lib/cage-headers.mjs` et `public/mini-app.html` y existent à
l'identique (`shared/`) : change-les d'abord ici, puis copie-les avec `npm run shared` là-bas.

## Bots Discord

`discord.ts` garde un état partagé (`globalThis.__pokkoDiscord`) : une connexion Gateway par Pok
qui a un bot et n'est pas en pause. Une réconciliation compare cet état à la base :

- au démarrage, puis toutes les 10 secondes ;
- immédiatement quand une route modifie un Pok (`refreshDiscord()`).

Un changement de token ou de salon ferme l'ancienne connexion et en ouvre une nouvelle ; l'identité
(avatar, nom, pseudo, rôle) est resynchronisée quand l'apparence du Pok change. Coupures :
reconnexion après 1 s, puis délai doublé jusqu'à 30 s. Token refusé (code 4004) : arrêt, état
`refused` affiché dans l'app.

## Connexions

- `mcp.ts` : les connecteurs. `config.transport` dit comment les appeler : `http` et `stdio` (MCP), `oauth` (Google), `openapi`, `service` (`services/`), `ssh` (`servers.ts`).
- `mcp-oauth.ts` : « Se connecter avec… ». Open-Pokko s'enregistre auprès du service, l'utilisateur revient sur `/api/connectors/callback`, les jetons sont chiffrés dans `config` et renouvelés tout seuls.
- `tailnet.ts` : parle à Tailscale par son socket, et fait passer par son proxy ce qui va vers ce réseau.
- `telegram.ts` : une écoute (`getUpdates`) par Pok dont le bot vise une conversation privée. Comme Discord, elle s'arrête et reprend pendant une mise à jour à chaud.
- `hooks.ts` : les déclencheurs. Le jeton est cherché par son empreinte ; les appels d'un même déclencheur se suivent. Un partage iPhone est un déclencheur avec sa propre route, qui répond toujours par une phrase. Ce qui vient de dehors passe par `received`, à part de la consigne du propriétaire : le serveur n'y cherche jamais une demande.

## API

Toutes les routes sauf `auth` et `setup` demandent une session. Les requêtes qui modifient vérifient
l'en-tête `Origin`.

| Route | Rôle |
|---|---|
| `POST /api/auth` | Connexion, inscription, déconnexion |
| `GET /api/setup` | État de l'instance avant connexion |
| `GET /api/state` | Tout l'état de l'utilisateur (agents, derniers messages, validations, fournisseurs…). Envoie un `ETag` : un état inchangé répond `304`, sans contenu. `?log=0` laisse de côté le journal d'un an, qui a sa route |
| `POST /api/chat` | Message à un Pok, réponse en flux NDJSON |
| `POST /api/agents`, `PATCH`/`DELETE /api/agents/[id]` | Agents et leurs bots |
| `POST /api/agents/[id]/test` | Message de test sur un bot |
| `POST /api/bots/verify` | Vérifier un token |
| `POST /api/groups`, `GET`/`PATCH`/`DELETE /api/groups/[id]` | Groupes de Poks, messages plus anciens |
| `POST`/`DELETE /api/groups/[id]/chat` | Message au groupe (flux NDJSON), arrêter la réponse |
| `GET /api/messages?agentId&before` | Messages plus anciens d'une conversation |
| `POST`/`DELETE /api/agents/[id]/topic` | Nouveau sujet (l'annuler tant que rien n'est dit) |
| `GET /api/agents/[id]/transcript` | Sa conversation, en Markdown |
| `/api/push` | Notifications de cet appareil |
| `GET /api/search?q` | Recherche dans ses conversations |
| `POST /api/missions`, `PATCH`/`POST`/`DELETE /api/missions/[id]` | Programmer, modifier, lancer, arrêter une mission |
| `POST /api/reminders`, `PATCH`/`DELETE /api/reminders/[id]` | Rappels |
| `GET`/`DELETE /api/sessions` | Autres appareils connectés : les compter, les déconnecter |
| `GET`/`POST /api/backups`, `GET /api/backups/[nom]` | Sauvegardes (admin) |
| `POST /api/todos`, `PATCH`/`DELETE /api/todos/[id]` | Liste de choses à faire |
| `GET`/`POST /api/documents`, `GET`/`PATCH`/`DELETE /api/documents/[id]` | Chercher, ajouter, lire une page, régler l'accès, supprimer |
| `POST /api/mini-apps`, `GET`/`PATCH`/`DELETE /api/mini-apps/[id]` | Garder une page, l'ouvrir, la renommer, la remplacer, revenir à une version, la supprimer |
| `POST /api/mini-apps/[id]/save` | Ce qu'une mini-app écrit |
| `GET /api/mini-apps/[id]/export`, `/sources`, `POST /api/mini-apps/import` | Exporter en `.pokapp`, les sources pour le catalogue, voir et importer un fichier |
| `GET /api/mini-apps/shop`, `GET`/`POST /api/mini-apps/shop/[id]`, `GET …/shot/[n]` | Le catalogue, une app et son code, l'installer ou la mettre à jour, ses captures |
| `GET /api/calendar` | Les 7 prochains jours de Google Agenda, s'il est branché |
| `/api/connectors…`, `/api/connectors/callback` | Connecteurs, retour après « Se connecter » (admin) |
| `GET`/`POST`/`DELETE /api/servers`, `/api/tailscale` | Serveurs SSH, réseau Tailscale (admin) |
| `/api/hooks…` | Déclencheurs |
| `POST /api/hook/[token]` | L'adresse secrète d'un déclencheur (sans session) |
| `POST /api/hook/share/[token]` | L'adresse secrète du raccourci iPhone (sans session). `?test=1` la vérifie seulement |
| `POST /api/approvals/[id]` | Accepter ou refuser une action |
| `/api/providers…` | Fournisseurs IA (admin) |
| `PATCH /api/instance` | Réglages de l'instance (admin) |
| `GET /api/activity` | Un an d'actions, pour la page Consommation et le calendrier du compte |
| `PATCH /api/account`, `DELETE /api/activity` | Compte, effacement de l’historique |

## Base de données

| Table | Contenu |
|---|---|
| `users`, `sessions` | Comptes (mot de passe haché scrypt), sessions (jeton haché) |
| `agents` | Configuration JSON, canaux Telegram/Discord (token chiffré, identité synchronisée) |
| `activity` | Messages, réponses, tokens consommés |
| `approvals` | Actions en attente de validation |
| `team_members`, `team_invites` | Équipes : membres et invitations en attente |
| `memories`, `reminders`, `meetings` | Ce que les Poks retiennent et planifient |
| `connectors`, `hooks` | Services et serveurs branchés (accès chiffrés), déclencheurs (jeton chiffré et haché) |
| `documents`, `document_agents`, `passages` | Documents, Poks qui y ont accès, texte indexé (FTS5) |
| `mini_apps`, `mini_app_versions` | Mini-apps et leurs données, leurs 10 dernières versions |
| `providers`, `settings` | Fournisseurs IA (clé chiffrée), réglages de l’instance |

Le schéma est créé et migré au démarrage par `db.ts`.

## Développement

```bash
cd web
npm install
npm run dev          # http://127.0.0.1:3000
npm run build        # vérifie la compilation
```

Notes :

- Cette version de Next.js a des changements incompatibles avec les précédentes : la documentation
  à jour est dans `web/node_modules/next/dist/docs/` (voir `web/AGENTS.md`).
- `instrumentation.ts` n'est relu qu'au redémarrage du serveur de développement.
- Sous WSL avec le projet sur `/mnt/*`, le serveur de développement peut ne pas voir les nouveaux
  fichiers : redémarre-le.

## Tests

Dans `web/` :

- `npm test` : calcul, dates, budget, historique, notifications, Shop, traductions, sur une base jetable.
- `npm run build` puis `npm run smoke` : l'app compilée, de l'inscription à la conversation, avec un faux fournisseur d'IA.

GitHub Actions lance les deux à chaque changement (`.github/workflows/web.yml`).
