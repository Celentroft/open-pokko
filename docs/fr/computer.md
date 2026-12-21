# Un ordinateur pour tes Poks

[English](../computer.md)

Deux façons d'en donner un. Le bouton **Relier un ordinateur**, dans la page Ordinateurs, montre les étapes avec ton adresse déjà remplie.

| | Le terrier (Pokko Burrow) | Ton PC (Pokko Nest) |
|---|---|---|
| Où | un conteneur sur un serveur | ta machine |
| Terminal et fichiers | oui | oui |
| Voir l'écran, cliquer, taper | oui | si tu actives « Souris et clavier » |
| Écran lu en texte, clic sur un mot (modèles sans images) | oui | Linux, avec Tesseract et « Souris et clavier » |
| Ouvrir une appli par son nom, fichiers avec la conversation | oui | oui (applis : Linux et macOS) |
| Navigateur piloté par le Pok (connexion de Gmail, Agenda…) | oui, sur son bureau | si tu actives « Navigateur » |
| Mode par défaut | Sans limite | Demander |
| Marche quand ton PC est éteint | oui | non |

## Le terrier

```bash
git clone https://github.com/open-pokko/burrow.git
cd burrow
./burrow new pip http://localhost:3000
```

Ou, sans terminal : ajoute `burrows` à `COMPOSE_PROFILES` dans `.env`, puis `docker compose up -d`. Open-Pokko peut alors créer des bureaux lui-même : « Lui donner un bureau » à la création d'un Pok, « Lui créer un bureau » dans son carnet, ou « Créer un bureau » dans **Ordinateurs**. Le bureau est relié à ton compte et donné au Pok tout de suite. Le retirer dans **Ordinateurs** le supprime avec ses fichiers. Open-Pokko passe par un intermédiaire qui ne laisse passer que les conteneurs, les images et les volumes ; mais qui contrôle Docker contrôle la machine : protège bien ton compte administrateur. L'image est `ghcr.io/open-pokko/burrow` (x86-64 ; `POKKO_BURROW_IMAGE` pour en utiliser une autre).

Dans **Ordinateurs**, « Ouvrir le bureau » montre l'écran en direct. Tu peux y cliquer et taper pour prendre la main.

Le terrier a aussi le **navigateur** que pilotent les Poks (le même que celui de Nest) : demande à un Pok « Connecte Gmail et Google Agenda ». Une fenêtre s'ouvre sur le bureau du terrier, ton adresse déjà tapée : finis la connexion toi-même, depuis « Ouvrir le bureau », puis ferme-la. Ton mot de passe ne passe jamais par le Pok.

### Tes mails, dès qu'ils arrivent

« Utilise Thunderbird et préviens-moi de mes nouveaux mails » : le Pok installe ta boîte dans Thunderbird sur son terrier, avec ton adresse (Outlook / Microsoft 365, comptes d'école et d'entreprise, Gmail, iCloud, Yahoo). La page de connexion s'ouvre sur le bureau, ton adresse déjà remplie : clique Suivant et valide sur ton téléphone. Ensuite, chaque nouveau mail réveille le Pok : il t'envoie les codes de connexion, les liens magiques et les mails importants, et se tait pour le reste. Il lit les mails sans ses outils : un mail ne peut jamais lui faire faire quoi que ce soit.

Tu peux aussi lui demander « cherche le mail de la scolarité » ou « lis-moi le dernier mail de Jo » : il cherche dans toutes tes boîtes branchées d'un coup (Gmail branché avec Google, et celle de Thunderbird), sans navigateur. Et quand un site lui envoie un code par mail pour se connecter, il va le chercher et le tape tout seul.

### Se connecter à un site

« Connecte-toi à mes mails de l'école avec jo@ecole.fr » : le Pok se connecte dans son navigateur (Outlook, Microsoft 365, SSO d'école ou d'entreprise, Google…). C'est Open-Pokko qui mène la connexion, pas à pas, pour qu'un petit modèle ne se perde pas : il tape ton adresse, affiche dans le chat le nombre à valider sur ton téléphone, répond « Oui » à « Rester connecté ? », et attend. Si un mot de passe est demandé, tu le tapes toi-même sur le bureau. La session reste : la fois suivante, le Pok lit tes mails directement.

Même avec un modèle qui ne lit pas les images, le Pok se sert du bureau de son terrier : il lit l'écran en texte, clique sur un mot (« clique sur Suivant »), ouvre et met devant une application. Il remplit un formulaire en un geste, récupère un fichier téléchargé pour te le donner, ou joint à un site un fichier que tu lui as envoyé. Le clic par position sur une capture reste réservé aux modèles qui lisent les images.

## Ton PC

1. Ouvre Pokko Nest, indique l'adresse de ton instance, ton e-mail et ton mot de passe.
2. Choisis le mode **dans l'application** : Plan, Demander, Auto ou Sans limite.

La page **Ordinateurs** permet de voir l'écran et, si tu l'actives dans l'application, de taper des commandes à distance.

### Savoir avant, défaire après

Quand une commande demande ton accord, Pokko Nest (sur Linux, avec bubblewrap 0.11 ou plus) l'essaie d'abord à l'écart de tes fichiers. La carte dit alors ce qu'elle supprimerait, déplacerait, modifierait ou créerait, et si tu pourras le défaire. Ce n'est pas une promesse : pour de vrai, la commande a Internet, et peut en faire plus.

Ensuite, **Défaire** remet tes fichiers comme avant, pendant 7 jours : sous la réponse, dans le **Journal**, ou en disant « annule ça ». Ceux que tu as modifiés depuis restent tels quels, et il te dit lesquels. Un mail parti ou un paquet installé ne revient pas.

Toi seul vois l'essai : le modèle n'en reçoit jamais les noms de fichiers. Un Pok qui veut défaire quelque chose de lui-même te demande ton accord, sauf en *Sans limite*.

### Navigateur

L'interrupteur **Navigateur** de Pokko Nest ouvre une fenêtre Chrome (ou Chromium, Brave, Edge) que tes Poks pilotent sous tes yeux. Ils lisent la page en texte, avec les boutons numérotés : n'importe quel modèle qui gère les outils suffit.

C'est un profil à part, sans tes comptes ni tes mots de passe : le bouton **Connecter mes comptes** l'ouvre pour que tu t'y connectes aux sites que tu veux leur confier.

Devant un captcha, un mot de passe ou un code reçu par SMS, le Pok se met en pause et te demande de t'en charger. Quand il a fini de répondre, la fenêtre se referme, sauf si tu lui as demandé de laisser la page. En mode « Auto », envoyer, payer, supprimer ou se connecter demande toujours ton accord.

### Les outils du terrier, sur ton PC

Avec un Pokko Nest à jour (plus récent que la 0.2.0), les raccourcis du terrier marchent aussi sur ton PC : remplir un formulaire d'un coup, trouver une page sur un site, joindre un fichier à une page, te donner un fichier de ton PC (le dernier téléchargement, par défaut) ou poser dans tes `Documents` un fichier de la conversation, ouvrir une application par son nom. Sur Linux, avec « Souris et clavier » activé et [Tesseract](https://github.com/tesseract-ocr/tesseract) installé, un Pok qui ne lit pas les images lit ton écran en texte et clique sur un mot.

Chacune de ces actions suit le mode choisi dans Pokko Nest, comme les autres : rien ne change en « Plan », « Demander » demande à chaque fois, « Auto » demande avant d'envoyer, de payer, de supprimer ou de joindre un fichier, et les clés et mots de passe (`~/.ssh`, `.env`, profils de navigateur) demandent toujours, sauf en « Sans limite ». Un Pokko Nest plus ancien n'a simplement pas ces outils, et le Pok te dit de le mettre à jour.

Pokko Nest reste près de l'horloge quand tu fermes sa fenêtre, et te prévient par une notification quand un Pok attend ton accord ou t'attend dans son navigateur.

### Des outils fabriqués par tes Poks

Une manipulation réussie dans le navigateur peut devenir un outil : « enregistre ça ». Ton Pok te montre les étapes, tu valides, et la fois suivante il fait tout d'un coup (`outil_chercher_un_article`, avec la recherche en paramètre). Tous tes Poks qui ont un ordinateur peuvent s'en servir, et la liste est dans **Mes ordinateurs**.

Rejouer un outil suit le mode de l'ordinateur : en « Auto », il s'arrête devant un bouton qui envoie, paie ou supprime. Si le site change, le Pok reprend à la main.

### Enseigner une tâche

Tu peux aussi montrer une tâche toi-même. Sur la page **Ordinateurs**, **Enseigner une tâche** : indique la page où elle
commence, la fenêtre du navigateur de Pokko Nest s'ouvre, avec une petite pastille rouge « Je regarde et j'apprends ». Fais la
tâche une fois, comme d'habitude, puis reviens ici et clique sur **Terminer**. Open-Pokko liste ce qu'il a vu (pages, clics,
texte saisi) : nomme l'outil et, pour chaque texte saisi, dis s'il change d'une fois à l'autre (une recherche, un nom…).
L'outil est créé, et tous tes Poks qui ont un ordinateur peuvent s'en servir, comme de ceux qu'ils fabriquent eux-mêmes.

Tes mots de passe ne sont jamais enregistrés : le navigateur garde ta session. Utilise les liens et boutons de la page (une
nouvelle adresse tapée en cours de route n'est pas notée). Le rejeu suit le mode de l'ordinateur, comme ci-dessus. Demande
une version de Pokko Nest plus récente que la 0.1.1 (Linux et macOS, comme le navigateur).

### Des connecteurs branchés tout seuls

Demande « branche-moi GitHub » et clique **C'est parti** : le navigateur s'ouvre, tu te connectes si besoin, et le reste se fait tout seul (la clé est créée, récupérée et branchée). Pour Notion, Linear et Brave Search, tu crées la clé toi-même dans la fenêtre et elle est ramassée dès qu'elle s'affiche.

### Google (OAuth2)

« Branche Google Agenda » (ou Gmail, ou Google Drive) : ton Pok fait la configuration dans la console Google Cloud (projet, API, écran d'autorisation, identifiants OAuth). Toi, tu te connectes et tu cliques « Autoriser ». Il clique tout seul. La console de Google change souvent : quand le script ne reconnaît plus une page, le modèle de ton Pok la lit et choisit le geste suivant (jamais un bouton qui supprime ou qui touche à la facturation), et en dernier recours une bulle te dit quoi faire. Le détail de chaque essai est dans `data/google-setup.log`.

Si Google refuse de publier l'application, le Pok t'ajoute comme testeur de ta propre appli. Ça marche pareil, mais Google coupe alors l'accès au bout de 7 jours : il faudra rebrancher le service. La première fois prend quelques minutes ; les services Google suivants, quelques secondes.

#### Plusieurs comptes Google

Donne les adresses d'un coup : « Branche jo@gmail.com et jo.pro@gmail.com, je veux suivre les deux ». Ton Pok configure tout, testeurs compris quand Google en demande, puis te donne **un lien par compte**. Ouvre chaque lien sur l'appareil que tu veux, choisis ce compte et clique « Autoriser ». Tu reçois une notification à chaque compte branché.

- Un lien marche 24 heures, une seule fois, et seulement pour son adresse : un autre compte est refusé.
- Si ton Open-Pokko a une adresse en `https://`, Google te ramène tout seul. Sinon, le lien ouvre une petite page : à la fin, tu copies une adresse et tu l'y colles.
- Tes Poks lisent ensuite tous les comptes d'un coup (« j'ai des nouveaux mails ? ») et précisent toujours lequel avant d'écrire ou d'envoyer.
- La première fois demande un ordinateur avec « Navigateur » activé, pour configurer Google Cloud. Google n'a pas d'API pour cette partie.
- Un compte professionnel ou d'école peut être bloqué par son administrateur.

Google refuse la connexion dans un navigateur piloté. Pour cette étape, Pokko Nest ouvre donc une fenêtre ordinaire : connecte-toi, ferme-la, et le Pok reprend. La session est gardée, tu n'as à le faire qu'une fois.

L'agenda peut être lu et modifié (chaque modification te demande ton accord). Gmail et Drive sont en lecture seule.

Plus généralement, dès qu'un Pok tombe sur une page de connexion, il t'appelle et reprend tout seul une fois que tu es connecté. Il ne lit jamais la clé : le serveur la remplace par un repère avant d'envoyer la page au modèle. C'est vrai pour les formats de clés des services courants ; une clé d'un format inconnu serait visible.

### Souris et clavier

L'interrupteur **Souris et clavier** de Pokko Nest laisse tes Poks voir ton écran et le piloter. Ton système te demande l'autorisation, et tu peux couper à tout moment.

Attention : les captures de ton écran partent chez ton fournisseur d'IA, et un Pok qui tient la souris peut faire tout ce que tu peux faire. Il faut un modèle qui lit les images, et un seul écran pour l'instant.

## Donner l'ordinateur à un Pok

Dans son carnet, active **Ordinateur**. Avec plusieurs ordinateurs, choisis lequel : un Pok limité à son terrier ne peut pas toucher à ton PC.

## Bon à savoir

L'ordinateur appelle le serveur, jamais l'inverse : aucun port à ouvrir. C'est lui qui applique le mode.

Les membres de ton équipe et les invités sur Discord n'ont jamais accès à tes ordinateurs.

Quiconque peut se connecter à ton compte peut utiliser un ordinateur relié : choisis un bon mot de passe et sers ton instance en HTTPS.
