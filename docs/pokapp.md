# The .pokapp format

[Français](fr/pokapp.md)

A `.pokapp` holds one [mini-app](mini-apps.md). Anyone may write or read this format.

## The file

JSON in UTF-8, compressed with gzip. At most 2 MB compressed, 8 MB once open.

| Field | What it is |
|---|---|
| `format` | `"pokapp"` |
| `version` | `1`. A higher number asks for a newer Open-Pokko |
| `id` | lowercase letters, digits and dashes, 61 at most. Stays the same from one version to the next: that's how the app is recognized |
| `release` | a whole number from 1, that goes up with each version |
| `name` | 1 to 40 characters |
| `icon` | one emoji, or a color and an SVG path in a square of 24: `#F97316 M4 9h2v6H4z` |
| `description`, `author` | at most 400 and 40 characters. May be empty |
| `lang` | the language of `name` and `description`: `en`, `fr`… |
| `translations` | optional: `{ "fr": { "name", "description" } }` |
| `html` | the whole app in one page, 200,000 characters at most |
| `data` | optional: what the person wrote in the app, as `localStorage` holds it (text only, 500 keys of 200 characters at most, 1 MB in all). Absent unless asked for |

Texts are on one line, without `<`, `>` or invisible characters. A missing, wrong or unknown field: the file is refused.

The author's name is whatever the file says. Nothing proves it.

## The catalog

[open-pokko/mini-apps](https://github.com/open-pokko/mini-apps) publishes a `catalog.json`, with the files next to it:

```json
{ "signed": "{\"format\":\"pokapp-catalog\",…}", "signatures": [{ "key": "…", "sig": "…" }] }
```

`signed` is the catalog as text, exactly as it was signed. `sig` is its Ed25519 signature in base64, made over `pokapp-catalog`, a line break, then that text. `key` is a short name for the key and proves nothing.

Inside `signed`:

| Field | What it is |
|---|---|
| `format`, `version` | `"pokapp-catalog"`, `1` |
| `issued`, `expires` | when it was made, and when to stop trusting it (milliseconds) |
| `apps` | for each app: the fields of its file except `html` and `data`, plus `category`, `changes`, `file`, `sha256`, `bytes`, `reviewed` and `shots` (the screenshots: `file`, `sha256` and `lang`; light then dark for each language) |
| `withdrawn` | dangerous apps: `id`, `release` (that one and all before it), `reason`, `translations` |

A `file` is always a path next to the catalog, in one folder at most, never an address.

## What Open-Pokko checks

In this order, and it stops at the first doubt:

1. the **signature**, by a key it knows (`web/lib/server/catalog-keys.json`);
2. the **date**: not expired, and never older than the last catalog it received;
3. the **fingerprint** and the size of the file;
4. the **content**: every field above, then the same app and version as announced;
5. the **code**: hidden characters, addresses, unreadable or buried code, fake sign-in screens.

A redirection is refused too. If the catalog can't be reached, the last verified one is shown, and says so. A brand new Open-Pokko has never seen a catalog: until then, only `expires` protects it from an old one.

**Changing the key.** The app knows several keys, and a catalog can carry several signatures. For a while, it is signed by the old and the new: nobody is cut off. The steps are in the [maintainers' guide](https://github.com/open-pokko/mini-apps/blob/main/docs/maintaining.md#the-key).
