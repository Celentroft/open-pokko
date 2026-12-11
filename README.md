<p align="center">
  <img src="assets/banner.png" alt="Open-Pokko: self-hosted AI agents with personalities" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ff7a59?style=flat-square" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A524-5fd6a0?style=flat-square" alt="Node 24 or later">
  <img src="https://img.shields.io/badge/dependencies-0-ffc05c?style=flat-square" alt="No dependencies">
  <img src="https://img.shields.io/badge/status-early-8aa4ff?style=flat-square" alt="Early stage">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-a-pok-can-do">Features</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

A **Pok** is a small AI agent that lives on your machine. It has a name and a personality, remembers what you tell it, and asks before doing anything sensitive. The goal: a whole crew of them, each with its own computer, working and bickering together.

> [!NOTE]
> Open-Pokko is just hatching. Today you can chat with one Pok in your terminal. See the [roadmap](#roadmap) for what's next.

## Quick start

You need [Node.js](https://nodejs.org) 24 or later. There is nothing to install.

```bash
git clone https://github.com/open-pokko/open-pokko.git
cd open-pokko
```

With a local model through [Ollama](https://ollama.com):

```bash
POKKO_MODEL=<model-name> npm start
```

With any OpenAI-compatible API:

```bash
POKKO_BASE_URL=https://api.example.com/v1 \
POKKO_API_KEY=<your-key> \
POKKO_MODEL=<model-name> \
npm start
```

Then just talk:

```text
Chatting with Pip (<model-name>). Ctrl+C to quit.

you > remember that I like short answers
Pip >
  [remember]
Got it. Short it is.
```

Want a different name? `npm start -- Mochi`

## What a Pok can do

| | |
|---|---|
| 🧠 **Remembers** | Facts stick across conversations. Each Pok has its own memory. |
| ✋ **Asks first** | Sensitive actions, like erasing a memory, wait for your yes. |
| 🔌 **Any model** | Local or hosted, as long as it speaks the OpenAI API. |
| 🩹 **Copes with quirky models** | Tool calls written as plain text still run. Rate limits are retried. |
| 🏠 **Stays home** | History and memories live in a SQLite file on your machine. Messages go only to the model provider you choose. |

## Meet the crew

<table align="center">
  <tr>
    <td align="center"><img src="assets/pip.svg" width="72" alt=""><br><b>Pip</b></td>
    <td align="center"><img src="assets/mochi.svg" width="72" alt=""><br><b>Mochi</b></td>
    <td align="center"><img src="assets/zuzu.svg" width="72" alt=""><br><b>Zuzu</b></td>
    <td align="center"><img src="assets/bip.svg" width="72" alt=""><br><b>Bip</b></td>
  </tr>
</table>

## Configuration

| Variable | Required | Default | Description |
|---|---|---|---|
| `POKKO_MODEL` | yes | | Model name |
| `POKKO_BASE_URL` | no | `http://localhost:11434/v1` | OpenAI-compatible endpoint |
| `POKKO_API_KEY` | no | | API key, if your provider needs one |
| `POKKO_DATA_DIR` | no | `~/.open-pokko` | Where history and memories are stored |

## Roadmap

- [x] **Core**: any model, tools, memory, approvals
- [ ] **A computer for each Pok**: an isolated Docker container with a shell and files
- [ ] **Routines**: tasks a Pok runs on its own schedule
- [ ] **The crew**: group chats between Poks
- [ ] **Discord**: your Poks in your server

## Contributing

Ideas, issues and pull requests are welcome.

```bash
npm test
```

```text
src/
├── cli.js            terminal chat
├── conversation.js   one message → one reply, tools included
├── provider.js       OpenAI-compatible streaming client
├── tools.js          what a Pok can do, and what needs approval
├── text-calls.js     parser for tool calls written as text
└── db.js             SQLite storage
```

## License

[MIT](LICENSE)
