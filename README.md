<p align="center">
  <img src="assets/banner.png" alt="Open-Pokko: a little crew of AI agents, on your own server" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.0-18181c?style=flat-square&labelColor=35353b" alt="MITNC-1.0 license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A524-18181c?style=flat-square&labelColor=35353b" alt="Node 24 or later">
  <img src="https://img.shields.io/badge/TypeScript-5.9-18181c?style=flat-square&labelColor=35353b" alt="TypeScript">
  <img src="https://img.shields.io/badge/status-early-18181c?style=flat-square&labelColor=35353b" alt="Early stage">
</p>

<p align="center">
  <a href="#meet-the-crew">Tour</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-a-pok-can-do">Features</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

**Poks** are AI agents you host yourself. Each one has a name, a face and a job. You ask the crew something, the right one answers, and when a question deserves it they argue it out between them.

Bring your own model: any OpenAI-compatible provider, local or hosted. Add a second one and it takes over when the first goes down.

> [!NOTE]
> Early days. The interface is in English and French, dark by default.

## Meet the crew

<p align="center">
  <img src="assets/screenshots/home.png" alt="The home screen in dark mode: the list of Poks on the left, one input for the whole crew" width="100%">
</p>

**One box for everyone.** Type what you need. The Pok you name answers, otherwise the one whose job fits. The list on the left shows who is working, and who is waiting for you.

<p align="center">
  <img src="assets/screenshots/chat.png" alt="A chat where Pip asks Mochi and Tora about a weekend away, next to the notebook of what Pip knows" width="100%">
</p>

**They talk to each other.** Ask for a debate or a vote and watch them disagree. Each Pok keeps a notebook: what it remembers about you, what it has to remind you of, what it can do.

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/hatch.png" alt="Picking a role and a name to hatch a new Pok"></td>
    <td width="50%"><img src="assets/screenshots/agenda.png" alt="The agenda, listing reminders and the daily crew meeting"></td>
  </tr>
  <tr>
    <td valign="top"><b>Hatch a new one.</b> Pick a role, give it a name, watch it hatch. Looks can be changed later.</td>
    <td valign="top"><b>One agenda.</b> Reminders and daily meetings in one place. Just tell a Pok, it writes it down.</td>
  </tr>
</table>

<p align="center">
  <img src="assets/screenshots/workflows.png" alt="A workflow drawn as a diagram: two Poks work in parallel, a third writes the report, then it waits for an approval before filing it in the Library" width="100%">
</p>

**Chain the work.** Workflows turn a routine into a diagram: a trigger (on demand, on a schedule or from a web address), Poks working in parallel, yes/no branches, waits, notifications and your approval before anything leaves. Follow each run live, or read it as a list on your phone.

## Quick start

With Docker:

```bash
git clone https://github.com/open-pokko/open-pokko.git
cd open-pokko
docker compose up -d
```

Open http://localhost:3000. The first account becomes the administrator, then a short setup walks you through the AI provider and your first Pok.

Without Docker (Node.js 24 or later):

```bash
git clone https://github.com/open-pokko/open-pokko.git
cd open-pokko/web
npm install
npm run dev
```

The Poks' browser needs Chrome or Chromium installed (Docker includes it).

Web search needs a [SearXNG](https://docs.searxng.org) instance. Docker Compose starts one for you; otherwise set `POKKO_SEARXNG_URL`.

## What a Pok can do

| | |
|---|---|
| 🎭 **Have a personality** | A role, your own instructions and a face you design |
| 💬 **Team up** | Consult each other, hold debates, vote, meet every day |
| 👯 **Join a group chat** | Put up to six Poks in one conversation: they answer in turn, read each other, or carry on by themselves |
| 🧠 **Remember** | Notes and reminders that carry across conversations |
| 🕳️ **Have its own computer** | A virtual desktop on your server with [Pokko Burrow](https://github.com/open-pokko/burrow): it sees the screen, clicks and types, and you can take over |
| 💻 **Work on yours** | With the [Pokko Nest](https://github.com/open-pokko/nest) desktop app, in plan, ask, auto or no-limit mode, mouse and keyboard included if you allow it |
| 🐣 **Hatch other Poks** | "Make me a Pok that follows cycling": you check the card, it joins the crew |
| 🎮 **Make you mini-apps** | Ask for a workout log, a budget or a little game. [Keep it](docs/mini-apps.md): it remembers what you write, follows you to your phone and changes when you ask, sealed off from your account and the internet. Or [install one](docs/mini-apps.md#get-one-made-by-others) made by others, and share yours as a [`.pokapp`](docs/pokapp.md) file |
| 🗓️ **Work on a schedule** | Ready-made missions: morning brief, news watch, page watch, weekly review |
| 🔀 **Follow a workflow** | Several Poks in a row or side by side, conditions, waits, approvals and retries, started by hand, on a schedule or by a webhook |
| 🔔 **Reach you anywhere** | Notifications on your phone or computer when a mission is done, a reminder is due or an approval is waiting, even with the app closed |
| 📱 **Live on your phone** | Scan a code and install it like an app, on a private address if you use Tailscale. Share a link, a photo or a PDF straight to a Pok |
| 🧰 **Help every day** | To-do list, files to download, charts, exact maths, weather, currencies, news feeds |
| 📅 **Set up Google Calendar** | One click in the Agenda, and a Pok does the configuration in front of you |
| 📎 **Read your files** | Drop a PDF, a Word document, code or a picture into the chat |
| 📚 **Know your documents** | Hand over a folder of PDFs, courses or contracts: answers quote the page, and one click opens it |
| 🥊 **Pick the right model** | The Arena asks two models the same question side by side, blind if you like: vote for the better answer and an Elo leaderboard tells you which model suits your own questions, with its speed |
| 🛟 **Keep going** | Line up several AI providers: if one fails or hits its limit, the next finishes the answer |
| 🌐 **Read the web** | Search, open pages and cite sources |
| 🖥️ **Use a real browser** | Switch it on and watch the Pok's screen right in the chat. It asks before submitting, buying or signing in |
| 🔌 **Plug into your tools** | 60 services, most with a simple "Sign in": Notion, Todoist, Canva, Slack, Jira, Home Assistant, any mailbox or calendar… or bring your own [MCP](https://modelcontextprotocol.io) server |
| 🖧 **Look after your servers** | Over SSH or your private [Tailscale](https://tailscale.com) network: status and logs on their own, commands once you say yes |
| ⚡ **Wake up when something happens** | A secret address for Zapier, n8n, GitHub or an iPhone shortcut, and a Pok gets to work |
| ✋ **Ask first** | Sending a message or setting up a daily routine waits for your yes |
| 💬 **Leave the browser** | Each Pok can be its own Discord, Telegram, Slack or Teams bot: text, voice messages, photos, and buttons to approve |
| 👥 **Play together** | Invite your team into a group: humans and Poks in the same thread, with @mentions for both |
| 🗣️ **Speak your language** | English and French, from the interface to notifications, bots and voices |
| 📦 **Pack up and travel** | A whole Pok in one `.pok` file: move it to another server, or share its personality with a friend |

## Your data stays yours

Everything lives in one SQLite file on your machine, with a daily backup next to it, and on one of your servers if you want. API keys and bot tokens are encrypted. It talks to what you set up (your AI provider, web search, connectors, Discord or Telegram), to Open-Meteo and Frankfurter when a Pok looks up the weather or a currency, and to GitHub for the Shop and when you check for updates. If you turn on notifications, they travel through your browser's push service, encrypted for your device.

## Documentation

[Installation](docs/installation.md) · [configuration](docs/configuration.md) · [agents](docs/agents.md) · [computer](docs/computer.md) · [missions](docs/missions.md) · [phone](docs/phone.md) · [mini-apps](docs/mini-apps.md) · [voice](docs/voice.md) · [Shop](docs/shop.md) · [connectors](docs/connectors.md) · [Discord](docs/discord.md) · [Telegram](docs/telegram.md) · [Slack](docs/slack.md) · [Teams](docs/teams.md) · [team](docs/team.md) · [architecture](docs/architecture.md)

En français : [docs/fr](docs/fr).

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui and the SQLite built into Node. One app, no external database.

## Roadmap

- [x] First public release of Pokko Nest for Linux, Windows and macOS
- [x] [Poks on your phone](docs/phone.md)

## Contributing

Ideas, issues and pull requests are welcome: start with the [guide](https://github.com/open-pokko/.github/blob/main/CONTRIBUTING.md). A question? [Ask in Discussions](https://github.com/open-pokko/open-pokko/discussions). Found a security problem? [Report it privately](https://github.com/open-pokko/.github/blob/main/SECURITY.md).

```bash
cd web
npm run typecheck
npm test
npm run build
npm run smoke
```

Chat interface adapted from [Beautiful UI](https://www.beautifului.dev) (MIT, see `web/components/beautiful-ui/LICENSE`), on [shadcn/ui](https://ui.shadcn.com). Service logos from [Lobe Icons](https://github.com/lobehub/lobe-icons) (MIT). Moon imagery from [NASA's Scientific Visualization Studio](https://svs.gsfc.nasa.gov/4720).

## License

[MITNC-1.0](LICENSE): MIT-style terms for everyone except Anthropic, PBC. It is source-available, not an OSI-approved open source license. Third-party code keeps its own license, and versions published before this change stay under MIT.
