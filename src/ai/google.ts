import type { AiChunk, AiError } from '../contracts/ai.ts';
import { REASONING_HEADROOM_TOKENS } from '../contracts/limits.ts';
import { type Adapter, type Json, list, obj, str } from './adapter.ts';
import { aiError } from './errors.ts';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

const headers = (key: string) => ({ 'x-goog-api-key': key });

// generateContent destekleyip metin yerine görüntü veya ses üretenler.
const NOT_TEXT = /(^|-)(tts|image|audio|live|transcribe|embedding)(-|$)|nano-banana|lyria|veo|imagen/;
const REFUSALS = ['SAFETY', 'RECITATION', 'LANGUAGE', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'];
const TRUNCATIONS = ['MAX_TOKENS', 'CONTINUATION'];

/** RetryInfo.retryDelay "17s" biçimindedir. */
function retryDelayMs(details: Json[]): number | null {
  const seconds = Number.parseFloat(str(details.find((d) => str(d['@type']).endsWith('RetryInfo'))?.retryDelay));
  return Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : null;
}

function httpError(status: number, body: Json, retryAfterMs: number | null): AiError {
  const error = obj(body.error);
  const details = list(error.details);
  const state = str(error.status);
  // Geçersiz anahtar 401 değil 400 döner.
  if (details.some((d) => d.reason === 'API_KEY_INVALID') || status === 401 || state === 'UNAUTHENTICATED') {
    return aiError('invalid-key');
  }
  if (status === 402) return aiError('quota');
  if (status === 403 || state === 'PERMISSION_DENIED' || state === 'FAILED_PRECONDITION') return aiError('no-access');
  if (status === 404 || state === 'NOT_FOUND') return aiError('model-not-found');
  if (status === 429 || state === 'RESOURCE_EXHAUSTED') {
    const daily = details.some((d) => list(d.violations).some((v) => str(v.quotaId).includes('PerDay')));
    return daily ? aiError('quota') : aiError('rate-limit', retryDelayMs(details) ?? retryAfterMs);
  }
  if (status >= 500 || state === 'UNAVAILABLE' || state === 'INTERNAL') return aiError('overloaded', retryAfterMs);
  return aiError('unknown');
}

export const google: Adapter = {
  modelsCall: (key, cursor) => ({
    url: `${BASE}/models?pageSize=1000${cursor ? `&pageToken=${encodeURIComponent(cursor)}` : ''}`,
    headers: headers(key),
  }),
  modelsPage: (body) => ({
    models: list(body.models)
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => {
        const id = str(m.name).replace(/^models\//, '');
        // Tarih alanı yok; sağlayıcının sırası korunur.
        return { id, label: str(m.displayName) || id, created: 0 };
      })
      .filter(({ id }) => !NOT_TEXT.test(id)),
    next: str(body.nextPageToken) || null,
  }),
  streamCall: (key, { model, system, prompt, maxTokens }) => ({
    url: `${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    headers: headers(key),
    body: {
      ...(system === null ? {} : { systemInstruction: { parts: [{ text: system }] } }),
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: maxTokens + REASONING_HEADROOM_TOKENS },
    },
  }),
  reader: () => (event) => {
    if (event.error !== undefined) {
      const code = obj(event.error).code;
      throw httpError(typeof code === 'number' ? code : 200, event, null);
    }
    if (str(obj(event.promptFeedback).blockReason)) throw aiError('refused');
    const candidate = list(event.candidates)[0] ?? {};
    const chunks: AiChunk[] = list(obj(candidate.content).parts)
      .filter((part) => part.thought !== true && str(part.text) !== '')
      .map((part) => ({ type: 'text', text: str(part.text) }));
    const reason = str(candidate.finishReason);
    if (REFUSALS.includes(reason)) throw aiError('refused');
    if (reason === 'STOP' || TRUNCATIONS.includes(reason)) {
      chunks.push({ type: 'end', truncated: reason !== 'STOP' });
    } else if (reason) {
      throw aiError('bad-response');
    }
    return chunks;
  },
  httpError,
};
