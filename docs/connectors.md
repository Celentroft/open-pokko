# Connecteurs (MCP)

Un connecteur branche un service sur tes Poks : ils reçoivent ses outils et s'en servent pendant la conversation. Les connecteurs suivent le standard [MCP](https://modelcontextprotocol.io).

L'onglet **Connecteurs** est réservé à l'administrateur.

## La marketplace

Choisis une fiche, clique sur **Brancher**, colle ta clé si le service en demande une. Open-Pokko se connecte, lit la liste des outils et n'enregistre le connecteur que si tout marche.

## Ton propre serveur MCP

**Brancher mon propre serveur MCP**, en bas de la page :

- **Par adresse** : un serveur distant (« Streamable HTTP »), avec des en-têtes facultatifs comme `Authorization: Bearer …`.
- **Par commande** : un programme lancé sur ton serveur, par exemple `npx -y mon-serveur-mcp`, avec des variables d'environnement facultatives.

La connexion OAuth (fenêtre « Se connecter avec… ») n'est pas encore prise en charge.

## Les droits

Pour chaque connecteur, **Gérer** permet de choisir :

- quels Poks peuvent s'en servir ;
- pour chaque outil : **Libre**, **Me demander** (une carte à valider avant chaque utilisation) ou **Jamais**.

Au départ, seuls les outils annoncés comme une simple lecture sont libres. Les membres de ton équipe et les invités sur Discord n'ont accès à aucun connecteur.

## Sécurité

- Les clés sont chiffrées dans la base et ne sont jamais renvoyées au navigateur.
- Un connecteur « par commande » est un programme qui tourne sur ta machine avec tes droits. N'en branche que si tu fais confiance à son auteur.
- Ce qu'un connecteur renvoie est lu par ton fournisseur IA.

## Proposer un connecteur à la marketplace

Ajoute une fiche dans [`web/lib/connectors.ts`](../web/lib/connectors.ts), son logo dans `web/components/app/logos/` (à déclarer dans `connectors.tsx`) et ouvre une pull request :

```ts
{
  id: "mon-service",
  name: "Mon service",
  tagline: "Ce que ça permet de faire, en une phrase.",
  category: "Avec une clé",
  transport: "http",
  url: "https://exemple.com/mcp",
  headers: { Authorization: "Bearer {token}" },
  fields: [{ key: "token", label: "Clé d’API", secret: true }],
}
```
