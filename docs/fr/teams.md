# Microsoft Teams

[English](../teams.md)

Avec un bot Azure, tu parles à ton Pok en conversation privée dans Teams. Il y reçoit aussi ses rappels, ses comptes rendus
de mission et les messages qu'il envoie avec ton accord.

**À savoir :** contrairement à Telegram ou Slack, c'est Microsoft qui appelle ton serveur. Open-Pokko doit donc être joignable
depuis Internet en HTTPS (ton propre domaine, ou [Tailscale Funnel](https://tailscale.com/kb/1223/funnel)). Si ton instance
n'est que sur ton réseau maison, prends plutôt Slack ou Telegram.

## Mise en place

1. Dans le [portail Azure](https://portal.azure.com), crée une ressource **Azure Bot**, de type **Locataire unique**. Note
   l'ID de l'application (client) et l'ID du locataire.
2. Dans **Gérer le mot de passe**, crée un secret client et copie sa valeur.
3. Dans Open-Pokko : Réglages → Poks → ton Pok → Bot Teams. Renseigne l'ID de l'application, l'ID du locataire et le secret.
   L'**adresse de messagerie du bot** s'affiche (`https://ton-adresse/api/teams/…`) : colle-la dans
   **Configuration → Point de terminaison de messagerie** du bot Azure.
4. Dans le bot Azure, **Canaux** → ajoute **Microsoft Teams**.
5. Ton ID d'objet Microsoft Entra : Entra → Utilisateurs → ton profil. Colle-le dans Open-Pokko, puis **Connecter le bot**.
6. Ouvre le bot dans Teams et écris-lui. S'il ne te reconnaît pas, il te répond avec ton identifiant : recopie-le dans les réglages.

Tant que tu ne lui as pas écrit une fois, le bot ne sait pas où répondre : la carte affiche « Écris-lui un premier message dans
Teams ». Ensuite il peut écrire le premier (rappels, missions, initiative).

## Ce qu'il comprend

- Du texte, pour l'instant. `nouveau` pour changer de sujet.

Les actions à valider arrivent en carte avec deux boutons. C'est la même conversation que dans l'appli.

## Bon à savoir

- Chaque appel est vérifié : signature de Microsoft, ton application et l'adresse de réponse. Rien d'autre ne passe.
- Il ne répond qu'à toi (ton ID Entra), en conversation privée. Les canaux Teams et les autres personnes n'obtiennent rien.
- Le secret est chiffré sur ton serveur et ne retourne jamais au navigateur.
- Un bot Azure = un Pok.
