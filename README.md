# Prompt Typing

Practice telling an AI what you want, in your own words.

You get an everyday situation, write a prompt for it, and compare it with a good example. A short warm-up lets you type an example from the same topic first. If you like, connect your own Claude, OpenAI or Gemini API key to get comments on your prompt or to run it and see what the model returns.

> Work in progress. The core is being built; the screens are not finished yet.

## How it works

- **No backend and no account.** The app is static files. Results stay in your browser.
- **Works without an API key.** Comparison, the checklist and typing statistics never need one. You can also copy a review request into the chat app you already use.
- **Your key, your provider.** With a key, the browser calls the provider directly and only when you press a button. The key is forgotten when the tab closes unless you choose to keep it on the device. Use a separate key with a spending limit.
- **Comments, not scores.** There is no single correct prompt.

The interface and the tasks are in Turkish and English.

## Development

Requires Node.js 24.

```sh
npm ci
npm run dev        # http://localhost:5173
npm run typecheck && npm run lint && npm test
```

Run the production container locally:

```sh
docker compose up --build    # http://127.0.0.1:8088
```

Built with Svelte 5, TypeScript and Vite, served by Caddy. Design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (Turkish).

## Licence

Code: [MIT](LICENSE). Tasks and example prompts: [CC BY 4.0](content/LICENSE.md).
