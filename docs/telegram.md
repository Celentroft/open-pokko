# Telegram

[Français](fr/telegram.md)

With a Telegram bot, you talk to your Pok from your phone, like a friend. It also receives its reminders, its
mission reports and the messages it sends with your approval.

## Setup

1. In Telegram, open **@BotFather**, send `/newbot` and follow the steps. Copy the token.
2. In Open-Pokko: Settings → Poks → your Pok → Telegram bot. Paste the token.
3. Open your bot in Telegram and press **Start**.
4. Click **Check the token**: your conversation is found automatically. Then **Connect the bot**.

To change the token or the conversation: **Edit** on the bot's card (empty token = the current one is kept).

## What it understands

- Text, photos and documents (up to 8 MB).
- Voice messages, if a voice server is set up ([voice](voice.md)).
- What you share from another app: **Share → Telegram → your bot** ([details](phone.md#with-telegram-on-any-phone)).
- `/new` to change the subject.

Actions to approve arrive with two buttons. It is the same conversation as in the app.

## Good to know

- It only answers you, in the saved private conversation. Others get nothing.
- In a group (negative id) or a channel (`@name`), it only sends.
- One bot = one Pok. If another program already uses this bot, the app tells you: create a new one.
- No public address is needed: Open-Pokko goes and fetches the messages.
