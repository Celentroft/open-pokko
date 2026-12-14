# The Shop

[Français](fr/shop.md)

Poks made by others, installed in one click (**Shop** page). The catalog is the `open-pokko/shop` repository (a list and `.pok` files). To suggest a Pok, open a pull request there: it is reviewed before it goes in.

Every Pok in the catalog exists in English and in French: you get the one in your language.

## Why it's safe

A Pok from the Shop is only text: a name, a look, instructions, suggested missions. It can't bring any code. Then:

1. **Fingerprint.** The downloaded file must have exactly the fingerprint (sha256) listed in the catalog, or it is refused. The catalog can't point to another site.
2. **Only the useful text is kept.** Even if a file asks for the browser, your computer, memories or messages, none of it is taken.
3. **Text check.** Hidden instructions (invisible characters), “ignore your instructions”, requests to send passwords, disguised code: the Pok is **refused** and you see why. Links, money, deletion and sending messages raise a warning to read.
4. **Preview.** Before installing, you read its instructions and its missions. Missions only start if you tick them.
5. **Careful mode.** It arrives without your connectors, without the internet and without access to your other Poks, even if it tries to call those tools. You switch it off in its card (“Careful mode”) once you trust it. Poks received as a `.pok` file are careful too.
6. **Reviewed.** The “Reviewed” badge means a human from the team has read it.

The check catches the classic traps, not everything: that's why careful mode exists.

## Without GitHub

The app ships with a copy of the official catalog, used when GitHub doesn't answer. To update it: `node scripts/shop-snapshot.mjs ../../shop` in `web/`.

## Another catalog

`POKKO_SHOP_URL` changes the catalog address (an `index.json`), for a catalog internal to your team for example.
