import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiChunk, AiErrorCode, AiRequest, ProviderId } from '../contracts/ai.ts';
import { AI_FIRST_BYTE_TIMEOUT_MS } from '../contracts/limits.ts';
import { isAiError, loadAiClient } from './index.ts';

const KEY = 'sk-test-SECRET-123';
const REQUEST: AiRequest = { model: 'm-1', system: 'sys', prompt: 'merhaba', maxTokens: 100 };
const TEXT = 'Şüphesiz, ağaç gölgesi 🌳';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sse = (...events: unknown[]) =>
  events.map((e) => `event: x\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join('');

function streamOf(text: string, size = 1e6, close = true): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at < bytes.length) controller.enqueue(bytes.slice(at, (at += size)));
      else if (close) controller.close();
      else return new Promise(() => {});
      return undefined;
    },
  });
}

function fake(...responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return responses[calls.length - 1] ?? responses[0];
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

async function collect(provider: ProviderId, fn: typeof fetch, signal = new AbortController().signal) {
  const client = await loadAiClient(provider, KEY, { fetch: fn });
  const chunks: AiChunk[] = [];
  for await (const chunk of client.stream(REQUEST, signal)) chunks.push(chunk);
  return chunks;
}

const textOf = (chunks: AiChunk[]) => chunks.map((c) => (c.type === 'text' ? c.text : '')).join('');

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => { throw new Error('expected a failure'); },
    (e: unknown) => e,
  );
  if (!isAiError(error)) throw new Error(`not an AiError: ${String(error)}`);
  const dump = JSON.stringify(error, Object.getOwnPropertyNames(error));
  expect(dump).not.toContain('SECRET');
  return error;
}

const anthropicStream = (stop: string) => sse(
  { type: 'message_start', message: {} },
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'gizli' } },
  { type: 'ping' },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: TEXT } },
  { type: 'message_delta', delta: { stop_reason: stop } },
  { type: 'message_stop' },
);
const openaiStream = (last: object) => sse(
  { type: 'response.created', response: {} },
  { type: 'response.output_text.delta', delta: TEXT },
  last,
);
const googlePart = (parts: object[], finishReason?: string) => ({
  candidates: [{ content: { parts }, finishReason }],
});
const googleStream = (reason: string) => sse(
  googlePart([{ text: 'gizli', thought: true }]),
  googlePart([{ text: TEXT }]),
  googlePart([{ text: '', thoughtSignature: 'x' }], reason),
);

// chat/completions sağlayıcıları chat.test.ts içinde sınanır.
type Native = Extract<ProviderId, 'anthropic' | 'openai' | 'google'>;
const HAPPY: Record<Native, string> = {
  anthropic: anthropicStream('end_turn'),
  openai: openaiStream({ type: 'response.completed', response: {} }),
  google: googleStream('STOP'),
};

describe('stream', () => {
  it.each(Object.keys(HAPPY) as Native[])('%s: survives any byte boundary', async (provider) => {
    for (const size of [1, 2, 3, 7, 1e6]) {
      const chunks = await collect(provider, fake(new Response(streamOf(HAPPY[provider], size))).fn);
      expect(textOf(chunks)).toBe(TEXT);
      expect(chunks.at(-1)).toEqual({ type: 'end', truncated: false });
    }
  });

  it.each([
    ['anthropic', 'https://api.anthropic.com/v1/messages', 'x-api-key', KEY],
    ['openai', 'https://api.openai.com/v1/responses', 'Authorization', `Bearer ${KEY}`],
    ['google', 'https://generativelanguage.googleapis.com/v1beta/models/m-1:streamGenerateContent?alt=sse', 'x-goog-api-key', KEY],
  ] as const)('%s: sends the key only in its header', async (provider, url, header, value) => {
    const { fn, calls } = fake(new Response(HAPPY[provider]));
    await collect(provider, fn);
    const [call] = calls;
    expect(call?.url).toBe(url);
    expect((call?.init.headers as Record<string, string>)[header]).toBe(value);
    expect(call?.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    expect(String(call?.init.body)).not.toContain('SECRET');
    expect(String(call?.init.body)).not.toContain('temperature');
    // Akıl yürütme payı görünen yanıtın bütçesine eklenir.
    expect(String(call?.init.body)).toMatch(/(max_tokens|max_output_tokens|maxOutputTokens)":14100/);
  });

  it.each([
    ['anthropic', anthropicStream('max_tokens')],
    ['openai', openaiStream({ type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' } } })],
    ['google', googleStream('MAX_TOKENS')],
  ] as const)('%s: reports truncation', async (provider, body) => {
    expect((await collect(provider, fake(new Response(body)).fn)).at(-1)).toEqual({ type: 'end', truncated: true });
  });

  it.each<[ProviderId, string, AiErrorCode]>([
    ['anthropic', anthropicStream('refusal'), 'refused'],
    ['anthropic', sse({ type: 'error', error: { type: 'overloaded_error', message: KEY } }), 'overloaded'],
    ['openai', sse({ type: 'response.refusal.delta', delta: 'no' }), 'refused'],
    ['openai', openaiStream({ type: 'response.incomplete', response: { incomplete_details: { reason: 'content_filter' } } }), 'refused'],
    ['openai', openaiStream({ type: 'response.failed', response: { error: { code: 'server_error', message: KEY } } }), 'overloaded'],
    ['openai', sse({ type: 'error', code: 'rate_limit_exceeded', message: KEY }), 'rate-limit'],
    ['google', googleStream('SAFETY'), 'refused'],
    ['google', sse({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }), 'refused'],
    ['google', sse({ error: { code: 503, status: 'UNAVAILABLE' } }), 'overloaded'],
    ['google', googleStream('MALFORMED_FUNCTION_CALL'), 'bad-response'],
    ['openai', 'data: {not json\n\n', 'bad-response'],
    ['anthropic', sse({ type: 'message_start' }), 'network'],
  ])('%s: maps a mid-stream failure to %#', async (provider, body, code) => {
    expect((await failure(collect(provider, fake(new Response(body)).fn))).code).toBe(code);
  });

  it.each<[ProviderId, number, unknown, AiErrorCode]>([
    ['anthropic', 401, { error: { type: 'authentication_error', message: KEY } }, 'invalid-key'],
    ['anthropic', 401, { error: { type: 'authentication_error', message: 'CORS requests are not allowed for this Organization' } }, 'no-access'],
    ['anthropic', 402, { error: { type: 'billing_error' } }, 'quota'],
    ['anthropic', 400, { error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits.' } }, 'quota'],
    ['anthropic', 429, { error: { type: 'rate_limit_error', details: { error_code: 'enforced_spend_limit_reached' } } }, 'quota'],
    ['anthropic', 403, { error: { type: 'permission_error' } }, 'no-access'],
    ['anthropic', 404, { error: { type: 'not_found_error' } }, 'model-not-found'],
    ['anthropic', 529, { error: { type: 'overloaded_error' } }, 'overloaded'],
    ['anthropic', 400, { error: { type: 'invalid_request_error' } }, 'unknown'],
    ['openai', 401, { error: { code: 'invalid_api_key', message: `Incorrect API key provided: ${KEY}` } }, 'invalid-key'],
    ['openai', 403, { error: { code: 'unsupported_country_region_territory' } }, 'no-access'],
    ['openai', 404, { error: { code: 'model_not_found' } }, 'model-not-found'],
    ['openai', 429, { error: { type: 'insufficient_quota', code: null } }, 'quota'],
    ['openai', 429, { error: { code: 'project_spend_limit_exceeded' } }, 'quota'],
    ['openai', 429, { error: { code: 'rate_limit_exceeded' } }, 'rate-limit'],
    ['openai', 503, { error: { code: 'server_is_overloaded' } }, 'overloaded'],
    ['google', 400, { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }, 'invalid-key'],
    ['google', 400, [{ error: { status: 'FAILED_PRECONDITION' } }], 'no-access'],
    ['google', 402, { error: { status: 'RESOURCE_EXHAUSTED' } }, 'quota'],
    ['google', 403, { error: { status: 'PERMISSION_DENIED' } }, 'no-access'],
    ['google', 404, { error: { status: 'NOT_FOUND' } }, 'model-not-found'],
    ['google', 429, { error: { details: [{ violations: [{ quotaId: 'RequestsPerDayPerProject' }] }] } }, 'quota'],
    ['google', 500, 'oops', 'overloaded'],
  ])('%s: maps HTTP %i %j to %s', async (provider, status, body, code) => {
    const { fn, calls } = fake(json(body, status));
    expect((await failure(collect(provider, fn))).code).toBe(code);
    expect(calls).toHaveLength(1); // yeniden deneme yok
  });

  it('reads the retry delay', async () => {
    const wait = async (provider: ProviderId, response: Response) =>
      (await failure(collect(provider, fake(response).fn))).retryAfterMs;
    expect(await wait('anthropic', json({}, 429, { 'retry-after': '12' }))).toBe(12_000);
    expect(await wait('openai', json({}, 429, { 'retry-after-ms': '250' }))).toBe(250);
    const info = { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '17s' };
    expect(await wait('google', json({ error: { details: [info] } }, 429))).toBe(17_000);
    expect(await wait('openai', json({}, 429))).toBeNull();
  });

  it('tells offline from other network failures and drops the original error', async () => {
    const broken = (async () => { throw new TypeError(`bad header ${KEY}`); }) as typeof fetch;
    expect((await failure(collect('openai', broken))).code).toBe('network');
    vi.stubGlobal('navigator', { onLine: false });
    expect((await failure(collect('openai', broken))).code).toBe('offline');
  });

  it('reports a connection that drops mid-stream', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulls++) controller.error(new TypeError('reset'));
        else controller.enqueue(new TextEncoder().encode(sse({ type: 'message_start' })));
      },
    });
    expect((await failure(collect('anthropic', fake(new Response(body)).fn))).code).toBe('network');
  });

  it('rejects a key that cannot go into a header without calling fetch', async () => {
    const { fn, calls } = fake(json({}));
    const client = await loadAiClient('openai', 'SECRET anahtarı', { fetch: fn });
    expect((await failure(client.listModels(new AbortController().signal))).code).toBe('invalid-key');
    expect(calls).toHaveLength(0);
  });

  it('does not call fetch when already cancelled', async () => {
    const { fn, calls } = fake(json({}));
    expect((await failure(collect('openai', fn, AbortSignal.abort()))).code).toBe('cancelled');
    expect(calls).toHaveLength(0);
  });

  it('cancels while waiting for more data', async () => {
    const abort = new AbortController();
    const first = sse({ type: 'response.output_text.delta', delta: 'a' });
    const client = await loadAiClient('openai', KEY, { fetch: fake(new Response(streamOf(first, 1e6, false))).fn });
    const run = (async () => {
      for await (const chunk of client.stream(REQUEST, abort.signal)) {
        expect(chunk).toEqual({ type: 'text', text: 'a' });
        setTimeout(() => abort.abort(), 0);
      }
    })();
    expect((await failure(run)).code).toBe('cancelled');
  });

  it('aborts the request when the consumer stops early', async () => {
    const { fn, calls } = fake(new Response(HAPPY.openai));
    const client = await loadAiClient('openai', KEY, { fetch: fn });
    for await (const _ of client.stream(REQUEST, new AbortController().signal)) break;
    expect(calls[0]?.init.signal?.aborted).toBe(true);
  });

  it.each(['headers', 'body'])('times out when the first byte of the %s never comes', async (stage) => {
    vi.useFakeTimers();
    const hanging = ((_: string, init: RequestInit) =>
      stage === 'body'
        ? Promise.resolve(new Response(streamOf('', 1, false)))
        : new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))
    ) as typeof fetch;
    const result = failure(collect('anthropic', hanging));
    await vi.advanceTimersByTimeAsync(AI_FIRST_BYTE_TIMEOUT_MS);
    expect((await result).code).toBe('network');
  });

  it('does not time out once bytes have arrived', async () => {
    vi.useFakeTimers();
    let push!: (text: string) => void;
    const body = new ReadableStream<Uint8Array>({
      start(controller) { push = (text) => controller.enqueue(new TextEncoder().encode(text)); },
    });
    const result = collect('openai', fake(new Response(body)).fn);
    await vi.advanceTimersByTimeAsync(0);
    push(': keep-alive\n\n');
    await vi.advanceTimersByTimeAsync(AI_FIRST_BYTE_TIMEOUT_MS * 2);
    push(HAPPY.openai);
    expect(textOf(await result)).toBe(TEXT);
  });
});

describe('listModels', () => {
  const models = async (provider: ProviderId, fn: typeof fetch) =>
    (await loadAiClient(provider, `  ${KEY}\n`, { fetch: fn })).listModels(new AbortController().signal);

  it('anthropic: follows pages, newest first', async () => {
    const { fn, calls } = fake(
      json({ data: [{ id: 'old', display_name: 'Old', created_at: '2025-01-01T00:00:00Z' }], has_more: true, last_id: 'old' }),
      json({ data: [{ id: 'new', display_name: 'New', created_at: '2026-01-01T00:00:00Z' }], has_more: false }),
    );
    expect(await models('anthropic', fn)).toEqual([{ id: 'new', label: 'New' }, { id: 'old', label: 'Old' }]);
    expect(calls[1]?.url).toBe('https://api.anthropic.com/v1/models?limit=1000&after_id=old');
    expect((calls[0]?.init.headers as Record<string, string>)['x-api-key']).toBe(KEY);
  });

  it('openai: drops models that cannot produce text, keeps unknown ones', async () => {
    const ids = ['gpt-4o', 'text-embedding-3-large', 'tts-1', 'whisper-1', 'dall-e-3', 'gpt-image-1',
      'gpt-4o-realtime-preview', 'omni-moderation-latest', 'davinci-002', 'something-new', 'o9'];
    const data = ids.map((id, created) => ({ id, created }));
    expect((await models('openai', fake(json({ data })).fn)).map((m) => m.id)).toEqual(['o9', 'something-new', 'gpt-4o']);
  });

  it('google: keeps generateContent text models in provider order', async () => {
    const model = (name: string, ...methods: string[]) => ({ name: `models/${name}`, supportedGenerationMethods: methods });
    const { fn, calls } = fake(
      json({ models: [model('g-pro', 'generateContent'), model('g-embedding-1', 'embedContent')], nextPageToken: 't' }),
      json({ models: [model('g-flash-tts', 'generateContent'), model('g-flash-image', 'generateContent'), model('g-flash', 'generateContent')] }),
    );
    expect((await models('google', fn)).map((m) => m.id)).toEqual(['g-pro', 'g-flash']);
    expect(calls[1]?.url).toContain('pageToken=t');
    expect(calls.every((c) => !c.url.includes('SECRET'))).toBe(true);
  });

  it('maps a rejected key', async () => {
    expect((await failure(models('openai', fake(json({}, 401)).fn))).code).toBe('invalid-key');
  });

  it('maps a body that is not JSON', async () => {
    expect((await failure(models('openai', fake(new Response('<html>')).fn))).code).toBe('bad-response');
  });
});
