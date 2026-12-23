# Mini-apps

[English](../mini-apps.md)

« Fais-moi une app pour suivre mes séances de sport. » Un Pok la fait, tu la gardes, et tu la retrouves sur ton ordinateur et ton téléphone avec tout ce que tu y as noté.

## En faire une, la garder

1. Demande à n’importe quel Pok dans sa conversation, ou ouvre **Mini-apps** dans le menu : choisis une idée, ou clique sur **Faire une mini-app**.
2. Le Pok l’écrit, essaie chaque bouton pour de vrai et corrige ce qui casse : compte une à trois minutes. Les petits modèles y arrivent aussi. L’app arrive ensuite dans le chat. Essaie-la. Tant que tu ne l’as pas gardée, ce que tu y écris s’efface en la fermant.
3. Clique sur **Garder**. Elle rejoint tes mini-apps, et commence à se souvenir.

Son nom et son icône se changent dans son menu **⋯**. Elle est à toi, pas au Pok : supprimer le Pok ou effacer la conversation n’y touche pas.

## La changer en parlant

Clique sur **Modifier** dans l’app, ou demande dans une conversation : « ajoute un graphique par semaine à mon app Séances de sport ». Le Pok lit le code, le réécrit et l’essaie. Si la nouvelle version ne se lit pas ou perd un morceau, rien n’est remplacé.

Tes données restent. Le résultat ne te plaît pas ? **⋯ → Versions**, et reviens en arrière. Tu choisis si les données de l’époque reviennent aussi. Revenir ajoute une version : tu peux toujours changer d’avis. Les 10 dernières sont gardées.

Un modèle avec une petite fenêtre de contexte peut refuser une longue app : choisis-en un plus grand pour ce Pok.

## En prendre une faite par d’autres

Ouvre **Marketplace → Mini-apps**. Cherche une app, **Essaie**-la (ce que tu y écris alors est oublié), puis **Installe**-la. Le badge *Relue* veut dire que quelqu’un de l’équipe a lu son code.

**Une mise à jour est prête ?** L’app le dit quand tu l’ouvres. Tes données restent, et tu peux revenir en arrière dans **⋯ → Versions**. Si tu as changé l’app, elle n’est jamais écrasée : la nouvelle version s’installe à côté.

**Une app est retirée parce qu’elle est dangereuse ?** On te prévient avant qu’elle s’ouvre. Rien n’est effacé : c’est toi qui choisis.

**Le catalogue est injoignable ?** Tes apps installées marchent toujours, elles sont sur ton serveur.

Une app installée tourne dans la même cage que les autres. Venir du catalogue ne lui donne aucun droit de plus.

## En donner une, en recevoir une

**⋯ → Exporter** fabrique un fichier [`.pokapp`](pokapp.md), qui s’ouvre dans n’importe quel Open-Pokko. Tes données n’y sont pas, sauf si tu coches **Y mettre mes données** : qui a le fichier peut alors tout lire.

Pour en ajouter une, lâche-la sur la page **Mini-apps**, ou passe par **⋯ → Importer un .pokapp**. Tu vois ce que c’est et tu peux l’essayer avant. Un fichier reçu comme ça est marqué **Non vérifiée** : personne ne l’a relu, et le nom de l’auteur n’est pas prouvé.

**⋯ → Proposer au catalogue** te donne les sources dans un dossier prêt pour [le dépôt du catalogue](https://github.com/open-pokko/mini-apps), et son guide. Rien n’est envoyé tout seul.

### Un autre catalogue

Pour une équipe ou une école, `POKKO_APPS_URL` change l’adresse du catalogue, et `POKKO_APPS_KEY` donne sa clé publique. La page dit alors que ce n’est pas celui d’Open-Pokko. Sans clé, elle dit aussi que rien ne prouve qui l’a publié.

## La partager par lien

Quelqu’un qui n’a pas Open-Pokko peut utiliser une de tes apps avec toi : une liste de courses, un budget commun. Dans le menu **⋯** de l’app, choisis **Partager par lien**, puis **Créer le lien**, et envoie-le.

- La personne l’ouvre dans son navigateur, sans compte, et peut l’ajouter à son écran d’accueil. Vous voyez les mêmes données, et ce que l’un écrit arrive chez l’autre en quelques secondes.
- Le lien montre cette app et rien d’autre : ni tes Poks, ni tes conversations, ni tes autres apps, ni les versions de l’app.
- Toute personne qui a le lien peut modifier l’app : ne l’envoie qu’à qui tu veux. **Couper le lien**, dans le même menu, et il ne mène plus nulle part, tout de suite.

Le lien passe par Internet avec [Tailscale Funnel](https://tailscale.com/kb/1223/funnel), sur le port 8443 de ton adresse Tailscale : Open-Pokko doit être [relié à Tailscale](phone.md), et Funnel permis pour cet appareil. Seuls les chemins des apps partagées y sont ouverts : aucun compte n’y marche, pas même le tien. L’adresse se referme quand tu coupes le dernier lien. Si ton instance est déjà sur Internet, `POKKO_SHARE_URL` donne l’adresse à utiliser à la place.

## Sur ton téléphone

[Installe Open-Pokko](phone.md), puis ouvre **Mini-apps**. L’app prend tout l’écran, et la flèche en haut à gauche te ramène.

## Tes données

Tout est enregistré sur ton serveur, dans la base d’Open-Pokko, et fait partie de la sauvegarde de chaque jour. Une app contient jusqu’à 1 Mo, et tu peux garder 60 apps. Un fichier `.pok` ne contient pas tes mini-apps.

**Le serveur ne répond pas ?** L’app le dit, garde ce que tu as écrit sur cet appareil et réessaie toute seule, même si tu as fermé l’onglet entre-temps : c’est envoyé à la prochaine ouverture d’Open-Pokko.

**Deux appareils à la fois ?** Une app range ses données dans des tiroirs qui ont chacun un nom :

- des tiroirs différents changés de chaque côté : les deux sont gardés ;
- le même tiroir changé des deux côtés : Open-Pokko te demande lequel garder. Beaucoup d’apps mettent tout dans un seul tiroir : la question peut donc venir même si tu as écrit deux choses différentes.

Quand un autre appareil a écrit, l’app ouverte se relance avec les nouvelles données. Si tu es en train de taper, ou si elle vient de se relancer, elle attend et propose **Actualiser**.

## Ce qu’une app ne peut pas faire

Un Pok a pu lire un site piégé avant d’écrire une page. Open-Pokko traite donc le code de chaque page comme hostile, gardée ou non :

1. **Un cadre fermé.** La page n’a accès ni à Open-Pokko, ni à ton compte, ni à tes autres apps. Elle ne peut pas ouvrir de fenêtre.
2. **Pas d’Internet.** Les en-têtes du serveur interdisent toute requête : images, polices, scripts, formulaires, redirections.
3. **Des verrous sur ce que les navigateurs laissent passer** : WebRTC, connexions en avance (`preconnect`, `dns-prefetch`), cadres dans le cadre.

Une app gardée ne peut demander qu’une chose à Open-Pokko : enregistrer ses propres données, dans la limite de taille et pas trop souvent. Une app qui s’emballe est arrêtée.

### Limites connues

- Les apps gardées demandent un navigateur récent : Chrome ou Edge 83, Safari 26, Firefox 148. Les plus anciens affichent un message au lieu de les ouvrir.
- Dans un Chrome qui ne connaît pas encore `Connection-Allowlist`, une app qui tente de partir vers un autre site est arrêtée, mais le nom de ce site a pu être cherché, et une connexion ouverte, juste avant.
- Une app qui n’enregistre qu’au moment de partir garde ce qu’elle a quand tu quittes sa page avec la flèche. Si tu fermes l’onglet du navigateur lui-même, ou que tu pars vers un autre site, ce dernier enregistrement peut se perdre.
- Dans Safari et Firefox, une app prise dans une boucle sans fin peut figer l’onglet. Recharge-le : Open-Pokko demande avant de relancer cette app.

Les essais d’évasion sont dans [`web/tests/e2e/cage.mjs`](../../web/tests/e2e/cage.mjs). Tu as trouvé une sortie ? [Signale-la en privé](https://github.com/open-pokko/.github/blob/main/SECURITY.md).
