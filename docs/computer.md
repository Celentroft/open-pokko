# Un ordinateur pour tes Poks

Deux façons d'en donner un.

| | Le terrier (Pokko Burrow) | Ton PC (Pokko Nest) |
|---|---|---|
| Où | un conteneur sur un serveur | ta machine |
| Terminal et fichiers | oui | oui |
| Voir l'écran, cliquer, taper | oui | si tu actives « Souris et clavier » |
| Mode par défaut | Sans limite | Demander |
| Marche quand ton PC est éteint | oui | non |

## Le terrier

```bash
git clone https://github.com/open-pokko/burrow.git
cd burrow
./burrow new pip http://localhost:3000
```

Dans l'onglet **Ordis**, « Ouvrir le bureau » montre l'écran en direct. Tu peux y cliquer et taper pour prendre la main.

Pour que le Pok voie l'écran, choisis un modèle qui lit les images.

## Ton PC

1. Ouvre Pokko Nest, indique l'adresse de ton instance, ton e-mail et ton mot de passe.
2. Choisis le mode **dans l'application** : Plan, Demander, Auto ou Sans limite.

L'onglet **Ordis** permet de voir l'écran et, si tu l'actives dans l'application, de taper des commandes à distance.

### Souris et clavier

L'interrupteur **Souris et clavier** de Pokko Nest laisse tes Poks voir ton écran et le piloter. Ton système te demande l'autorisation, et tu peux couper à tout moment.

Attention : les captures de ton écran partent chez ton fournisseur d'IA, et un Pok qui tient la souris peut faire tout ce que tu peux faire. Il faut un modèle qui lit les images, et un seul écran pour l'instant.

## Donner l'ordinateur à un Pok

Dans son carnet, active **Ordinateur**. Avec plusieurs ordinateurs, choisis lequel : un Pok limité à son terrier ne peut pas toucher à ton PC.

## Bon à savoir

L'ordinateur appelle le serveur, jamais l'inverse : aucun port à ouvrir. C'est lui qui applique le mode.

Les membres de ton équipe et les invités sur Discord n'ont jamais accès à tes ordinateurs.

Quiconque peut se connecter à ton compte peut utiliser un ordinateur relié : choisis un bon mot de passe et sers ton instance en HTTPS.
