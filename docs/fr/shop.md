# Le Shop

[English](../shop.md)

Des Poks faits par d'autres, à installer en un clic (page **Shop**). Le catalogue est le dépôt `open-pokko/shop` (une liste, des fichiers `.pok`). Pour proposer un Pok : une pull request sur ce dépôt, relue avant d'entrer.

## Pourquoi on ne risque rien

Un Pok du Shop n'est que du texte : un nom, un aspect, des instructions, des missions suggérées. Il ne peut pas apporter de code. Ensuite :

1. **Empreinte.** Le fichier téléchargé doit avoir exactement l'empreinte (sha256) du catalogue, sinon refus. Le catalogue ne peut pas renvoyer vers un autre site.
2. **Seul le texte utile est gardé.** Même si un fichier réclame le navigateur, ton ordinateur, des souvenirs ou des messages, rien de tout ça n'est repris.
3. **Contrôle des textes.** Instructions cachées (caractères invisibles), « ignore tes instructions », demande d'envoyer des mots de passe, code déguisé : le Pok est **refusé**, tu vois pourquoi. Les liens, l'argent, la suppression, l'envoi de messages donnent une alerte à lire.
4. **Aperçu.** Avant d'installer tu lis ses instructions et ses missions. Les missions ne démarrent que si tu les coches.
5. **Mode prudent.** Il arrive sans tes connecteurs, sans Internet, sans accès à tes autres Poks, même s'il essaie d'appeler ces outils. Tu le lui retires dans sa fiche (« Mode prudent ») quand tu lui fais confiance. Les Poks reçus d'un fichier `.pok` sont aussi prudents.
6. **Relu.** Le badge « Relu » dit qu'un humain de l'équipe l'a lu.

Le contrôle attrape les pièges classiques, pas tout : c'est pour ça que le mode prudent existe.

## Sans GitHub

L'app embarque une copie du catalogue officiel, utilisée quand GitHub ne répond pas. Pour la mettre à jour : `node scripts/shop-snapshot.mjs ../../shop` dans `web/`.

## Autre catalogue

`POKKO_SHOP_URL` change l'adresse du catalogue (un `index.json`), par exemple pour un catalogue interne à ton équipe.
