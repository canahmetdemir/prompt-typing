# Prompt Typing

Practise telling an AI what you want, in your own words.

You get an everyday situation, write a prompt for it, mark what each sentence does, and see what you forgot to say next to a good example. No account, no backend, no API key needed. The interface and all 30 tasks are in English and Turkish.

![Comparing your own prompt with an example, part by part. The missing part is shown as a dashed box.](docs/images/compare.png)

## A round

1. **Warm up (optional).** Type a good example from the same topic. You get speed, accuracy, rhythm and the words you hesitated on.
2. **Write.** Read a real-life situation and write your own prompt. Drafts are saved as you type.
3. **Mark.** Give each sentence a colour: what to do, situation, result you want, tone and form, limits.
4. **Compare.** Your prompt and an example side by side, split into the same parts. A part you did not mark stays empty.
5. **Ask an AI (optional).** Get comments, revise, then run both versions and see how the answer changes.

![Marking sentences by what they say](docs/images/mark.png)

There are no scores. Many different prompts can do the same job, and models would grade the same text differently, so the app shows comments and examples instead of a number.

## Bring your own AI

Everything except the last step works without a key. You can also copy the review text into the chat app you already use.

| Source | How it connects |
| :--- | :--- |
| Claude, OpenAI, Gemini, OpenRouter, Groq, Mistral | Your key, straight from your browser |
| vLLM, Ollama, LM Studio or another OpenAI-compatible server | Its address; a key is optional |
| NVIDIA | Your key, only when you run the app on your own computer |

- Requests are sent only when you press a button, and the provider bills your account.
- The key is forgotten when the tab closes unless you choose to keep it on the device. It is never written to exports or URLs.
- A key stored in a browser can never be completely safe. Use a separate key with a spending limit.

NVIDIA does not accept calls from browsers, so the web server has to pass them on. This relay stores nothing, is off by default, and is turned on only by the local `compose.yml` (`NVIDIA_RELAY=on`).

## Run it

With Docker:

```sh
docker compose up --build    # http://127.0.0.1:8088
```

The page may reach your own AI server on `localhost` or `127.0.0.1`. To allow another address, add it to the content security policy:

```sh
EXTRA_CONNECT_SRC="http://192.168.1.20:8000" docker compose up --build
```

That server must allow requests from the page's origin (CORS). vLLM does by default; Ollama may need `OLLAMA_ORIGINS`.

For development you need Node.js 24:

```sh
npm ci
npm run dev                  # http://localhost:5173
npm run check                # all checks, then browser tests against the container
npm run test:e2e             # browser tests only, Firefox included
docker compose down          # stop the container the checks leave running
```

The browser tests need `npx playwright install` once. Run `npm run check` before pushing; there is no hosted CI.

## How it is built

Svelte 5, TypeScript and Vite, served as static files by a single read-only Caddy container.

- **Your data stays with you.** Attempts and results live in the browser (IndexedDB). You can export, import or delete them.
- **Works offline** after the first visit, except for the AI step.
- **Light.** The first load is under 60 KB of compressed JavaScript, enforced by `npm run check`. Fonts are bundled; there are no third-party scripts.
- **Tested** with unit tests and with browser and accessibility checks in Chromium, Firefox and WebKit.

```text
content/tasks/     the 30 practice tasks, one Markdown file each, both languages
src/engine/        typing measurement for the warm-up
src/domain/        sentence splitting, marks, task selection, history
src/ai/            provider adapters, key storage, review prompt
src/connect/       connecting a provider
src/ui/            design tokens and shared components
src/features/      the screens
docs/              project and architecture notes (Turkish)
```

To add a task, copy a file in `content/tasks/<topic>/`; `npm run content` checks its format, length and wording. The format is described in section 7 of [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licence

Code: [MIT](LICENSE). Tasks and example prompts: [CC BY 4.0](content/LICENSE.md). Fonts: Bricolage Grotesque and Schibsted Grotesk, SIL Open Font License.
