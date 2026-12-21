# Discord

[English](../discord.md)

Chaque Pok peut avoir son propre bot Discord. Le bot :

- envoie les rappels et les messages du Pok dans un salon ;
- prend le nom, l'avatar, une bannière et un rôle à la couleur du Pok ;
- répond quand on le mentionne, ou en message privé ;
- peut consulter les autres Poks et publier l'échange dans le salon ;
- peut joindre à ses réponses des encarts, images, boutons, menus et formulaires ;
- te fait valider ses actions avec des boutons.

Un bot Discord par Pok : pour trois Poks, crée trois applications.

## 1. Créer le bot

1. Va sur https://discord.com/developers/applications → **New Application**, nomme-la (le nom
   sera remplacé par celui du Pok).
2. Onglet **Bot** → **Reset Token**, copie le token. Aucun « Privileged Gateway Intent » n'est
   obligatoire : le contenu des messages qui mentionnent le bot lui est toujours transmis.
   **Message Content Intent** est conseillé pour lire les réponses sans mention (voir plus bas).
3. Onglet **General Information** : copie l'**Application ID**.

## 2. L'inviter sur ton serveur

Ouvre ce lien en remplaçant `APP_ID` :

```
https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=335662080
```

Permissions incluses :

| Permission | Pourquoi |
|---|---|
| Voir les salons, Envoyer des messages, Voir l'historique | Lire les mentions, répondre |
| Intégrer des liens, Joindre des fichiers | Encarts et images |
| Changer le pseudo | Prendre le nom du Pok sur le serveur |
| Gérer les rôles | Créer et porter le rôle coloré du Pok |

## 3. Le connecter au Pok

1. Active le **mode développeur** de Discord (Paramètres → Avancés), puis clic droit sur le salon
   du Pok → **Copier l'identifiant du salon**.
2. Dans Open-Pokko : Réglages → Poks → ton Pok → Bot Discord. Colle le token et l'ID du salon,
   puis **Connecter le bot**.

Le bot se connecte dans la seconde. La carte du bot affiche son état : **En ligne**,
**Connexion…**, ou **Token refusé par Discord**.

### Changer de token ou de salon

**Modifier** sur la carte du bot. Laisse le token vide pour garder l'actuel (pour ne changer que le
salon). À l'enregistrement, le token est vérifié auprès de Discord, l'ancienne connexion est fermée
et le nouveau bot démarre aussitôt, avec son nom, son avatar et son rôle. Le rôle créé par l'ancien
bot est supprimé.

### Message Content Intent (facultatif)

Sans cet intent, Discord ne transmet au bot que le texte des messages qui le mentionnent. Une
réponse à son message n'est lisible que si la mention est laissée activée (le « @ » de la zone de
réponse). Pour lire aussi les réponses sans mention, active **Message Content Intent** dans l'onglet
Bot du portail : Open-Pokko le demande automatiquement, et s'en passe s'il n'est pas activé.

## Identité synchronisée

| Élément | Comportement |
|---|---|
| Avatar | Le visage du Pok (couleur, motif, yeux, bouche, accessoire), redessiné à chaque changement |
| Bannière | Le design choisi (Portrait, Foule, Horizon, Ondes, Grille, Sobre), aux couleurs du Pok |
| Nom d'utilisateur | Le nom du Pok. Discord limite ce changement à 2 par heure : en cas de refus, nouvel essai 10 minutes plus tard |
| Pseudo sur le serveur | Le nom du Pok, immédiatement |
| Rôle | Un rôle au nom et à la couleur du Pok, donné au bot. Mis à jour si tu changes la couleur, recréé s'il est supprimé |

Le rôle et le pseudo sont appliqués sur le serveur du salon du Pok. Sans la permission
« Gérer les rôles », le reste fonctionne et le rôle est retenté toutes les 10 minutes (la raison est
dans les journaux).

## Parler aux agents

- **Dans un salon** : un Pok ne répond que s'il est mentionné. `Hey @Nova, tu peux m'aider ?`
- **En répondant à un de ses messages** (clic droit → Répondre) : c'est lui qui répond, avec le
  message cité comme contexte. Si ta réponse mentionne un autre agent dans le texte, c'est cet
  autre agent qui répond.
- **En message privé** : il te répond toujours, ainsi qu'aux personnes d'un serveur où il se trouve. Avoir
  ajouté le bot à son compte ne suffit pas.
- **Tes amis ajoutés page Équipe**, en privé, ne font que répondre à tes questions ; une IA à part, qui n'a accès
  à rien, discute avec eux ([détail](team.md#les-amis-par-discord)).
- Il répond au message, affiche « en train d'écrire… » pendant qu'il réfléchit et découpe les
  réponses longues. L'échange apparaît aussi dans sa conversation dans l'app.

### Faire débattre plusieurs Poks

Quand un message mentionne plusieurs Poks, **seul le premier mentionné répond** : c'est lui qui
mène l'échange.

> @Prime, demande à @Nova et @Pixel ce qu'ils en pensent.

Prime consulte Nova et Pixel avec l'outil `ask_agent` (voir [Agents](agents.md#consultation-entre-agents)).
Dans le salon, on voit Prime poser la question en mentionnant chaque collègue, puis le bot du
collègue répondre (« en train d'écrire… » pendant qu'il réfléchit). Prime relance tant qu'il le
faut, puis répond au message d'origine avec la conclusion. Un collègue sans bot Discord est quand
même consulté (voir plus bas).

Un collègue **sans bot Discord** est désigné par un rôle à son nom et à sa couleur, créé par le bot
du Pok qui le consulte (permission « Gérer les rôles »). Sa réponse n'est pas publiée : le Pok qui
mène s'en sert pour sa conclusion. Elle reste visible dans l'app.

Les bots ignorent les messages des autres bots : seul le Pok qui mène décide de la suite, ce qui
évite les boucles.

## Messages enrichis

Sur Discord, les Poks ont un outil de plus, `discord_components`, pour joindre à leur réponse :

| Élément | Détails |
|---|---|
| Encart | Titre, texte, couleur (celle du Pok par défaut), lien, grande image, vignette, champs, pied |
| Images | Jusqu'à 4 images supplémentaires (liens `https`) |
| Boutons | Jusqu'à 5 par rangée : lien, ou bouton de réponse |
| Menu déroulant | Jusqu'à 25 choix, un ou plusieurs sélectionnables |
| Formulaire | Un bouton ouvre une fenêtre de 5 questions au plus |

Quand quelqu'un clique, choisit ou envoie le formulaire, le Pok reçoit un message qui le décrit
(par exemple `[camille a cliqué sur le bouton « Plus de détails »]`) et répond dans le salon.

Limites : 5 rangées de composants par message, émojis Unicode seulement. Les formulaires sont gardés
24 heures en mémoire : après un redémarrage du serveur, un ancien bouton de formulaire demande d'en
générer un nouveau.

## Valider une action

Quand un Pok veut modifier quelque chose (un envoi, un réglage), il publie un message avec
deux boutons : valider ou **Refuser**. Seul le **propriétaire de l'application Discord** (ou le
propriétaire de l'équipe qui la détient) peut les utiliser : les autres reçoivent un refus visible
d'eux seuls. La même demande reste disponible dans l'app, où tu peux modifier les valeurs avant
d'accepter.

## Sécurité

Toute personne du serveur peut mentionner les Poks, cliquer sur leurs boutons et donc utiliser ton
fournisseur IA. Seul le propriétaire de l'application Discord a accès à tes données et aux actions
([détail](team.md#discord)). Les actions qui modifient ou envoient quelque chose restent soumises à
ta validation, dans l'app ou avec les boutons réservés au propriétaire du bot. Invite les bots sur
un serveur de confiance.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| « Token refusé par Discord » | Token régénéré ou erroné : **Modifier** et colle le nouveau |
| « Je ne peux pas lire ta réponse » | Réponse sans mention et sans Message Content Intent : laisse le @ activé ou active l'intent |
| Le bot est en ligne mais ne répond pas | Il n'est pas mentionné, ou un autre agent est mentionné avant lui ; agent en pause ; pas de fournisseur IA |
| Le nom ne change pas | Limite Discord (2 changements de nom par heure) : le pseudo du serveur est déjà à jour |
| « Message non remis » à un ami | Voir [Les amis, par Discord](team.md#les-amis-par-discord) |
| Pas de rôle coloré | Permission « Gérer les rôles » manquante |
| Rien ne se passe | `docker compose logs -f pokko` : les erreurs Discord sont préfixées `[pokko] discord` |
