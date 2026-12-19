# Le format .pokapp

[English](../pokapp.md)

Un `.pokapp` contient une [mini-app](mini-apps.md). N’importe qui peut écrire ou lire ce format.

## Le fichier

Du JSON en UTF-8, compressé avec gzip. Au plus 2 Mo compressé, 8 Mo une fois ouvert.

| Champ | Ce que c’est |
|---|---|
| `format` | `"pokapp"` |
| `version` | `1`. Un nombre plus grand demande un Open-Pokko plus récent |
| `id` | lettres minuscules, chiffres et tirets, 61 au plus. Reste le même d’une version à l’autre : c’est ce qui permet de reconnaître l’app |
| `release` | un nombre entier à partir de 1, qui monte à chaque version |
| `name` | de 1 à 40 caractères |
| `icon` | une émoji, ou une couleur et un tracé SVG dans un carré de 24 : `#F97316 M4 9h2v6H4z` |
| `description`, `author` | au plus 400 et 40 caractères. Peuvent être vides |
| `lang` | la langue de `name` et `description` : `en`, `fr`… |
| `translations` | facultatif : `{ "fr": { "name", "description" } }` |
| `html` | toute l’app en une page, 200 000 caractères au plus |
| `data` | facultatif : ce que la personne a écrit dans l’app, comme le range `localStorage` (du texte seulement, 500 clés de 200 caractères au plus, 1 Mo en tout). Absent, sauf si on le demande |

Les textes tiennent sur une ligne, sans `<`, `>` ni caractère invisible. Un champ manquant, faux ou inconnu : le fichier est refusé.

Le nom de l’auteur est ce que dit le fichier. Rien ne le prouve.

## Le catalogue

[open-pokko/mini-apps](https://github.com/open-pokko/mini-apps) publie un `catalog.json`, avec les fichiers à côté :

```json
{ "signed": "{\"format\":\"pokapp-catalog\",…}", "signatures": [{ "key": "…", "sig": "…" }] }
```

`signed` est le catalogue en texte, exactement comme il a été signé. `sig` est sa signature Ed25519 en base64, faite sur `pokapp-catalog`, un retour à la ligne, puis ce texte. `key` est un petit nom de la clé et ne prouve rien.

Dans `signed` :

| Champ | Ce que c’est |
|---|---|
| `format`, `version` | `"pokapp-catalog"`, `1` |
| `issued`, `expires` | quand il a été fait, et quand ne plus s’y fier (en millisecondes) |
| `apps` | pour chaque app : les champs de son fichier sauf `html` et `data`, plus `category`, `changes`, `file`, `sha256`, `bytes`, `reviewed` et `shots` (les captures : `file`, `sha256` et `lang` ; claire puis sombre pour chaque langue) |
| `withdrawn` | les apps dangereuses : `id`, `release` (celle-là et toutes celles d’avant), `reason`, `translations` |

Un `file` est toujours un chemin à côté du catalogue, dans un dossier au plus, jamais une adresse.

## Ce qu’Open-Pokko vérifie

Dans cet ordre, et il s’arrête au premier doute :

1. la **signature**, par une clé qu’il connaît (`web/lib/server/catalog-keys.json`) ;
2. la **date** : pas périmé, et jamais plus ancien que le dernier catalogue reçu ;
3. l’**empreinte** et la taille du fichier ;
4. le **contenu** : tous les champs ci-dessus, puis la même app et la même version qu’annoncé ;
5. le **code** : caractères cachés, adresses, code illisible ou enfoui, faux écrans de connexion.

Une redirection est refusée aussi. Si le catalogue est injoignable, le dernier vérifié s’affiche, et le dit. Un Open-Pokko tout neuf n’a encore vu aucun catalogue : d’ici là, seul `expires` le protège d’un ancien.

**Changer de clé.** L’app connaît plusieurs clés, et un catalogue peut porter plusieurs signatures. Pendant un temps, il est signé par l’ancienne et la nouvelle : personne n’est coupé. Les étapes sont dans le [guide des mainteneurs](https://github.com/open-pokko/mini-apps/blob/main/docs/maintaining.md#the-key).
