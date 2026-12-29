import { describe, expect, it } from 'vitest';
import type { AiChunk, AiErrorCode, AiRequest, ProviderId } from '../contracts/ai.ts';
import { isAiError, loadAiClient, normalizeServerUrl, PROVIDERS } from './index.ts';

const KEY = 'test-SECRET-123';
const BASE = 'http://localhost:8000/v1';
const REQUEST: AiRequest = { model: 'm-1', system: 'sys', prompt: 'merhaba', maxTokens: 100 };
const CHAT = ['nvidia', 'openrouter', 'groq', 'mistral', 'custom'] as const;

const data = (...events: unknown[]) =>
  events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
const delta = (content: unknown, finish: string | null = null, extra: object = {}) =>
  ({ choices: [{ delta: { content, ...extra }, finish_reason: finish }] });

function body(text: string, size = 1e6): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at < bytes.length) controller.enqueue(bytes.slice(at, (at += size)));
      else controller.close();
    },
  });
}

function fake(...responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return responses[Math.min(calls.length, responses.length) - 1]!;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(value), { status, headers });

const client = (provider: ProviderId, fn: typeof fetch, key = KEY) =>
  loadAiClient(provider, key, { fetch: fn, baseUrl: BASE });

async function collect(provider: ProviderId, response: Response, request = REQUEST) {
  const chunks: AiChunk[] = [];
  const signal = new AbortController().signal;
  for await (const chunk of (await client(provider, fake(response).fn)).stream(request, signal)) chunks.push(chunk);
  return chunks;
}

const textOf = (chunks: AiChunk[]) => chunks.map((c) => (c.type === 'text' ? c.text : '')).join('');
const run = async (sse: string, size?: number) => collect('custom', new Response(body(sse, size)));

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(() => { throw new Error('expected a failure'); }, (e: unknown) => e);
  if (!isAiError(error)) throw new Error(`not an AiError: ${String(error)}`);
  expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain('SECRET');
  return error;
}

describe('chat request', () => {
  it.each([
    ['nvidia', '/relay/nvidia/v1/chat/completions', 'max_tokens'],
    ['openrouter', 'https://openrouter.ai/api/v1/chat/completions', 'max_tokens'],
    ['groq', 'https://api.groq.com/openai/v1/chat/completions', 'max_completion_tokens'],
    ['mistral', 'https://api.mistral.ai/v1/chat/completions', 'max_tokens'],
    ['custom', `${BASE}/chat/completions`, null],
  ] as const)('%s: address, header and limit field', async (provider, url, field) => {
    const { fn, calls } = fake(new Response(data(delta('a', 'stop'))));
    for await (const _ of (await client(provider, fn)).stream(REQUEST, new AbortController().signal)) void _;
    expect(calls[0]!.url).toBe(url);
    expect(calls[0]!.init.headers).toMatchObject({ Authorization: `Bearer ${KEY}` });
    expect(calls[0]!.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      model: 'm-1', stream: true,
      messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'merhaba' }],
      ...(field ? { [field]: 6100 } : {}),
    });
  });

  it('sends only the user message without a system prompt, and no header without a key', async () => {
    const { fn, calls } = fake(new Response(data(delta('a', 'stop'))));
    const own = await client('custom', fn, '');
    for await (const _ of own.stream({ ...REQUEST, system: null }, new AbortController().signal)) void _;
    expect(calls[0]!.init.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(String(calls[0]!.init.body)).messages).toEqual([{ role: 'user', content: 'merhaba' }]);
  });

  it('needs a key everywhere but on your own server, and an address there', async () => {
    const signal = new AbortController().signal;
    const { fn, calls } = fake(json({ data: [] }));
    for (const provider of CHAT.slice(0, 4)) {
      expect((await failure((await client(provider, fn, '')).listModels(signal))).code).toBe('invalid-key');
    }
    const nowhere = await loadAiClient('custom', '', { fetch: fn });
    expect((await failure(nowhere.listModels(signal))).code).toBe('network');
    expect(calls).toHaveLength(0);
  });
});

describe('chat stream', () => {
  const thought = data(
    delta('', null, { reasoning: 'gizli', reasoning_content: 'gizli' }),
    delta('\n<think>\nuzun düşünce </th'), delta('ink>\n\n'), delta('Şüphesiz '), delta('<think> 🌳'),
    delta(null, 'stop'), '[DONE]',
  );

  it('drops a leading think block however the bytes and tags are split', async () => {
    for (const size of [1, 2, 3, 7, 1e6]) {
      expect(textOf(await run(thought, size))).toBe('Şüphesiz <think> 🌳');
    }
    const tiny = [...'<think>x</think>ok'].map((c) => delta(c));
    expect(textOf(await run(data(...tiny, '[DONE]')))).toBe('ok');
  });

  it('keeps text that only looks like the start of a tag', async () => {
    expect(textOf(await run(data(delta('<thi'), delta('ng>'), '[DONE]')))).toBe('<thing>');
    expect(textOf(await run(data(delta('<thi', 'stop'))))).toBe('<thi');
  });

  it('gives no text for a block that never closes', async () => {
    expect(await run(data(delta('<think>uzun'), delta(' uzun', 'length')))).toEqual([{ type: 'end', truncated: true }]);
  });

  it('reads content sent as parts', async () => {
    const parts = [{ type: 'thinking', thinking: [] }, { type: 'text', text: 'ok' }];
    expect(textOf(await run(data(delta(parts, 'stop'))))).toBe('ok');
  });

  it.each([['stop', false], ['length', true], ['model_length', true]])('ends on %s', async (reason, truncated) => {
    expect((await run(data(delta('a', reason)))).at(-1)).toEqual({ type: 'end', truncated });
  });

  it('accepts [DONE] without a reason, but not a silent close', async () => {
    expect((await run(data(delta('a'), '[DONE]'))).at(-1)).toEqual({ type: 'end', truncated: false });
    expect((await failure(run(data(delta('a'))))).code).toBe('network');
  });

  it.each<[unknown, AiErrorCode]>([
    [delta('', 'content_filter'), 'refused'],
    [{ error: { message: KEY, code: 502 }, choices: [{ delta: {}, finish_reason: 'error' }] }, 'overloaded'],
    [{ error: { message: KEY, code: 429 } }, 'rate-limit'],
    [{ error: { message: KEY, code: 402 } }, 'quota'],
    [{ error: KEY }, 'unknown'],
    [{ object: 'error', message: KEY, code: 500 }, 'overloaded'],
    [delta('', 'error'), 'overloaded'],
  ])('maps a mid-stream %j', async (event, code) => {
    expect((await failure(run(data(delta('a'), event)))).code).toBe(code);
  });
});

describe('chat errors', () => {
  it.each<[number, BodyInit, AiErrorCode]>([
    [401, JSON.stringify({ status: 401, title: 'Unauthorized', detail: KEY }), 'invalid-key'],
    [404, `404 page not found ${KEY}`, 'model-not-found'],
    [400, JSON.stringify({ error: { message: KEY, type: 'invalid_request_error', code: 'context_length_exceeded' } }), 'unknown'],
    [400, JSON.stringify({ error: { message: KEY, code: 'model_decommissioned' } }), 'model-not-found'],
    [400, JSON.stringify({ object: 'error', message: KEY, code: 400 }), 'unknown'],
    [402, JSON.stringify({ error: { message: KEY, code: 402 } }), 'quota'],
    [403, JSON.stringify({ detail: KEY }), 'no-access'],
    [413, '', 'unknown'],
    [422, JSON.stringify({ detail: [{ msg: KEY }] }), 'unknown'],
    [429, JSON.stringify({ message: KEY }), 'rate-limit'],
    [429, JSON.stringify({ error: { type: 'insufficient_quota', message: KEY } }), 'quota'],
    [498, '{}', 'overloaded'],
    [502, '<html>', 'overloaded'],
  ])('maps HTTP %i %s', async (status, text, code) => {
    expect((await failure(collect('nvidia', new Response(text, { status })))).code).toBe(code);
  });

  it('reads retry-after', async () => {
    expect((await failure(collect('groq', json({}, 429, { 'retry-after': '3' })))).retryAfterMs).toBe(3000);
  });
});

describe('model lists', () => {
  const signal = new AbortController().signal;
  const ids = async (provider: ProviderId, ...responses: Response[]) =>
    (await (await client(provider, fake(...responses).fn)).listModels(signal)).map((m) => m.id);
  const listOf = (names: string[], extra: object = {}) => json({ data: names.map((id) => ({ id, created: 7, ...extra })) });

  it('nvidia: drops what is clearly not a chat model and sorts by name', async () => {
    const other = [
      'bigcode/starcoder2-15b', 'fastino/gliner2-pii', 'nvidia/ai-synthetic-video-detector', 'nvidia/embed-qa-4',
      'nvidia/ising-calibration-1.5-31b', 'nvidia/llama-3.1-nemoguard-8b-topic-control',
      'nvidia/llama-3.1-nemotron-safety-guard-8b-v3', 'nvidia/llama-nemotron-embed-1b-v2', 'nvidia/nvclip',
      'nvidia/riva-translate-4b-instruct-v2', 'perplexity-ai/pplx-decider-v1.3', 'nvidia/nemotron-3.5-decision-8b',
    ];
    const chat = [
      'z-ai/glm-5.3-flash', 'qwen/qwen4-35b-a3b', 'nvidia/nemotron-3-ultra-550b-a55b',
      'moonshotai/kimi-k3.1-pro', 'google/gemma-3-12b-it',
    ];
    expect(await ids('nvidia', listOf([...other, ...chat]))).toEqual([...chat].sort());
  });

  it('groq: drops speech, guard and inactive models', async () => {
    const response = json({ data: [
      { id: 'whisper-large-v3' }, { id: 'meta-llama/llama-prompt-guard-2-86m' }, { id: 'canopylabs/orpheus-v1' },
      { id: 'openai/gpt-oss-safeguard-20b' }, { id: 'old', active: false }, { id: 'llama-3.3-70b', active: true },
    ] });
    expect(await ids('groq', response)).toEqual(['llama-3.3-70b']);
  });

  it('openrouter: checks the key first, filters by output and uses the names', async () => {
    const { fn, calls } = fake(json({ data: {} }), json({ data: [
      { id: 'a/old', name: 'Old', created: 1, architecture: { output_modalities: ['text'] } },
      { id: 'a/new', name: 'New', created: 2 },
      { id: 'a/embed', name: 'Vectors', created: 3, architecture: { output_modalities: ['embeddings'] } },
    ] }));
    const models = await (await client('openrouter', fn)).listModels(signal);
    expect(models).toEqual([{ id: 'a/new', label: 'New' }, { id: 'a/old', label: 'Old' }]);
    expect(calls.map((c) => c.url)).toEqual(['https://openrouter.ai/api/v1/key', 'https://openrouter.ai/api/v1/models']);
  });

  it('openrouter: a rejected key stops before the public list', async () => {
    const { fn, calls } = fake(json({ error: { message: KEY, code: 401 } }, 401));
    expect((await failure((await client('openrouter', fn)).listModels(signal))).code).toBe('invalid-key');
    expect(calls).toHaveLength(1);
  });

  it('mistral: keeps chat models, alphabetically, telling equal names apart', async () => {
    const chat = { completion_chat: true };
    const response = json({ data: [
      { id: 'b-latest', name: 'b-2512', created: 9, capabilities: chat }, { id: 'b-2512', name: 'b-2512', capabilities: chat },
      { id: 'a', name: 'a', created: 1, capabilities: chat }, { id: 'e', capabilities: { completion_chat: false } },
      { id: 'a', name: 'a', capabilities: chat },
    ] });
    const models = await (await client('mistral', fake(response).fn)).listModels(signal);
    expect(models.map((m) => m.label)).toEqual(['a', 'b-2512', 'b-2512 (b-latest)']);
  });

  it('custom: keeps everything', async () => {
    expect(await ids('custom', listOf(['my-embed', 'llama3:8b']))).toEqual(['llama3:8b', 'my-embed']);
  });
});

describe('providers', () => {
  it('lists the eight in order and relays only NVIDIA', () => {
    expect(PROVIDERS.map((p) => p.id)).toEqual(
      ['anthropic', 'openai', 'google', 'nvidia', 'openrouter', 'groq', 'mistral', 'custom']);
    expect(PROVIDERS.filter((p) => p.relayed).map((p) => p.id)).toEqual(['nvidia']);
  });
});

describe('normalizeServerUrl', () => {
  it.each([
    ['localhost:8000', 'http://localhost:8000/v1'],
    ['  http://localhost:8000/  ', 'http://localhost:8000/v1'],
    ['http://localhost:11434/v1/', 'http://localhost:11434/v1'],
    ['https://gpu.example.test/openai/v1', 'https://gpu.example.test/openai/v1'],
    ['127.0.0.1:1234/api', 'http://127.0.0.1:1234/api'],
    ['HTTP://LocalHost:8000', 'http://localhost:8000/v1'],
  ])('%s', (input, out) => expect(normalizeServerUrl(input)).toBe(out));

  it.each([
    '', '   ', 'ftp://host/v1', 'javascript:alert(1)', 'file:///etc/passwd', 'http://user:pw@host/v1', 'user@host:8000',
    'http://host/v1?key=1', 'http://host/v1#x', 'http://host/v1?', 'http://my host', 'http://',
  ])('rejects %j', (input) => expect(normalizeServerUrl(input)).toBeNull());
});
