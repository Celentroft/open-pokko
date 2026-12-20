# Sur ton téléphone

[English](../phone.md)

Open-Pokko s’installe sur un téléphone comme une app : son icône, sa propre fenêtre, des notifications même quand il est fermé, et de quoi partager vers un Pok depuis les autres apps.

Tout commence dans **Réglages → Téléphone** (ou **Mettre sur mon téléphone** dans le menu du profil).

## 1. Une adresse sécurisée

Un téléphone n’installe une app web, et ne reçoit ses notifications, que par une adresse en `https`. Deux façons d’en avoir une :

### Avec Tailscale (sans nom de domaine, rien sur Internet)

1. Lance le conteneur Tailscale livré avec Open-Pokko : mets `COMPOSE_PROFILES=tailscale` dans `.env`, puis `docker compose up -d`.
2. Dans **Réglages → Téléphone**, relie-le à ton compte Tailscale, puis clique sur **Activer**.

Tu obtiens une adresse comme `https://pokko.ton-reseau.ts.net`. Bon à savoir :

- Seuls les appareils que tes règles Tailscale laissent entrer peuvent l’ouvrir. Open-Pokko n’active jamais Funnel : elle n’est pas publiée sur Internet.
- Le **nom** de l’adresse, lui, figure dans le registre public des certificats, comme tout certificat `https`.
- Seule l’app est joignable : le port du proxy interne du conteneur est bouché avant l’ouverture.
- Si Tailscale dit que le HTTPS est coupé, active **HTTPS Certificates** dans sa [page DNS](https://login.tailscale.com/admin/dns).
- **Couper l’accès** referme tout. Quitter Tailscale aussi.

Avec plusieurs profils Compose, sépare-les par des virgules : `COMPOSE_PROFILES=tailscale,burrows`.

### Avec ton nom de domaine

Place Open-Pokko derrière un proxy HTTPS ([comment faire](installation.md#exposer-sur-un-réseau)) et mets `POKKO_PUBLIC_URL=https://pokko.exemple.fr` dans `.env`, pour qu’Open-Pokko affiche cette adresse.

## 2. Installer l’app

Scanne le code de **Réglages → Téléphone**. Avec une adresse Tailscale, installe d’abord l’app Tailscale sur le téléphone et connecte-toi avec le même compte.

| | |
|---|---|
| **iPhone, iPad** | Dans Safari : Partager → **Sur l’écran d’accueil** |
| **Android** | Dans Chrome : **Installer l’application** |

Ouvre-la depuis son icône, connecte-toi, puis active les notifications dans **Réglages → Notifications**. Sur iPhone, elles ne marchent que depuis l’icône, pas depuis Safari.

## 3. Partager vers un Pok

### Android

Rien à régler. Dans n’importe quelle app : **Partager → Open-Pokko**, choisis un Pok, ajoute un mot si tu veux, et envoie. Liens, textes, images, PDF et documents, jusqu’à 4 fichiers de 8 Mo. Ce que tu partages reste sur le téléphone tant que tu ne l’as pas envoyé.

### iPhone

Apple ne laisse pas une app web apparaître dans le menu Partager : un raccourci s’en charge. Sur ton iPhone, ouvre **Réglages → Téléphone → Partager vers un Pok** :

1. **Choisis qui reçoit.** Ton adresse secrète est créée.
2. **Copie l’adresse secrète.**
3. **Ouvre Raccourcis.** L’écran donne les quelques étapes pour créer le raccourci, une seule fois, et les champs à remplir.

Ensuite, dans n’importe quelle app : **Partager → Pokko**. Le raccourci dit ce qui est arrivé (« Bien reçu : 2 photos. Lune s’en occupe. »), et le Pok répond par une notification et dans sa conversation.

**Tester** vérifie que l’adresse répond, puis attend ton premier partage et te dit quand il arrive, ou pourquoi il a été refusé.

Ce que tu peux partager : un lien, un texte, des images, des PDF et des documents, jusqu’à 4 fichiers de 8 Mo, et 30 partages par heure.

| Le raccourci dit | Que faire |
|---|---|
| Rien, ou une erreur de réseau | Ouvre l’app Tailscale et vérifie qu’elle est connectée. Sans Tailscale, vérifie que tu es sur le bon réseau. |
| Cette adresse ne marche plus | Elle a été remplacée. Copie la nouvelle dans le raccourci. |
| Trop de données | 4 fichiers de 8 Mo au maximum. Partage moins de photos, ou un document plus court. |
| Une photo HEIC est illisible | Réglages de l’iPhone → Appareil photo → Formats → **Le plus compatible**. Les nouvelles photos seront en JPEG. |

Bon à savoir :

- **Prends une adresse en `https`.** L’iPhone est strict avec le simple `http`, et ton adresse secrète circulerait en clair. Sur le réseau de la maison, iOS demande aussi la permission de joindre les appareils locaux ; par Tailscale, non.
- **Garde l’adresse pour toi** : qui la connaît peut envoyer des choses à ce Pok. **Changer d’adresse** la remplace d’une touche, et l’ancienne ne marche plus tout de suite, même pour les partages qui attendaient encore.
- L’adresse secrète fait partie du lien : ton propre proxy peut donc l’écrire dans son journal d’accès. Retires-en `/api/hook/` si d’autres personnes peuvent le lire.
- **Ce que tu partages est une information, pas un ordre.** Une page qui dit « rappelle-moi de… » ne fait pas agir ton Pok. Mais un Pok dont les outils ne te demandent rien peut toujours se laisser tromper par ce qu’il lit : pour le partage, choisis un Pok qui demande avant d’agir.
- Un raccourci créé avant cet écran continue de marcher.

### Avec Telegram, sur n’importe quel téléphone

Un Pok qui a son [bot Telegram](telegram.md) reçoit déjà ce que tu partages, sans rien d’autre à installer : **Partager → Telegram → ton bot**. Liens, textes, photos, PDF et documents jusqu’à 8 Mo. La réponse revient dans Telegram.

Deux différences : chaque photo d’un lot a sa propre réponse, et un texte partagé est lu comme si tu l’avais écrit toi-même.
