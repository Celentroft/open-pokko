# Discord

[Français](fr/discord.md)

Each Pok can have its own Discord bot. The bot:

- sends the Pok's reminders and messages to a channel;
- takes the Pok's name, avatar, a banner and a role in its colour;
- answers when mentioned, or in direct messages;
- can consult the other Poks and post the exchange in the channel;
- can add embeds, images, buttons, menus and forms to its answers;
- has you approve its actions with buttons.

One Discord bot per Pok: for three Poks, create three applications.

## 1. Create the bot

1. Go to https://discord.com/developers/applications → **New Application** and name it (the name
   will be replaced by the Pok's).
2. **Bot** tab → **Reset Token**, copy the token. No “Privileged Gateway Intent” is
   required: the content of messages that mention the bot always reaches it.
   **Message Content Intent** is recommended to read replies without a mention (see below).
3. **General Information** tab: copy the **Application ID**.

## 2. Invite it to your server

Open this link, replacing `APP_ID`:

```
https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=335662080
```

Permissions included:

| Permission | Why |
|---|---|
| View Channels, Send Messages, Read Message History | Read mentions, answer |
| Embed Links, Attach Files | Embeds and images |
| Change Nickname | Take the Pok's name on the server |
| Manage Roles | Create and wear the Pok's coloured role |

## 3. Connect it to the Pok

1. Turn on Discord's **Developer Mode** (Settings → Advanced), then right-click the Pok's
   channel → **Copy Channel ID**.
2. In Open-Pokko: Settings → Poks → your Pok → Discord bot. Paste the token and the channel ID,
   then **Connect the bot**.

The bot connects within a second. The bot's card shows its status: **Online**,
**Connecting…**, or **Token rejected by Discord**.

### Changing the token or the channel

**Edit** on the bot's card. Leave the token empty to keep the current one (to change only the
channel). On saving, the token is checked with Discord, the old connection is closed
and the new bot starts right away, with its name, avatar and role. The role created by the old
bot is deleted.

### Message Content Intent (optional)

Without this intent, Discord only passes on the text of messages that mention the bot. A
reply to its message can only be read if the mention is left on (the “@” in the reply
box). To read replies without a mention too, turn on **Message Content Intent** in the portal's
Bot tab: Open-Pokko asks for it automatically, and does without it if it isn't on.

## Synced identity

| Item | Behaviour |
|---|---|
| Avatar | The Pok's face (colour, pattern, eyes, mouth, accessory), redrawn on every change |
| Banner | The chosen design (Portrait, Crowd, Horizon, Waves, Grid, Plain), in the Pok's colours |
| Username | The Pok's name. Discord limits this change to 2 per hour: if refused, it tries again 10 minutes later |
| Server nickname | The Pok's name, immediately |
| Role | A role with the Pok's name and colour, given to the bot. Updated if you change the colour, recreated if deleted |

The role and nickname apply to the server of the Pok's channel. Without the
“Manage Roles” permission, everything else works and the role is tried again every 10 minutes (the reason is
in the logs).

## Talking to the agents

- **In a channel**: a Pok only answers if it is mentioned. `Hey @Nova, can you help me?`
- **By replying to one of its messages** (right click → Reply): that Pok answers, with the
  quoted message as context. If your reply mentions another agent in the text, that
  other agent answers.
- **In direct messages**: it always answers you, and people on a server it is on. Having added the bot
  to their account is not enough.
- **Friends you added on the Team page**, in private, only answer your questions; an AI set apart, with no
  access to anything, talks with them ([details](team.md#friends-through-discord)).
- It replies to the message, shows “typing…” while it thinks and splits
  long answers. The exchange also appears in its conversation in the app.

### Having several Poks debate

When a message mentions several Poks, **only the first one mentioned answers**: it
leads the exchange.

> @Prime, ask @Nova and @Pixel what they think.

Prime consults Nova and Pixel with the `ask_agent` tool (see [Agents](agents.md#agents-consulting-each-other)).
In the channel, you see Prime ask the question, mentioning each colleague, then the colleague's
bot answer (“typing…” while it thinks). Prime follows up as long as
needed, then answers the original message with the conclusion. A colleague without a Discord bot is
consulted all the same (see below).

A colleague **without a Discord bot** is shown as a role with its name and colour, created by the bot
of the Pok consulting it (“Manage Roles” permission). Its answer isn't posted: the leading Pok
uses it for its conclusion. It stays visible in the app.

Bots ignore messages from other bots: only the leading Pok decides what comes next, which
avoids loops.

## Rich messages

On Discord, Poks have one more tool, `discord_components`, to add to their answer:

| Item | Details |
|---|---|
| Embed | Title, text, colour (the Pok's by default), link, large image, thumbnail, fields, footer |
| Images | Up to 4 more images (`https` links) |
| Buttons | Up to 5 per row: link, or reply button |
| Select menu | Up to 25 choices, one or several selectable |
| Form | A button opens a window with up to 5 questions |

When someone clicks, chooses or submits the form, the Pok receives a message describing it
(who clicked, and on what) and answers in the channel.

Limits: 5 rows of components per message, Unicode emoji only. Forms are kept
in memory for 24 hours: after a server restart, an old form button asks you to
generate a new one.

## Approving an action

When a Pok wants to change something (a message to send, a setting), it posts a message with
two buttons: approve or **Decline**. Only the **owner of the Discord application** (or the
owner of the team that holds it) can use them: others get a refusal that only they
can see. The same request stays available in the app, where you can edit the values before
accepting.

## Security

Anyone on the server can mention the Poks, click their buttons and therefore use your
AI provider. Only the owner of the Discord application has access to your data and to actions
([details](team.md#discord)). Actions that change or send something still need
your approval, in the app or with the buttons reserved for the bot's owner. Invite the bots to
a server you trust.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| “Token rejected by Discord” | Token regenerated or wrong: **Edit** and paste the new one |
| The bot says it can't read your reply | Reply without a mention and without Message Content Intent: leave the @ on or turn on the intent |
| The bot is online but doesn't answer | It isn't mentioned, or another agent is mentioned before it; agent paused; no AI provider |
| The name doesn't change | Discord limit (2 name changes per hour): the server nickname is already up to date |
| “Message not delivered” to a friend | See [Friends, through Discord](team.md#friends-through-discord) |
| No coloured role | “Manage Roles” permission missing |
| Nothing happens | `docker compose logs -f pokko`: Discord errors start with `[pokko] discord` |
