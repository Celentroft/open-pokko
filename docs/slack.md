# Slack

[Français](fr/slack.md)

With a Slack app, you talk to your Pok in a direct message, from your computer or your phone. It also receives its
reminders, its mission reports and the messages it sends with your approval.

## Setup

1. Create an app at [api.slack.com/apps](https://api.slack.com/apps) (**From scratch**), in your workspace.
2. **Socket Mode**: turn it on, and create an app token with the `connections:write` scope (`xapp-…`).
3. **OAuth & Permissions**: add the bot scopes `chat:write`, `im:write`, `im:history` and `files:read`, then install the
   app and copy the bot token (`xoxb-…`).
4. **Event Subscriptions**: turn them on and add the bot event `message.im`. **App Home**: allow direct messages.
5. In Slack, open your profile → **⋯** → **Copy member ID**.
6. In Open-Pokko: Settings → Poks → your Pok → Slack bot. Paste the bot token, the app token and your member ID, then
   **Check the token** and **Connect the bot**.
7. Open the app in Slack (Apps) and write to it.

## What it understands

- Text, photos and documents (up to 8 MB), and audio clips if a voice server is set up ([voice](voice.md)).
- `new` to change the subject.

Actions to approve arrive with two buttons. It is the same conversation as in the app.

## Good to know

- It only answers you, in direct message. Others and channels get nothing.
- Open-Pokko opens the connection itself (Socket Mode): no public address, no port to open.
- One app = one Pok.
