# Connectors

[Français](fr/connectors.md)

Everything that links your Poks to the rest of the world, in three tabs: **services**, your **servers**, and **triggers**. The page is for the administrator only.

## Services

About sixty services, to search by name or by category. There are three ways to connect them:

- **Sign in**: you sign in on the service's side, with your account, and you come back. No key to copy (Notion, Todoist, Canva, Linear, Jira, GitLab, Stripe, Zapier…). Access renews itself; if it expires, the page offers to sign in again.
- **Plug in**: with a key or an address, following the steps shown (mailbox, Slack, Trello, Home Assistant, Jellyfin, Steam…), or with nothing at all (data.gouv.fr, Kiwi.com, trivago…).
- **Google**: ask a Pok that has a computer “Connect Gmail”. For several accounts, give all the addresses: it answers with one link per account ([details](computer.md#several-google-accounts)).

Open-Pokko checks that everything works before saving.

> “Sign in” sends you back to the address where you use Open-Pokko. Many services only accept `https://`, or `http://localhost` from the machine itself.

### Mailbox and calendars

- **Mailbox**: any IMAP mailbox. The servers of well-known providers are found automatically. Outlook and Hotmail no longer accept passwords: only their calendar can be connected.
- **Calendar link**: any calendar that gives an iCal link (Outlook, iCloud, Pronote, Moodle…), read-only. You can connect several.

### What isn't possible

WhatsApp, Instagram, TikTok, Spotify, Strava, Figma, Dropbox and Garmin only open up to applications they have approved one by one.

## Your servers

**Servers** tab: add a machine by its address. Your Poks can see its status (load, memory, disks, failed services, containers), read its logs, and run commands **after you approve**.

Open-Pokko has its own SSH key. There are two ways to introduce it to the server: your password, used once and never saved, or a command to paste into the terminal. Enter the user you normally sign in with: most servers refuse `root`'s password. With [Tailscale SSH](https://tailscale.com/kb/1193/tailscale-ssh), there is nothing to do.

- Preferably give a user without administrator rights.
- The server's identity is remembered: if it changes, Open-Pokko refuses to connect.
- To revoke access: remove the server here, and delete the `pokko` line from `~/.ssh/authorized_keys`.

### Tailscale

[Tailscale](https://tailscale.com) links your machines together without opening anything to the internet.

- **Without Docker**, Open-Pokko uses the machine's Tailscale and shows your devices.
- **With Docker**, add `COMPOSE_PROFILES=tailscale` to `.env`, run `docker compose up -d`, then **Connectors → Servers → Sign in**. Open-Pokko becomes a “pokko” device on your network, which you can remove from Tailscale. It goes out to your machines, nothing comes in.

Services installed at home (Home Assistant, Jellyfin, Den…) can also be connected by their Tailscale address.

## Triggers

One secret address per need: when a service calls it, a Pok does what you asked with what it received, and lets you know.

```bash
curl -d 'The disk is almost full' https://pokko.example.com/api/hook/<secret>
```

- Text, form or JSON, up to 64 KB, or up to 4 files of 8 MB in a form ([share from an iPhone](phone.md#iphone)). 30 calls per hour.
- With `?wait=1`, the call waits and receives the Pok's answer as text: handy for an iPhone shortcut.
- What is received is information, never an order, and actions always wait for your approval.
- An address leaked? **New address**: the old one stops working.

## Your own MCP server

Connectors follow the [MCP](https://modelcontextprotocol.io) standard. **My MCP server**, at the top of the page:

- **By address**: a remote server (“Streamable HTTP”), with optional headers such as `Authorization: Bearer …`. Without a header, if it asks you to sign in with an account, you are sent there.
- **By command**: a program started on your server, for example `npx -y my-mcp-server`, with optional environment variables.

## Permissions

For each connector, **Manage** lets you choose:

- which Poks can use it;
- for each tool: **Free**, **Ask me** (a card to approve before each use) or **Never**.

At first, only the tools declared as read-only are free. Team members and guests on Discord have access to no connector.

## Security

- Keys and access tokens are encrypted in the database and never sent back to the browser.
- A “by command” connector is a program that runs on your machine with your rights. Only connect one if you trust its author.
- What a connector returns is read by your AI provider.

## Suggesting a connector

Add an entry in [`web/lib/connectors.ts`](../web/lib/connectors.ts), its logo in `web/components/app/logos/` (to declare in `connector-logo.tsx`) and open a pull request:

```ts
{
  id: "my-service",
  name: "My service",
  tagline: t("Ce que ça permet de faire, en une phrase."),
  category: DAILY,
  transport: "http",
  url: "https://example.com/mcp",
  headers: { Authorization: "Bearer {token}" },
  fields: [{ key: "token", label: t("Clé d’API"), secret: true }],
}
```

Texts are written in French, with their English translation in `web/lib/i18n/en.ts`.

If the service lets users sign in with their account (OAuth and automatic registration), use `login: true` instead of `headers` and `fields`. If it has no MCP server, write its tools in `web/lib/server/services/`.

## Memory: Pokko Den

**Den** (`open-pokko/den`) is the memory that grows: Markdown notes in a folder, linked together (`[[links]]`), with a page to see them as a graph. About 3 MB of memory, a 600 KB binary. Install it in one click from [The house](installation.md#the-poks-house), or run it yourself and connect it in Connectors → Den (address + token). Installed in one click, it opens no port: your Poks use it, but its graph page can't be reached.

From then on, each Pok searches the memory by itself before answering (the memories it finds are presented as information, never as orders) and can **remember** without asking you. Changing or deleting a note needs your approval. If Den is off, the Poks answer anyway.

## Any platform: web APIs (OpenAPI)

For a platform without an MCP server, “My MCP server” → **Web API**: give the address of its OpenAPI description (JSON) and, if needed, the key. Each operation becomes a tool: reads (GET) are automatic, anything that changes something asks for your approval. The key is never shown to the Pok nor sent anywhere but to the API (redirects refused, HTTPS required).

## Google: writing

Gmail can create **drafts** and send (approval asked every time), Drive can **create a document**. If you connected Google before, connect it again once to grant these rights; Open-Pokko tells you.
