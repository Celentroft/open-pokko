# Voice

[Français](fr/voice.md)

Talk to a Pok through the microphone, and hear it answer. Free, on your machine, nothing goes to a third party.

Voice is a separate service, **Pokko Chirp** (`open-pokko/chirp`): it reads text aloud (Kokoro and Piper, natural French and English voices) and transcribes yours (Whisper). Open-Pokko ships with none of it, so it weighs nothing until you turn it on.

| | |
|---|---|
| Idle | nothing: the models unload after 5 minutes without a request |
| Running | up to 2.6 GB of memory while the Poks talk and listen with several voices, no graphics card |
| To download | about 1 GB: 235 MB of image (870 MB on disk) and 750 MB of models |

## Connecting it

**In one click**: open [The house](installation.md#the-poks-house), then **Install the voice**. The token is made, stored and connected for you.

**By hand**:

1. Start Chirp (`docker compose up -d` in its repository, port 8000).
2. In Open-Pokko: Settings → **Voice**, paste the address (e.g. `http://127.0.0.1:8000/v1`) and the token, if you set one. Open-Pokko checks that it answers.

## Using it

- The **microphone** button in the message bar: speak, it stops by itself after a silence, and your message is sent transcribed.
- **Read answers aloud**, in the chat's **…** menu: the Pok reads its answers. If you spoke to it, it always answers out loud.
- Each Pok has **its own voice** (set in its card, with “Listen”). If you don't choose, it is picked from its name.

The microphone needs a secure page (`https://` or `localhost`), as in any browser. Without Chirp, reading falls back to the browser's voice.

The text is cleaned up first: no code, no addresses, no formatting read aloud.

## Speech recognition in the cloud (Groq, OpenAI)

No Chirp? Settings → **Voice** → *Speech recognition in the cloud*: pick **Groq** (`whisper-large-v3-turbo`) or **OpenAI** (`whisper-1`), paste your API key and plug it in. Open-Pokko checks the key and that the model exists. It then transcribes what you **dictate** with the microphone. Your audio leaves your machine for that service; the **wake phrase** and hands-free listening stay on your own Chirp (nothing is sent to the cloud without you pressing the microphone).

## Hands-free (“Hey Akali”)

1. On a Pok's card, turn on **Answer to its name**. The suggested phrase is “Hey” followed by its name; you can change it.
2. Click **the ear**, at the bottom left, to turn on hands-free.
3. Say “Hey Akali, what's the weather like in Lyon?”. Akali appears full size and listens, shows what it understood, then takes you to its chat, where it works and answers out loud. If you only say “Hey Akali”, you have 8 seconds to ask your question. Escape or a click cancels.

In **Pokko Nest**, the window comes to the front when called (on Wayland, the Nest goes through XWayland for that). A browser doesn't let a page do this.

### The conversation

After the call, you stay in a **voice conversation** with this Pok: speak without repeating its name, it answers out loud then listens again. A bar at the top shows where it is (your turn, transcribing, thinking, speaking), with **Interrupt** to cut it off and **End**. You can also say “stop”, “that's all” or “goodbye”, press Escape, or leave its chat. Calling another Pok switches to that one.

You're allowed to hesitate: it waits for 2 seconds of silence, and if your sentence is left hanging (“I'd like the…”, “and um”), it holds it for up to 5 seconds to add what comes next.

There is no time limit: as long as the conversation is open, **everything said within reach of the microphone is sent to it**. End it when you're talking to someone else.

It is off until you turn it on. Once on, the browser listens continuously, but only the parts where someone speaks are transcribed, by your voice server. Outside a conversation, nothing is sent to a Pok without the wake phrase. The page must stay open.

Every sentence heard in the room is transcribed to look for the wake phrase: in a noisy place (TV, conversation), the processor works a lot.
