# Telegram

[English](../telegram.md)

Un bot Telegram, et tu parles à ton Pok depuis ton téléphone, comme à un ami. Il reçoit aussi ses rappels, ses
comptes rendus de mission et les messages qu'il envoie avec ta validation.

## Configuration

1. Dans Telegram, ouvre **@BotFather**, envoie `/newbot` et suis les étapes. Copie le token.
2. Dans Open-Pokko : Réglages → Poks → ton Pok → Bot Telegram. Colle le token.
3. Ouvre ton bot dans Telegram et appuie sur **Démarrer**.
4. Clique sur **Vérifier le token** : ta conversation est trouvée toute seule. Puis **Connecter le bot**.

Pour changer de token ou de conversation : **Modifier** sur la carte du bot (token vide = token actuel conservé).

## Ce qu'il comprend

- Du texte, des photos et des documents (8 Mo au plus).
- Des messages vocaux, si un serveur de voix est réglé ([voix](voice.md)).
- Ce que tu partages depuis une autre app : **Partager → Telegram → ton bot** ([détails](phone.md#avec-telegram-sur-nimporte-quel-téléphone)).
- `/nouveau` pour changer de sujet.

Les actions à valider arrivent avec deux boutons. C'est la même conversation que dans l'app.

## À savoir

- Il ne répond qu'à toi, dans la conversation privée enregistrée. Les autres n'obtiennent rien.
- Dans un groupe (identifiant négatif) ou une chaîne (`@nom`), il ne fait qu'envoyer.
- Un bot = un Pok. Si un autre programme utilise déjà ce bot, l'app l'indique : crée-en un nouveau.
- Aucune adresse publique n'est nécessaire : c'est Open-Pokko qui va chercher les messages.
