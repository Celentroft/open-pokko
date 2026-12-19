# On your phone

[Français](fr/phone.md)

Open-Pokko installs on a phone like any other app: its icon, its own window, notifications even when it is closed, and a way to share things with a Pok from other apps.

Everything starts in **Settings → Phone** (or **Put it on my phone** in the profile menu).

## 1. A secure address

Phones only install a web app, and only receive its notifications, through an address in `https`. Two ways to get one:

### With Tailscale (no domain, nothing on the Internet)

1. Start the Tailscale container that ships with Open-Pokko: put `COMPOSE_PROFILES=tailscale` in `.env`, then `docker compose up -d`.
2. In **Settings → Phone**, connect it to your Tailscale account, then click **Turn on**.

You get an address such as `https://pokko.your-network.ts.net`. Good to know:

- Only devices your Tailscale rules let in can open it. Open-Pokko never turns on Funnel, so it isn't published on the Internet.
- The **name** of the address does appear in the public certificate log, like every `https` certificate.
- Only the app is reachable: the container's internal proxy port is blocked before the device opens.
- If Tailscale says HTTPS is off, turn on **HTTPS Certificates** in its [DNS page](https://login.tailscale.com/admin/dns).
- **Turn off** closes everything again. Leaving Tailscale does too.

If you use several Compose profiles, separate them with commas: `COMPOSE_PROFILES=tailscale,burrows`.

### With your own domain

Put Open-Pokko behind an HTTPS reverse proxy ([how](installation.md#exposing-it-on-a-network)) and set `POKKO_PUBLIC_URL=https://pokko.example.com` in `.env`, so that Open-Pokko shows that address.

## 2. Install the app

Scan the code shown in **Settings → Phone**. With a Tailscale address, install the Tailscale app on the phone first and sign in with the same account.

| | |
|---|---|
| **iPhone, iPad** | In Safari: Share → **Add to Home Screen** |
| **Android** | In Chrome: **Install app** |

Open it from its icon, sign in, then turn on notifications in **Settings → Notifications**. On an iPhone they only work from the icon, not from Safari.

## 3. Share to a Pok

### Android

Nothing to set up. In any app: **Share → Open-Pokko**, choose a Pok, add a word if you like, and send. Links, text, pictures, PDFs and documents, up to 4 files of 8 MB. What you share stays on the phone until you send it.

### iPhone

Apple doesn't let web apps appear in the Share menu, so a shortcut does the job:

1. In **Settings → Phone**, choose iPhone, then **Set up my shortcut**. Pick a Pok: you get a secret address.
2. In the **Shortcuts** app, create a shortcut, tap ⓘ and turn on **Show in Share Sheet**.
3. Add **Get Contents of URL**, paste the address, method **POST**, request body **Form**.
4. Add two fields: a **Text** named `text` and a **File** named `file`. In both, put **Shortcut Input**.

Then: Share → your shortcut. The Pok answers with a notification, and in its conversation.

- Keep the address to yourself: whoever knows it can put that Pok to work. You can change it or pause it at any time in **Connectors → Triggers**.
- Photos must be JPEG or PNG. If the Pok says a photo is in HEIC format: iPhone Settings → Camera → Formats → **Most Compatible**.
