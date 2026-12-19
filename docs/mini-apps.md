# Mini-apps

[Français](fr/mini-apps.md)

“Make me an app to track my workouts.” A Pok makes it, you keep it, and you find it on your computer and your phone with everything you wrote in it.

## Make one, keep it

1. Ask any Pok in its conversation, or open **Mini-apps** in the menu: pick an idea, or click **Make a mini-app**.
2. The page arrives in the chat. Try it. As long as you haven't kept it, what you write in it is erased when you close it.
3. Click **Keep**. It joins your mini-apps, and starts remembering.

Change its name and icon from its **⋯** menu. It is yours, not the Pok's: deleting the Pok or clearing the conversation doesn't touch it.

## Change it by talking

Click **Edit** in the app, or ask in any conversation: “add a weekly chart to my Workouts app”. The Pok reads the code, rewrites it and checks it. If the new version can't be read or drops a piece, nothing is replaced.

Your data stays. If you don't like the result: **⋯ → Versions**, and go back. You choose whether the data from that time comes back too. Going back adds a version, so you can always change your mind. The last 10 are kept.

A model with a small context window may refuse a long app: pick a bigger one for that Pok.

## On your phone

[Install Open-Pokko](phone.md), then open **Mini-apps**. The app takes the whole screen, and the arrow at the top left brings you back.

## Your data

Everything is saved on your server, in Open-Pokko's database, and is part of the daily backup. Each app holds up to 1 MB, and you can keep 60 apps. A `.pok` file doesn't contain your mini-apps.

**The server doesn't answer?** The app says so, keeps what you wrote on this device and tries again by itself, even if you closed the tab in between: it is sent the next time you open Open-Pokko.

**Two devices at once?** An app stores its data in named drawers:

- different drawers changed on each side: both are kept;
- the same drawer changed on both sides: Open-Pokko asks you which one to keep. Many apps put everything in a single drawer, so the question can come up even when you wrote two different things.

When another device has written something, the open app reloads with the new data. If you are typing, or if it has just reloaded, it waits and shows **Refresh**.

## What an app can't do

A Pok may have read a booby-trapped website before writing a page. So Open-Pokko treats the code of every page as hostile, kept or not:

1. **A closed frame.** The page has no access to Open-Pokko, to your account, or to your other apps. It can't open a window.
2. **No Internet.** The server's headers forbid every request: images, fonts, scripts, forms, redirections.
3. **Locks on what browsers let through**: WebRTC, early connections (`preconnect`, `dns-prefetch`), frames inside the frame.

A kept app can ask Open-Pokko for only one thing: save its own data, within the size limit and not too often. An app that runs wild is stopped.

### Known limits

- Kept apps need a recent browser: Chrome or Edge 83, Safari 26, Firefox 148. Older ones show a message instead of opening them.
- In a Chrome that doesn't know `Connection-Allowlist` yet, an app that tries to leave for another site is stopped, but the name of that site may have been looked up, and a connection opened, just before.
- An app that only saves as it closes keeps its data when you leave its page with the arrow. If you close the browser tab itself, or go to another site, that last save can be lost.
- In Safari and Firefox, an app stuck in an endless loop can freeze the tab. Reload it: Open-Pokko asks before starting that app again.

The tests that try to break out are in [`web/tests/e2e/cage.mjs`](../web/tests/e2e/cage.mjs). Found a way out? [Report it privately](https://github.com/open-pokko/.github/blob/main/SECURITY.md).
