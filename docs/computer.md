# A computer for your Poks

[Français](fr/computer.md)

There are two ways to give them one. The **Connect a computer** button, on the Computers page, shows the steps with your address already filled in.

| | The burrow (Pokko Burrow) | Your PC (Pokko Nest) |
|---|---|---|
| Where | a container on a server | your machine |
| Terminal and files | yes | yes |
| See the screen, click, type | yes | if you turn on “Mouse and keyboard” |
| Screen read as text, click on a word (models without images) | yes | Linux, with Tesseract and “Mouse and keyboard” |
| Open an app by name, files to and from the conversation | yes | yes (apps: Linux and macOS) |
| Browser the Pok drives (Gmail, Calendar… connection) | yes, on its desktop | if you turn on “Browser” |
| Default mode | No limits | Ask |
| Works when your PC is off | yes | no |

## The burrow

```bash
git clone https://github.com/open-pokko/burrow.git
cd burrow
./burrow new pip http://localhost:3000
```

Or, without a terminal: add `burrows` to `COMPOSE_PROFILES` in `.env`, then `docker compose up -d`. Open-Pokko can then create desktops itself: “Give it a desktop” when you create a Pok, “Create a desktop for it” in its notebook, or “Create a desktop” in **Computers**. The desktop is linked to your account and given to the Pok right away. Removing it in **Computers** deletes it with its files. Open-Pokko reaches Docker through a proxy that only allows containers, images and volumes; still, whoever controls Docker controls the machine, so protect your admin account well. The image is `ghcr.io/open-pokko/burrow` (x86-64; set `POKKO_BURROW_IMAGE` to use another one).

In **Computers**, “Open the desktop” shows the screen live. You can click and type in it to take over.

The burrow also has the **browser** the Poks drive (the same as Nest's): ask a Pok “Connect Gmail and Google Agenda”. A window opens on the burrow's desktop with your address already typed: finish signing in yourself, from “Open the desktop”, then close it. Your password never goes through the Pok.

### Your mail, as it arrives

“Use Thunderbird and tell me about my new mail”: the Pok sets up Thunderbird on its burrow with your address (Outlook / Microsoft 365, school and company accounts, Gmail, iCloud, Yahoo). The sign-in page opens on the desktop with your address filled in: click Next and approve on your phone. From then on, every new mail wakes the Pok up: it sends you login codes, magic links and important mail, and stays quiet for the rest. It reads mail without its tools, so a mail can never make it do anything.

You can also ask “find the mail from the registrar” or “read me Jo's last mail”: it searches every connected mailbox at once (Gmail connected with Google, and Thunderbird's), without a browser. And when a site emails it a sign-in code, it fetches the code and types it by itself.

### Signing in to a site

“Sign in to my school mail with jo@school.eu”: the Pok signs in in its browser (Outlook, Microsoft 365, school or company SSO, Google…). Open-Pokko leads the sign-in itself, step by step, so even a small model gets it right: it types your address, shows the number to approve on your phone right in the chat, answers “Yes” to “Stay signed in?”, and waits. If a password is asked for, you type it yourself on the desktop. The session is kept: next time, the Pok reads your mail directly.

Even with a model that can't read images, the Pok uses its burrow's desktop: it reads the screen as text, clicks on a word (“click Next”), opens and brings an app to the front. It fills a form in one go, fetches a downloaded file to hand it to you, or attaches to a site a file you sent it. Clicking at a position on a screenshot stays for models that read images.

## Your PC

1. Open Pokko Nest, enter the address of your instance, your email and your password.
2. Choose the mode **in the application**: Plan, Ask, Auto or No limits.

The **Computers** page lets you see the screen and, if you turn it on in the application, type commands remotely.

### Knowing before, undoing after

When a command needs your approval, Pokko Nest (on Linux, with bubblewrap 0.11 or later) first tries it away from your files. The card then says what it would delete, move, change or create, and whether you'll be able to undo it. It isn't a promise: for real, the command finds the Internet, and can do more.

Afterwards, **Undo** puts your files back as before, for 7 days: under the answer, in the **Journal**, or by saying “undo that”. Files you changed since then are left alone, and named. An email that left or an installed package doesn't come back.

Only you see the trial: the model never gets the names of your files from it. A Pok that wants to undo something by itself needs your approval, except in *No limits*.

### Browser

The **Browser** switch in Pokko Nest opens a Chrome window (or Chromium, Brave, Edge) that your Poks drive while you watch. They read the page as text, with numbered buttons: any model that supports tools will do.

It is a separate profile, without your accounts or passwords: the **Sign in to my accounts** button opens it so you can sign in to the sites you want to trust them with.

Faced with a captcha, a password or a code sent by text message, the Pok pauses and asks you to handle it. When it has finished answering, the window closes, unless you asked it to leave the page open. In “Auto” mode, sending, paying, deleting or signing in always asks for your approval.

### The burrow's tools, on your PC

With an up-to-date Pokko Nest (newer than 0.2.0), the shortcuts of the burrow work on your PC too: fill a form in one go, find a page on a site, attach a file to a page, hand you a file of your PC (the last download, by default) or put one of the conversation in your `Documents`, open an application by its name. On Linux, with “Mouse and keyboard” on and [Tesseract](https://github.com/tesseract-ocr/tesseract) installed, a Pok that can't read images reads your screen as text and clicks on a word.

Each of these actions follows the mode chosen in Pokko Nest, like the others: nothing changes in “Plan”, “Ask” asks every time, “Auto” asks before sending, paying, deleting or attaching a file, and keys and passwords (`~/.ssh`, `.env`, browser profiles) always ask, except in “No limits”. An older Pokko Nest simply doesn't get these tools, and the Pok tells you to update it.

Pokko Nest keeps running near the clock when you close its window, and shows a notification when a Pok waits for your approval or for you in its browser.

### Tools made by your Poks

Something done successfully in the browser can become a tool: “save that”. Your Pok shows you the steps, you approve, and next time it does it all in one go (`outil_find_an_article`, with the search as a parameter). All your Poks that have a computer can use it, and the list is on the Computers page.

Replaying a tool follows the computer's mode: in “Auto”, it stops at a button that sends, pays or deletes. If the site changes, the Pok takes over by hand.

### Teach a task

You can also show a task yourself. On the **Computers** page, **Teach a task**: enter the page where it starts and the
Pokko Nest browser window opens, with a small red “Watching and learning” note. Do the task once, as usual, then come back
and click **Finish**. Open-Pokko lists what it saw (pages, clicks, text typed): name the tool, and for each text you typed,
say whether it changes each time (a search, a name…). The tool is created, and all your Poks that have a computer can use
it, like the ones they make themselves.

Your passwords are never recorded: the browser keeps your session. Use the page's own links and buttons (typing a new
address in the middle isn't recorded). Replaying follows the computer's mode, as above. Requires an up-to-date Pokko Nest (newer than 0.1.1)
(Linux and macOS, like the browser).

### Connectors that set themselves up

Ask “connect GitHub for me” and click **Let's go**: the browser opens, you sign in if needed, and the rest happens on its own (the key is created, collected and connected). For Notion, Linear and Brave Search, you create the key yourself in the window, and it is picked up as soon as it appears.

### Google (OAuth2)

“Connect Google Calendar” (or Gmail, or Google Drive): your Pok does the setup in the Google Cloud console (project, API, consent screen, OAuth credentials). You sign in and click “Allow”. It does the clicking. Google's console changes often: when the script no longer recognises a page, your Pok's model reads it and picks the next step (never a button that deletes or touches billing), and as a last resort a bubble tells you what to do. The details of each attempt are in `data/google-setup.log`.

If Google refuses to publish the application, the Pok adds you as a tester of your own app. It works just the same, but Google then cuts access after 7 days: you'll have to connect the service again. The first time takes a few minutes; the next Google services, a few seconds.

#### Several Google accounts

Give the addresses in one go: “Connect jo@gmail.com and jo.pro@gmail.com, I want to follow both”. Your Pok sets everything up, including the testers when Google asks for them, then gives you **one link per account**. Open each link on any device, pick that account and click “Allow”. You get a notification each time one is connected.

- A link works for 24 hours, once, and only for its own address: picking another account is refused.
- If your Open-Pokko has an `https://` address, Google brings you straight back. Otherwise the link opens a small page: at the end you copy an address and paste it there.
- Your Poks then read all the accounts at once (“any new mail?”) and always ask which one before writing or sending.
- The first time needs a computer with “Browser” on, to set up Google Cloud. Google has no API for that part.
- A work or school account may be blocked by its administrator.

Google refuses sign-ins in a driven browser. For that step, Pokko Nest therefore opens an ordinary window: sign in, close it, and the Pok carries on. The session is kept, so you only do it once.

The calendar can be read and changed (every change asks for your approval). For Gmail and Drive, see [Google: writing](connectors.md#google-writing).

More generally, as soon as a Pok lands on a sign-in page, it calls you and carries on by itself once you're signed in. It never reads the key: the server replaces it with a marker before sending the page to the model. This holds for the key formats of common services; a key in an unknown format would be visible.

### Mouse and keyboard

The **Mouse and keyboard** switch in Pokko Nest lets your Poks see your screen and control it. Your system asks for your permission, and you can cut it off at any time.

Careful: screenshots of your screen go to your AI provider, and a Pok holding the mouse can do everything you can do. It needs a model that reads images, and a single screen for now.

## Giving the computer to a Pok

In its notebook, turn on **Computer**. With several computers, choose which one: a Pok limited to its burrow can't touch your PC.

## Good to know

The computer calls the server, never the other way round: no port to open. The computer is what enforces the mode.

Team members and guests on Discord never have access to your computers.

Anyone who can sign in to your account can use a connected computer: choose a good password and serve your instance over HTTPS.
