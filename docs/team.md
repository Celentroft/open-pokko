# Team

[Français](fr/team.md)

Share your Poks with other accounts on the same Open-Pokko instance.

## Inviting

**Team** page:

- **By email**: the person must already have an account. They see the invitation at the top of the app
  and accept or decline it.
- **By link**: valid for 7 days, for one person. An account is needed too: if sign-ups are closed,
  the admin has to open them (Settings → Instance).

## What a member can do

| Can | Can't |
|---|---|
| Talk with all your Poks, in their own conversation | Read your conversations, or your documents (except those open to guests) |
| Have them search the web | See your memory and your reminders |
| Have your Poks consult each other | Set up, pause or delete a Pok |
| Ask for an invitation to your Discord server | Send messages, approve an action |

Their questions use the instance's AI provider.

## Friends, through Discord

“Ask my friends if they want dinner out tonight”: your Pok messages them privately, chats with each of
them and brings the answers back to you. They don't need Open-Pokko.
You need a Pok [connected to Discord](discord.md).

**Add a friend** (**Team** page):

- **They're on your bot's server**: type their first name, search for their username, **Add**.
- **They're elsewhere**: **Create the invitation** gives you a message to send them. They add the bot to
  their Discord account, then send it a code in a private message. The code works once, for 7 days.
  Your bot must be public (Discord portal → Bot → **Public Bot**). Open-Pokko turns on account
  installation (**User Install**) for you.

### Ask them something

1. Tell a Pok: “ask Léa and Max if they want dinner tonight, around 8”. A card shows who gets the message,
   its exact text, and what your Pok may add if asked. Nothing leaves before you click **Send**.
2. Each friend answers in their own words. Your Pok can ask for a missing detail, then thanks them.
3. It reports in your conversation with it: when everyone has answered, or ten minutes after the last answer
   if someone is slow. On the home page, you can read every conversation and stop it.
4. “OK, tell them it's at 8:30” sends the follow-up, with a new card.

**What a friend writes can't reach your data.** Their messages are read by a separate AI that has no tools and
knows only what the card showed: not your memory, not your calendar, not who else was asked. Your own Pok only
gets its summary, without links. A friend can still lie, or make that AI say something silly to them.

A conversation stays open for 24 hours and your Pok answers at most twelve times. It is deleted 7 days later.

### Find a date

For a date over several days: “find a movie night with Léa”.

1. Your Pok reads your calendar, if you connected one, and suggests times in one message, after your OK.
2. Your friend ticks what suits them in a menu, then sends. Times show in their own time zone.
3. You pick the date on the home page. Your friend gets the confirmation, which you saw first.

No AI reads these clicks. The question closes after 7 days. An all-day event doesn't block the evening: those
days are suggested last, and the card tells you.

### Limits

- Ten messages a week per person, not counting replies to what they write.
- **Stop contacting me**, or writing “stop”, applies to the whole instance, even if you remove that person and
  add them back. Only they can undo it, by sending a new code.
- As long as nobody has answered, **Undo** in the log deletes the message from Discord.
- In private, a friend only talks to your Poks about your questions. In your server's channels, they talk to
  them like anyone else.

**Message not delivered?** Discord only lets a bot write to someone who shares a server with it, or who
added it to their account, and anyone can close their private messages. The reason shows on the card and
in your list of friends.

## Discord

In **Teams joined**, the **Join the Discord** button creates a single-use invitation
(24 h) with one of your bots, which needs the “Create Invite” permission.

On the server, a team member mentions the Poks (`@Louise …`) and uses them as on the
site. Poks answer everyone who mentions them, with two levels of rights:

| Who is talking | Rights |
|---|---|
| The owner of the Discord application | Everything: memory, reminders, actions (with approval) |
| Anyone else | Conversation, web, consulting other Poks. Neither your data nor actions |

Removing someone from the team cuts their access on the site, not on Discord: remove them from the
server too.
