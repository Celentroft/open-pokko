# Slack

[English](../slack.md)

Avec une application Slack, tu parles à ton Pok en message privé, depuis ton ordinateur ou ton téléphone. Il y reçoit aussi
ses rappels, ses comptes rendus de mission et les messages qu'il envoie avec ton accord.

## Mise en place

1. Crée une application sur [api.slack.com/apps](https://api.slack.com/apps) (**From scratch**), dans ton espace de travail.
2. **Socket Mode** : active-le et crée un jeton d'application avec la permission `connections:write` (`xapp-…`).
3. **OAuth & Permissions** : ajoute les permissions du bot `chat:write`, `im:write`, `im:history` et `files:read`, puis installe
   l'application et copie le jeton du bot (`xoxb-…`).
4. **Event Subscriptions** : active-les et ajoute l'évènement `message.im`. **App Home** : autorise les messages privés.
5. Dans Slack, ouvre ton profil → **⋯** → **Copier l'ID du membre**.
6. Dans Open-Pokko : Réglages → Poks → ton Pok → Bot Slack. Colle le jeton du bot, le jeton d'application et ton ID de
   membre, puis **Vérifier le token** et **Connecter le bot**.
7. Ouvre l'application dans Slack (Apps) et écris-lui.

## Ce qu'il comprend

- Du texte, des photos et des documents (jusqu'à 8 Mo), et des messages audio si un serveur de voix est branché ([voix](voice.md)).
- `nouveau` pour changer de sujet.

Les actions à valider arrivent avec deux boutons. C'est la même conversation que dans l'appli.

## Bon à savoir

- Il ne répond qu'à toi, en message privé. Les autres et les canaux n'obtiennent rien.
- Open-Pokko ouvre lui-même la connexion (Socket Mode) : pas d'adresse publique, pas de port à ouvrir.
- Une application = un Pok.
