# Voix

Parler à un Pok au micro, et l'entendre répondre. Gratuit, sur ta machine, rien ne part chez un tiers.

La voix est un service à part, **Pokko Chirp** (`open-pokko/chirp`) : il lit les textes (Kokoro et Piper, voix françaises naturelles) et transcrit ta voix (Whisper). Open-Pokko n'embarque rien de tout ça, donc rien ne pèse tant que tu ne l'actives pas.

| | |
|---|---|
| Au repos | rien : les modèles se déchargent après 5 minutes sans demande |
| En marche | environ 250 Mo de mémoire vive, sans carte graphique |
| Image Docker | environ 870 Mo (les modèles se téléchargent à la première utilisation) |

## Brancher

1. Lance Chirp (`docker compose up -d` dans son dépôt, port 8000).
2. Dans Open-Pokko : Réglages → **Voix**, colle l'adresse (ex. `http://127.0.0.1:8000/v1`) et, si tu en as mis un, le jeton. Open-Pokko vérifie que ça répond.

## Utiliser

- Le bouton **micro** dans la barre de message : parle, il s'arrête tout seul après un silence, ton message part transcrit.
- Le bouton **haut-parleur** : le Pok lit ses réponses. Si tu lui as parlé à voix haute, il répond toujours à voix haute.
- Chaque Pok a **sa voix** (réglable dans sa fiche, avec « Écouter »). Sans choix, elle est tirée de son nom.

Le micro demande une page sécurisée (`https://` ou `localhost`), comme tout navigateur. Sans Chirp, la lecture retombe sur la voix du navigateur.

Le texte lu est nettoyé : pas de code, pas d'adresses, pas de mise en forme lue à voix haute.
