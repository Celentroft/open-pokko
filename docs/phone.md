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

Apple doesn't let web apps appear in the Share menu, so a shortcut does the job. On your iPhone, open **Settings → Phone → Share to a Pok**:

1. **Choose who receives.** This creates your secret address.
2. **Copy the secret address.**
3. **Open Shortcuts.** The screen gives the few steps to create the shortcut, once, and the fields to fill in.

Then, in any app: **Share → Pokko**. The shortcut says what was received (“Got it: 2 photos. Lune is on it.”), and the Pok answers with a notification and in its conversation.

**Test** checks that the address answers, then waits for your first share and tells you when it arrives, or why it was refused.

What you can share: a link, text, pictures, PDFs and documents, up to 4 files of 8 MB, and 30 shares per hour.

| The shortcut says | What to do |
|---|---|
| Nothing, or a network error | Open the Tailscale app and check that it's connected. Without Tailscale, check that you're on the right network. |
| The address no longer works | It was replaced. Copy the new one into the shortcut. |
| Too much data | 4 files of 8 MB at most. Share fewer photos, or a shorter document. |
| A HEIC photo can't be read | iPhone Settings → Camera → Formats → **Most Compatible**. New photos will be JPEG. |

Good to know:

- **Use an `https` address.** iPhones are strict about plain `http`, and your secret address would travel unencrypted. On the home network, iOS also asks for permission to reach local devices; through Tailscale it doesn't.
- **Keep the address to yourself**: whoever has it can send things to that Pok. **Change the address** replaces it in one tap, and the old one stops working at once, even for shares still waiting.
- The address is part of the link, so your own reverse proxy may write it in its access log. Leave `/api/hook/` out of that log if other people can read it.
- **What you share is information, not an order.** A page that says “remind me to…” doesn't make your Pok do it. But a Pok whose tools run without asking you can still be misled by what it reads: for sharing, choose a Pok that asks first.
- A shortcut made before this screen existed keeps working.

### With Telegram, on any phone

A Pok that has a [Telegram bot](telegram.md) already receives what you share, with nothing else to install: **Share → Telegram → your bot**. Links, text, photos, PDFs and documents up to 8 MB. The answer comes back in Telegram.

Two differences: each photo of a group gets its own answer, and shared text is read as if you had written it yourself.
