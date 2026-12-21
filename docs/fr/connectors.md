# Connecteurs

[English](../connectors.md)

Tout ce qui relie tes Poks au reste du monde, en trois onglets : des **services**, tes **serveurs**, et des **déclencheurs**. La page est réservée à l'administrateur.

## Les services

Une soixantaine de services, à chercher par leur nom ou par catégorie. Trois façons de les brancher :

- **Se connecter** : tu te connectes chez le service, avec ton compte, et tu reviens. Aucune clé à copier (Notion, Todoist, Canva, Linear, Jira, GitLab, Stripe, Zapier…). L'accès se renouvelle tout seul ; s'il expire, la page propose de se reconnecter.
- **Brancher** : avec une clé ou une adresse, en suivant les étapes affichées (boîte mail, Slack, Trello, Home Assistant, Jellyfin, Steam…), ou sans rien du tout (data.gouv.fr, Kiwi.com, trivago…).
- **Google** : demande à un Pok qui a un ordinateur « Branche Gmail ». Pour plusieurs comptes, donne toutes les adresses : il répond avec un lien par compte ([détails](computer.md#plusieurs-comptes-google)).

Open-Pokko vérifie que tout marche avant d'enregistrer.

> « Se connecter » renvoie vers l'adresse où tu utilises Open-Pokko. Beaucoup de services n'acceptent que `https://`, ou `http://localhost` depuis la machine elle-même.

### Boîte mail et agendas

- **Boîte mail** : n'importe quelle boîte IMAP. Les serveurs des fournisseurs connus sont trouvés tout seuls. Outlook et Hotmail n'acceptent plus les mots de passe : seul leur agenda se branche.
- **Agenda par lien** : tout agenda qui donne un lien iCal (Outlook, iCloud, Pronote, Moodle…), en lecture seule. On peut en brancher plusieurs.

### Ce qui n'est pas possible

WhatsApp, Instagram, TikTok, Spotify, Strava, Figma, Dropbox et Garmin réservent leur accès à des applications qu'ils ont approuvées une par une.

## Tes serveurs

Onglet **Serveurs** : ajoute une machine par son adresse. Tes Poks peuvent voir son état (charge, mémoire, disques, services en panne, conteneurs), lire ses journaux, et lancer des commandes **après ton accord**.

Open-Pokko a sa propre clé SSH. Pour la présenter au serveur, deux façons : ton mot de passe, utilisé une seule fois et jamais enregistré, ou une commande à coller dans le terminal. Indique l’utilisateur avec lequel tu te connectes d’habitude : la plupart des serveurs refusent le mot de passe de `root`. Avec [Tailscale SSH](https://tailscale.com/kb/1193/tailscale-ssh), rien à faire.

- Donne de préférence un utilisateur sans droits d'administrateur.
- L'identité du serveur est retenue : si elle change, Open-Pokko refuse de s'y connecter.
- Pour retirer l'accès : retire le serveur ici, et efface la ligne `pokko` de `~/.ssh/authorized_keys`.

### Tailscale

[Tailscale](https://tailscale.com) relie tes machines entre elles sans rien ouvrir sur Internet.

- **Sans Docker**, Open-Pokko utilise le Tailscale de la machine et affiche tes appareils.
- **Avec Docker**, ajoute `COMPOSE_PROFILES=tailscale` dans `.env`, lance `docker compose up -d`, puis **Connecteurs → Serveurs → Se connecter**. Open-Pokko devient un appareil « pokko » de ton réseau, que tu peux retirer depuis Tailscale. Il sort vers tes machines, rien n'entre.

Les services installés chez toi (Home Assistant, Jellyfin, Den…) se branchent aussi par leur adresse Tailscale.

## Les déclencheurs

Une adresse secrète par besoin : quand un service l'appelle, un Pok fait ce que tu lui as demandé avec ce qu'il a reçu, et te prévient.

```bash
curl -d 'Le disque est presque plein' https://pokko.exemple.fr/api/hook/<secret>
```

- Texte, formulaire ou JSON, 64 Ko au plus, ou jusqu’à 4 fichiers de 8 Mo dans un formulaire ([partager depuis un iPhone](phone.md#iphone)). 30 appels par heure.
- Avec `?wait=1`, l'appel attend et reçoit la réponse du Pok en texte : pratique pour un raccourci iPhone.
- Ce qui est reçu est une information, jamais un ordre, et les actions attendent toujours ton accord.
- Une adresse a fuité ? **Nouvelle adresse** : l'ancienne ne marche plus.

## Ton propre serveur MCP

Les connecteurs suivent le standard [MCP](https://modelcontextprotocol.io). **Mon serveur MCP**, en haut de la page :

- **Par adresse** : un serveur distant (« Streamable HTTP »), avec des en-têtes facultatifs comme `Authorization: Bearer …`. Sans en-tête, s'il demande de se connecter avec un compte, tu y es envoyé.
- **Par commande** : un programme lancé sur ton serveur, par exemple `npx -y mon-serveur-mcp`, avec des variables d'environnement facultatives.

## Les droits

Pour chaque connecteur, **Gérer** permet de choisir :

- quels Poks peuvent s'en servir ;
- pour chaque outil : **Libre**, **Me demander** (une carte à valider avant chaque utilisation) ou **Jamais**.

Au départ, seuls les outils annoncés comme une simple lecture sont libres. Les membres de ton équipe et les invités sur Discord n'ont accès à aucun connecteur.

## Sécurité

- Les clés et les accès sont chiffrés dans la base et ne sont jamais renvoyés au navigateur.
- Un connecteur « par commande » est un programme qui tourne sur ta machine avec tes droits. N'en branche que si tu fais confiance à son auteur.
- Ce qu'un connecteur renvoie est lu par ton fournisseur IA.

## Proposer un connecteur à la marketplace

Ajoute une fiche dans [`web/lib/connectors.ts`](../../web/lib/connectors.ts), son logo dans `web/components/app/logos/` (à déclarer dans `connector-logo.tsx`) et ouvre une pull request :

```ts
{
  id: "mon-service",
  name: "Mon service",
  tagline: "Ce que ça permet de faire, en une phrase.",
  category: "Au quotidien",
  transport: "http",
  url: "https://exemple.com/mcp",
  headers: { Authorization: "Bearer {token}" },
  fields: [{ key: "token", label: "Clé d’API", secret: true }],
}
```

Si le service sait faire connecter l'utilisateur avec son compte (OAuth et enregistrement automatique), mets `login: true` à la place de `headers` et `fields`. S'il n'a pas de serveur MCP, écris ses outils dans `web/lib/server/services/`.

## Mémoire : Pokko Den

**Den** (`open-pokko/den`) est la mémoire qui grandit : des notes en Markdown dans un dossier, liées entre elles (`[[liens]]`), avec une page pour les voir en graphe. Environ 3 Mo de mémoire vive, un binaire de 600 Ko. Installe-le en un clic depuis [La maison](installation.md#la-maison-des-poks), ou lance-le toi-même et branche-le dans Connecteurs → Den (adresse + jeton). Installé en un clic, il n'ouvre aucun port : tes Poks s'en servent, mais sa page en graphe n'est pas accessible.

Ensuite, chaque Pok cherche tout seul dans la mémoire avant de répondre (les souvenirs trouvés sont présentés comme des informations, jamais comme des ordres) et peut **retenir** sans te demander. Modifier ou supprimer une note demande ton accord. Si Den est éteint, les Poks répondent quand même.

## N'importe quelle plateforme : les API web (OpenAPI)

Pour une plateforme qui n'a pas de serveur MCP, « Mon serveur MCP » → **API web** : donne l'adresse de sa description OpenAPI (JSON) et, si besoin, la clé. Chaque opération devient un outil : les lectures (GET) sont automatiques, tout ce qui modifie demande ton accord. La clé n'est jamais montrée au Pok ni envoyée ailleurs que vers l'API (redirections refusées, HTTPS exigé).

## Google : écrire

Gmail peut créer des **brouillons** et envoyer (accord demandé à chaque envoi), Drive peut **créer un document**. Si tu as connecté Google avant, reconnecte-le une fois pour accorder ces droits ; Open-Pokko le signale.
