# Voix

[English](../voice.md)

Parler à un Pok au micro, et l'entendre répondre. Gratuit, sur ta machine, rien ne part chez un tiers.

La voix est un service à part, **Pokko Chirp** (`open-pokko/chirp`) : il lit les textes (Kokoro et Piper, voix françaises et anglaises naturelles) et transcrit ta voix (Whisper). Open-Pokko n'embarque rien de tout ça, donc rien ne pèse tant que tu ne l'actives pas.

| | |
|---|---|
| Au repos | rien : les modèles se déchargent après 5 minutes sans demande |
| En marche | jusqu'à 2,6 Go de mémoire vive quand les Poks parlent et t'écoutent avec plusieurs voix, sans carte graphique |
| À télécharger | environ 1 Go : 235 Mo d'image (870 Mo sur le disque) et 750 Mo de modèles |

## Brancher

**En un clic** : ouvre [La maison](installation.md#la-maison-des-poks), puis **Installer la voix**. Le jeton est fabriqué, rangé et branché pour toi.

**À la main** :

1. Lance Chirp (`docker compose up -d` dans son dépôt, port 8000).
2. Dans Open-Pokko : Réglages → **Voix**, colle l'adresse (ex. `http://127.0.0.1:8000/v1`) et, si tu en as mis un, le jeton. Open-Pokko vérifie que ça répond.

## Utiliser

- Le bouton **micro** dans la barre de message : parle, il s'arrête tout seul après un silence, ton message part transcrit.
- **Lire les réponses à voix haute**, dans le menu **…** du chat : le Pok lit ses réponses. Si tu lui as parlé à voix haute, il répond toujours à voix haute.
- Chaque Pok a **sa voix** (réglable dans sa fiche, avec « Écouter »). Sans choix, elle est tirée de son nom.

Le micro demande une page sécurisée (`https://` ou `localhost`), comme tout navigateur. Sans Chirp, la lecture retombe sur la voix du navigateur.

Le texte lu est nettoyé : pas de code, pas d'adresses, pas de mise en forme lue à voix haute.

## Reconnaissance vocale dans le cloud (Groq, OpenAI)

Pas de Chirp ? Réglages → **Voix** → *Reconnaissance vocale dans le cloud* : choisis **Groq** (`whisper-large-v3-turbo`) ou **OpenAI** (`whisper-1`), colle ta clé API et branche. Open-Pokko vérifie la clé et que le modèle existe. Il transcrit alors ce que tu **dictes** avec le micro. Ton audio part chez ce service ; la **phrase de réveil** et l'écoute mains libres restent sur ton propre Chirp (rien n'est envoyé dans le cloud sans que tu appuies sur le micro).

## Mains libres (« Hey Akali »)

1. Sur la fiche d'un Pok, active **Répondre à son nom**. La phrase proposée est « Hey » suivi de son nom ; tu peux la changer.
2. Clique sur **l'oreille**, en bas à gauche, pour allumer les mains libres.
3. Dis « Hey Akali, quel temps fait-il dans le Var ? ». Akali apparaît en grand et t'écoute, affiche ce qu'il a compris, puis tu arrives dans son chat où il travaille et répond à voix haute. Si tu dis seulement « Hey Akali », tu as 8 secondes pour poser ta question. Échap ou un clic annule.

Dans **Pokko Nest**, la fenêtre revient au premier plan à l'appel (sous Wayland, le Nest passe par XWayland pour ça). Un navigateur ne permet pas à une page de le faire.

### La conversation

Après l'appel, tu restes en **conversation vocale** avec ce Pok : parle sans redire son nom, il répond à voix haute puis t'écoute de nouveau. Une barre en haut indique où il en est (à toi, il transcrit, il réfléchit, il parle), avec **Couper** pour l'interrompre et **Terminer**. Tu peux aussi dire « stop », « c'est bon Akali » ou « au revoir », appuyer sur Échap, ou quitter son chat. Appeler un autre Pok change d'interlocuteur.

Tu as le droit d'hésiter : il attend 2 secondes de silence, et si ta phrase reste en suspens (« je voudrais la… », « et euh »), il la garde jusqu'à 5 secondes pour y ajouter la suite.

Il n'y a pas de limite de temps : tant que la conversation est ouverte, **tout ce qui est dit à portée du micro lui est envoyé**. Termine-la quand tu parles à quelqu'un d'autre.

C'est éteint tant que tu ne l'allumes pas. Allumé, le navigateur écoute en continu, mais seuls les passages où quelqu'un parle sont transcrits, par ton serveur de voix. Hors conversation, rien n'est envoyé à un Pok sans la phrase de réveil. Il faut que la page reste ouverte.

Chaque phrase entendue dans la pièce est transcrite pour y chercher la phrase de réveil : dans un endroit bruyant (télé, discussion), le processeur travaille souvent.
