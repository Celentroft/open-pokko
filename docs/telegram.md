# Telegram

Un bot Telegram reçoit les rappels d'un Pok et les messages qu'il envoie avec ta validation
(`send_notification`). Il ne répond pas aux messages : pour discuter avec un Pok, utilise l'app ou
Discord.

## Configuration

1. Dans Telegram, ouvre **@BotFather**, envoie `/newbot` et suis les étapes. Copie le token.
2. Ajoute le bot à la conversation ou au groupe qui doit recevoir ses messages, et envoie-lui un
   message.
3. Récupère l'ID de la conversation (par exemple avec **@userinfobot**, ou
   `https://api.telegram.org/bot<TOKEN>/getUpdates`). Les groupes ont un ID négatif ; une chaîne publique peut aussi être indiquée par `@nom`.
4. Dans Open-Pokko : Réglages → Agents → ton Pok → Bot Telegram. Colle le token et l'ID, puis
   **Connecter le bot**. **Tester** envoie un message de test.

Pour changer de token ou de conversation : **Modifier** sur la carte du bot (token vide = token
actuel conservé).
