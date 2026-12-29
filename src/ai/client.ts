import type { AiChunk, AiClient, AiError, AiModel, ProviderId } from '../contracts/ai.ts';
import { AI_FIRST_BYTE_TIMEOUT_MS } from '../contracts/limits.ts';
import { type Adapter, type Call, type Json, obj } from './adapter.ts';
import { anthropic } from './anthropic.ts';
import { chatAdapter } from './chat.ts';
import { aiError, isAiError } from './errors.ts';
import { google } from './google.ts';
import { openai } from './openai.ts';
import { readSse } from './sse.ts';

function adapterFor(provider: ProviderId, baseUrl: string | null): Adapter {
  switch (provider) {
    case 'anthropic': return anthropic;
    case 'openai': return openai;
    case 'google': return google;
    default: return chatAdapter(provider, baseUrl);
  }
}

function retryAfterMs(headers: Headers): number | null {
  const ms = Number.parseFloat(headers.get('retry-after-ms') ?? '');
  if (ms >= 0) return Math.ceil(ms);
  const value = headers.get('retry-after');
  if (value === null) return null;
  const seconds = Number(value);
  if (seconds >= 0) return Math.ceil(seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

/** Bir isteğin iptali ve ilk bayt zaman aşımı. */
function watch(signal: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AI_FIRST_BYTE_TIMEOUT_MS);
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  if (signal.aborted) cancel();
  return {
    signal: controller.signal,
    arrived: () => clearTimeout(timer),
    /** Yakalanan her şeyi AiError'a çevirir; asıl hata (istek başlıklarını anabilir) atılır. */
    error(cause: unknown): AiError {
      if (signal.aborted) return aiError('cancelled');
      if (timedOut) return aiError('network');
      if (isAiError(cause)) return cause;
      if (cause instanceof SyntaxError) return aiError('bad-response');
      return aiError(globalThis.navigator?.onLine === false ? 'offline' : 'network');
    },
    close() {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      controller.abort();
    },
  };
}

async function send(adapter: Adapter, fetchFn: typeof fetch, call: Call, signal: AbortSignal): Promise<Response> {
  signal.throwIfAborted();
  const post = call.body !== undefined;
  const response = await fetchFn(call.url, {
    method: post ? 'POST' : 'GET',
    headers: post ? { ...call.headers, 'content-type': 'application/json' } : call.headers,
    ...(post ? { body: JSON.stringify(call.body) } : {}),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal,
  });
  if (response.ok) return response;
  const body: unknown = await response.json().catch(() => null);
  // Gemini akış uçları hatayı tek elemanlı dizi içinde döndürebiliyor.
  const error: Json = obj(Array.isArray(body) ? body[0] : body);
  throw adapter.httpError(response.status, error, retryAfterMs(response.headers));
}

async function* bytes(body: ReadableStream<Uint8Array>, signal: AbortSignal, arrived: () => void) {
  const reader = body.getReader();
  const cancel = () => void reader.cancel().catch(() => {});
  signal.addEventListener('abort', cancel);
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) return;
      arrived();
      yield value;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}

export function createClient(
  provider: ProviderId, key: string, fetchFn: typeof fetch, baseUrl: string | null = null,
): AiClient {
  const adapter = adapterFor(provider, baseUrl);
  const own = provider === 'custom';
  // Başlığa giremeyecek karakter fetch'i anahtarı içeren bir hatayla düşürür.
  const checkKey = () => {
    if (own && !baseUrl) throw aiError('network');
    if (!(own && key === '') && !/^[\x21-\x7e]+$/.test(key)) throw aiError('invalid-key');
  };
  // Kendi sunucusu internet olmadan da çalışır; "çevrimdışı" demek yanıltır.
  const failure = (request: ReturnType<typeof watch>, cause: unknown) => {
    const error = request.error(cause);
    return own && error.code === 'offline' ? aiError('network') : error;
  };

  return {
    provider,

    async listModels(signal) {
      checkKey();
      const models: (AiModel & { created: number })[] = [];
      let cursor: string | null = null;
      const seen = new Set<string>();
      if (adapter.keyCall) {
        const request = watch(signal);
        try {
          await send(adapter, fetchFn, adapter.keyCall(key), request.signal);
        } catch (cause) {
          throw failure(request, cause);
        } finally {
          request.close();
        }
      }
      do {
        const request = watch(signal);
        try {
          const response = await send(adapter, fetchFn, adapter.modelsCall(key, cursor), request.signal);
          const page = adapter.modelsPage(obj(await response.json()));
          models.push(...page.models);
          cursor = page.next !== null && !seen.has(page.next) ? page.next : null;
          if (cursor !== null) seen.add(cursor);
        } catch (cause) {
          throw failure(request, cause);
        } finally {
          request.close();
        }
      } while (cursor !== null);
      // Aynı kimlik iki kez gelirse seçim kutusu çizilemez.
      const unique = [...new Map(models.filter((model) => model.id !== '').map((model) => [model.id, model])).values()];
      const uses = new Map<string, number>();
      for (const { label } of unique) uses.set(label, (uses.get(label) ?? 0) + 1);
      return unique
        .sort((a, b) => b.created - a.created || (adapter.alphabetic ? a.label.localeCompare(b.label, 'en') || a.id.localeCompare(b.id, 'en') : 0))
        .map(({ id, label }) => ({ id, label: uses.get(label)! > 1 && label !== id ? `${label} (${id})` : label }));
    },

    async *stream(aiRequest, signal): AsyncGenerator<AiChunk> {
      checkKey();
      const request = watch(signal);
      try {
        const response = await send(adapter, fetchFn, adapter.streamCall(key, aiRequest), request.signal);
        if (!response.body) throw aiError('bad-response');
        const read = adapter.reader();
        for await (const data of readSse(bytes(response.body, request.signal, request.arrived))) {
          const chunks = data === '[DONE]' ? read.done?.() ?? [] : read(obj(JSON.parse(data)));
          for (const chunk of chunks) {
            yield chunk;
            if (chunk.type === 'end') return;
            request.signal.throwIfAborted();
          }
        }
        // Bitiş olayı gelmeden kapanan akış yarıda kesilmiştir.
        throw aiError('network');
      } catch (cause) {
        throw failure(request, cause);
      } finally {
        request.close();
      }
    },
  };
}
