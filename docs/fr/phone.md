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

Apple ne laisse pas une app web apparaître dans le menu Partager : un raccourci s’en charge.

1. Dans **Réglages → Téléphone**, choisis iPhone, puis **Préparer mon raccourci**. Choisis un Pok : tu reçois une adresse secrète.
2. Dans l’app **Raccourcis**, crée un raccourci, touche ⓘ et active **Afficher dans la feuille de partage**.
3. Ajoute **Obtenir le contenu de l’URL**, colle l’adresse, méthode **POST**, corps **Formulaire**.
4. Ajoute deux champs : un **Texte** nommé `texte` et un **Fichier** nommé `fichier`. Dans les deux, mets **Entrée de raccourci**.

Ensuite : Partager → ton raccourci. Le Pok répond par une notification, et dans sa conversation.

- Garde l’adresse pour toi : qui la connaît peut faire travailler ce Pok. Tu peux la changer ou la mettre en pause dans **Connecteurs → Déclencheurs**.
- Les photos doivent être en JPEG ou PNG. Si le Pok parle d’une photo HEIC : Réglages de l’iPhone → Appareil photo → Formats → **Le plus compatible**.
