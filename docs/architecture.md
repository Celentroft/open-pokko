# Architecture

[Français](fr/architecture.md)

A single **Next.js 16** application (App Router, React 19, Tailwind CSS 4) in `web/`. The Next
server does everything: interface, API, scheduler, bots. No external database, no message
queue: SQLite is built into Node (`node:sqlite`).

```
                 ┌───────────────────────── Next.js server ─────────────────────────┐
browser ───────► │ app/ (pages, API)                                                │
                 │   │                                                              │
                 │   ├─ lib/server/conversation.ts ─► AI provider (OpenAI-compat.)  │
                 │   │        └─ tools.ts (web, memory, reminders, ask_agent…)      │
                 │   │                                                              │
                 │ scheduler.ts ─► reminders, meetings ─► bots.ts ─► Telegram/Discord│
Discord Gateway ◄┤ discord.ts (one WebSocket per bot) ─► conversation.ts            │
                 │                                                                  │
                 │ db.ts ─► SQLite (POKKO_DATA_DIR/pokko.db)                        │
                 └──────────────────────────────────────────────────────────────────┘
```

`instrumentation.ts` starts the scheduler and the Discord bots when the server starts.

## How the code is organised

```
web/
├── app/                   pages, icons, manifest, API routes (app/api/*/route.ts)
├── components/
│   ├── app/               shell: navigation, command palette, views
│   ├── agents/            chat, screen, agent forms
│   ├── beautiful-ui/      conversation elements (reasoning, tools, approvals)
│   ├── team/ settings/ onboarding/ auth/ brand/
│   └── ui/                base components (Button, Combobox, Field, Modal, Menu…)
├── lib/
│   ├── agents.ts format.ts theme.ts …   shared client/server
│   ├── i18n.ts i18n/      languages: the French text is the key
│   └── server/
│       ├── db.ts          SQLite schema, activity log
│       ├── secret.ts      AES-256-GCM encryption, data folder
│       ├── api.ts         sessions, route authentication
│       ├── lang.ts        each person's language, for bots and notifications
│       ├── ai.ts          AI providers, streaming (text, reasoning, tool calls)
│       ├── relay.ts       moving from one provider to the next when one fails
│       ├── conversation.ts the loop of an answer: prompt, history, tools, logging
│       ├── tools.ts       agent tools and approvals
│       ├── crew-tools.ts  tools to create, change, delete a Pok
│       ├── handy-tools.ts list, files, charts, maths, weather, currency, feeds
│       ├── mini-apps.ts   pages you keep: versions, data, rewriting by a model
│       ├── pokapp-file.ts .pokapp files: export, preview, import
│       ├── mini-app-shop.ts mini-app catalog: signature, fingerprints, updates, withdrawn apps
│       ├── documents.ts   documents given to Poks: splitting, FTS5 search, sources
│       ├── push.ts        notifications on devices (Web Push, push_devices table)
│       ├── backup.ts      one copy of the database a day (data/backups, 7 kept)
│       ├── groups.ts      groups: turns to speak, groups and group_messages tables
│       ├── history.ts     messages: loading, search, replacing the last one
│       ├── docker.ts      the only way to Docker, through the filtering proxy
│       ├── burrows.ts     desktops created from the app
│       ├── house.ts       the Poks' house: state of everything around, one-click voice and notes
│       ├── scheduler.ts   wakes every 30 s: reminders, meetings, discussions
│       ├── bots.ts        Telegram/Discord sending, token checks
│       ├── discord.ts     Gateway, identity (name, avatar, role), mentions, interactions
│       ├── discord-ui.ts  embeds, buttons, menus, forms
│       ├── friends.ts     dates with friends: who can be contacted, questions, answers, refusals
│       ├── friend-messages.ts  the exact text of messages to friends, for the card and for Discord
│       ├── friend-talks.ts  chats with friends: the AI set apart, its limits, the report
│       └── free-time.ts   free times from the calendars, in the instance's time zone
└── Dockerfile
```

## An agent's answer

1. The message arrives through `POST /api/chat` (NDJSON stream to the browser) or the Discord Gateway.
2. `startConversation` builds the prompt (the Pok's instructions, date, colleagues), loads
   the last 12 exchanges and opens the model's stream.
3. `run` reads the stream: text, reasoning, tool calls. Tools run, and their results
   go back to the model (16 rounds at most).
4. Tools that need approval create an `approvals` row instead of acting; the user accepts in
   the app (`POST /api/approvals/[id]`).
5. The question, the answer and the tokens used are saved in `activity`.

`ask_agent` runs this same cycle for the colleague consulted, with the chain of agents already involved
to prevent loops.

**Writing a tool?** Read [`web/lib/server/OUTILS.md`](../web/lib/server/OUTILS.md) first (in French): how to build tools that any model, even a small one, uses correctly, with the pitfalls already met and a checklist.

## Languages

The French text is the key: `t("Enregistrer")` gives “Save” when the English dictionary is loaded. The
server writes its sentences in French; the app translates them when showing them (`fromServer`), and bots and
notifications translate them when sending (`say`, in `lang.ts`). What a person or a Pok wrote is never
translated.

## Pages written by a Pok

Their code is hostile (a Pok may have read a booby-trapped website), and it never runs at our address. `public/mini-app.html` is an
empty page, with its own headers (`next.config.mjs`), loaded in a `sandbox="allow-scripts"` frame. `cage.tsx` sends it the code,
the data and a private pipe (`MessagePort`); it sets its locks, then rewrites itself with the app. Without its headers, it asks
for nothing. Through the pipe, the app can only send what it writes to `localStorage`: `AppData` (`lib/mini-apps.ts`) groups it and posts it with the number of the last save it
knows (`rev`). If another device has written since, the server refuses and returns its data, and `AppData` merges.

`create_mini_app` (`lib/server/mini-kit/`) makes an app with any model, even a small one. The model never writes HTML or CSS: it writes a
short script against a ready-made kit (`kit.ts`, `style.ts`, explained to it in `guide.ts`), and `page.ts` puts the page together.
Before anyone sees it, `trial.ts` opens it in Chromium, offline and in the same cage, taps every button, fills the forms, reopens it,
and sends what breaks back to the model. Without a browser on the server, the code is only read.

To change an app, `update_mini_app` gives its code (without the kit) to a model that has no tools, then tries the new version the same
way. An app made without the kit is only read (`pageFault`), never run. To try to break out, in real browsers: `node web/tests/e2e/cage.mjs`.

The catalog is in [its own repository](https://github.com/open-pokko/mini-apps). The server downloads it, never the browser, and checks it as
described in [the .pokapp format](pokapp.md). `lib/pokapp.ts`, `lib/pokapp-node.ts`, `lib/cage-headers.mjs` and `public/mini-app.html` exist there byte for
byte (`shared/`): change them here first, then copy them with `npm run shared` over there.

## Discord bots

`discord.ts` keeps a shared state (`globalThis.__pokkoDiscord`): one Gateway connection per Pok
that has a bot and isn't paused. A reconciliation compares this state with the database:

- at startup, then every 10 seconds;
- immediately when a route changes a Pok (`refreshDiscord()`).

A change of token or channel closes the old connection and opens a new one; the identity
(avatar, name, nickname, role) is synced again when the Pok's appearance changes. Disconnections:
it reconnects after 1 s, then doubles the delay up to 30 s. Token refused (code 4004): it stops, and the
`refused` state is shown in the app.

## Connections

- `mcp.ts`: the connectors. `config.transport` says how to call them: `http` and `stdio` (MCP), `oauth` (Google), `openapi`, `service` (`services/`), `ssh` (`servers.ts`).
- `mcp-oauth.ts`: “Sign in with…”. Open-Pokko registers with the service, the user comes back to `/api/connectors/callback`, and the tokens are encrypted in `config` and renewed automatically.
- `tailnet.ts`: talks to Tailscale through its socket, and sends what goes to that network through its proxy.
- `telegram.ts`: one listener (`getUpdates`) per Pok whose bot targets a private conversation. Like Discord, it stops and resumes during a live update.
- `hooks.ts`: the triggers. The token is looked up by its hash; calls to the same trigger run one after the other. An iPhone share is a trigger with its own route, which always answers with one sentence. What comes from outside is passed as `received`, apart from the owner's instruction, so the server never looks for a request in it.

## API

Every route except `auth` and `setup` needs a session. Requests that change something check
the `Origin` header.

| Route | Role |
|---|---|
| `POST /api/auth` | Sign in, sign up, sign out |
| `GET /api/setup` | State of the instance before signing in |
| `GET /api/state` | The user's whole state (agents, recent messages, approvals, providers…). Sends an `ETag`: an unchanged state answers `304`, without a body. `?log=0` leaves out the year of activity, which has its own route |
| `POST /api/chat` | Message to a Pok, answer as an NDJSON stream |
| `POST /api/agents`, `PATCH`/`DELETE /api/agents/[id]` | Agents and their bots |
| `POST /api/agents/[id]/test` | Test message on a bot |
| `POST /api/bots/verify` | Check a token |
| `POST /api/groups`, `GET`/`PATCH`/`DELETE /api/groups/[id]` | Groups of Poks, older messages |
| `POST`/`DELETE /api/groups/[id]/chat` | Message to the group (NDJSON stream), stop the answer |
| `GET /api/messages?agentId&before` | Older messages of a conversation |
| `POST`/`DELETE /api/agents/[id]/topic` | New topic (undo it as long as nothing was said) |
| `GET /api/agents/[id]/transcript` | Its conversation, as Markdown |
| `/api/push` | This device's notifications |
| `GET /api/search?q` | Search your conversations |
| `POST /api/missions`, `PATCH`/`POST`/`DELETE /api/missions/[id]` | Schedule, change, run, stop a mission |
| `POST /api/reminders`, `PATCH`/`DELETE /api/reminders/[id]` | Reminders |
| `GET`/`DELETE /api/sessions` | Other signed-in devices: count them, sign them out |
| `GET`/`POST /api/backups`, `GET /api/backups/[name]` | Backups (admin) |
| `POST /api/todos`, `PATCH`/`DELETE /api/todos/[id]` | To-do list |
| `GET`/`POST /api/documents`, `GET`/`PATCH`/`DELETE /api/documents/[id]` | Search, add, read a page, set access, delete |
| `POST /api/mini-apps`, `GET`/`PATCH`/`DELETE /api/mini-apps/[id]` | Keep a page, open it, rename it, replace it, go back to a version, delete it |
| `POST /api/mini-apps/[id]/save` | What a mini-app writes |
| `GET /api/mini-apps/[id]/export`, `/sources`, `POST /api/mini-apps/import` | Export to `.pokapp`, the sources for the catalog, preview and import a file |
| `GET /api/mini-apps/shop`, `GET`/`POST /api/mini-apps/shop/[id]`, `GET …/shot/[n]` | The catalog, an app and its code, install or update it, its screenshots |
| `GET /api/calendar` | The next 7 days of Google Calendar, if connected |
| `/api/connectors…`, `/api/connectors/callback` | Connectors, return after “Sign in” (admin) |
| `GET`/`POST`/`DELETE /api/servers`, `/api/tailscale` | SSH servers, Tailscale network (admin) |
| `/api/hooks…` | Triggers |
| `POST /api/hook/[token]` | A trigger's secret address (no session) |
| `POST /api/hook/share/[token]` | The iPhone shortcut's secret address (no session). `?test=1` only checks it |
| `POST /api/approvals/[id]` | Accept or decline an action |
| `/api/providers…` | AI providers (admin) |
| `PATCH /api/instance` | Instance settings (admin) |
| `GET /api/activity` | One year of actions, for the Usage page and the account's calendar |
| `PATCH /api/account`, `DELETE /api/activity` | Account, clearing the history |

## Database

| Table | Contents |
|---|---|
| `users`, `sessions` | Accounts (scrypt-hashed password), sessions (hashed token) |
| `agents` | JSON configuration, Telegram/Discord channels (encrypted token, synced identity) |
| `activity` | Messages, answers, tokens used |
| `approvals` | Actions waiting for approval |
| `team_members`, `team_invites` | Teams: members and pending invitations |
| `memories`, `reminders`, `meetings` | What the Poks remember and plan |
| `connectors`, `hooks` | Connected services and servers (encrypted access), triggers (encrypted and hashed token) |
| `documents`, `document_agents`, `passages` | Documents, Poks that have access, indexed text (FTS5) |
| `mini_apps`, `mini_app_versions` | Mini-apps and their data, their last 10 versions |
| `providers`, `settings` | AI providers (encrypted key), instance settings |

The schema is created and migrated at startup by `db.ts`.

## Development

```bash
cd web
npm install
npm run dev          # http://127.0.0.1:3000
npm run build        # checks that it builds
```

Notes:

- This version of Next.js has breaking changes: the up-to-date documentation
  is in `web/node_modules/next/dist/docs/` (see `web/AGENTS.md`).
- `instrumentation.ts` is only read again when the development server restarts.
- Under WSL with the project on `/mnt/*`, the development server may not see new
  files: restart it.

## Tests

In `web/`:

- `npm test`: maths, dates, budget, history, notifications, Shop, translations, on a throwaway database.
- `npm run build` then `npm run smoke`: the built app, from sign-up to conversation, with a fake AI provider.

GitHub Actions runs both on every change (`.github/workflows/web.yml`).
