# Microsoft Teams

[Français](fr/teams.md)

With an Azure bot, you talk to your Pok in a private chat in Teams. It also receives its reminders, its mission reports
and the messages it sends with your approval.

**Heads-up:** unlike Telegram or Slack, it is Microsoft that calls your server. Open-Pokko must therefore be reachable
from the Internet over HTTPS (your own domain, or [Tailscale Funnel](https://tailscale.com/kb/1223/funnel)). If your
instance is only on your home network, use Slack or Telegram instead.

## Setup

1. In the [Azure portal](https://portal.azure.com), create an **Azure Bot** resource, with the **Single tenant** type.
   Note the application ID (client) and the tenant ID.
2. In **Manage Password**, create a client secret and copy its value.
3. In Open-Pokko: Settings → Poks → your Pok → Teams bot. Fill in the application ID, the tenant ID and the secret. The
   **bot messaging address** is shown (`https://your-address/api/teams/…`): paste it into the Azure bot's
   **Configuration → Messaging endpoint**.
4. In the Azure bot, **Channels** → add **Microsoft Teams**.
5. Your Microsoft Entra object ID: Entra → Users → your profile. Paste it in Open-Pokko, then **Connect the bot**.
6. Open the bot in Teams and write to it. If it doesn't recognise you, it replies with your ID: copy it into the settings.

Until you have written to it once, the bot doesn't know where to answer: the card shows “Send it a first message in Teams”.
After that it can write first (reminders, missions, initiative).

## What it understands

- Text, for now. `new` to change the subject.

Actions to approve arrive as a card with two buttons. It is the same conversation as in the app.

## Good to know

- Every call is checked: Microsoft's signature, your application, and the reply address. Nothing else gets through.
- It only answers you (your Entra ID), in a private chat. Teams channels and other people get nothing.
- The secret is encrypted on your server and never sent back to the browser.
- One Azure bot = one Pok.
