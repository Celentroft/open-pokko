# Open-Pokko

Self-hosted AI agents with personalities. Meet your **Poks**.

> Early work in progress. Today: chat with one Pok in your terminal, with memory and approvals.

## Quick start

Needs Node 24+. No dependencies.

```bash
# Local model with Ollama
POKKO_MODEL=<model name> npm start

# Any OpenAI-compatible API
POKKO_BASE_URL=https://api.example.com/v1 POKKO_API_KEY=... POKKO_MODEL=... npm start
```

Name your Pok: `npm start -- Mochi`. Data lives in `~/.open-pokko`.

## Roadmap

- [x] Core: any model, tools, memory, approvals
- [ ] A computer for each Pok (isolated Docker container)
- [ ] Routines
- [ ] Group chats between Poks, Discord
