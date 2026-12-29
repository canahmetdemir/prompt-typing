import type { AiError } from '../contracts/ai.ts';
import { REASONING_HEADROOM_TOKENS } from '../contracts/limits.ts';
import { type Adapter, type Json, list, obj, str } from './adapter.ts';
import { aiError } from './errors.ts';

const BASE = 'https://api.openai.com/v1';

const headers = (key: string) => ({ Authorization: `Bearer ${key}` });

// Liste yetenek bildirmiyor; yalnızca adından metin üretmediği belli olanlar elenir.
const NOT_TEXT = /embedding|whisper|tts|transcribe|translate|dall-e|image|sora|audio|realtime|moderation|search-(preview|api)|deep-research|computer-use|instruct|^(babbage|davinci)/;
// Bu eski modellerin çıktı tavanı düşüktür; fazlası 400 döndürür.
const SMALL_OUTPUT = /^gpt-(3\.5|4)(-|$)/;

const QUOTA = /insufficient_quota|credit_balance_exhausted|spend_limit_exceeded|usage_limit_exceeded|billing/;

function errorFor(code: string, status: number, retryAfterMs: number | null): AiError {
  if (QUOTA.test(code) || status === 402) return aiError('quota');
  if (code === 'invalid_api_key' || status === 401) return aiError('invalid-key');
  if (code === 'model_not_found' || status === 404) return aiError('model-not-found');
  if (status === 403) return aiError('no-access');
  if (code === 'server_is_overloaded') return aiError('overloaded', retryAfterMs);
  if (code === 'rate_limit_exceeded' || code === 'slow_down' || status === 429) {
    return aiError('rate-limit', retryAfterMs);
  }
  if (/^(bio|cyber)_policy$|content_policy|content_filter|invalid_prompt/.test(code)) return aiError('refused');
  if (code === 'server_error' || status >= 500) return aiError('overloaded', retryAfterMs);
  return aiError('unknown');
}

const httpError = (status: number, body: Json, retryAfterMs: number | null): AiError => {
  const error = obj(body.error);
  // Kota hataları code yerine yalnızca type taşıyabilir.
  const code = QUOTA.test(str(error.type)) ? str(error.type) : str(error.code);
  return errorFor(code, status, retryAfterMs);
};

export const openai: Adapter = {
  modelsCall: (key) => ({ url: `${BASE}/models`, headers: headers(key) }),
  modelsPage: (body) => ({
    models: list(body.data)
      .map((model) => ({ id: str(model.id), label: str(model.id), created: Number(model.created) || 0 }))
      .filter(({ id }) => !NOT_TEXT.test(id)),
    next: null,
  }),
  streamCall: (key, { model, system, prompt, maxTokens }) => ({
    url: `${BASE}/responses`,
    headers: headers(key),
    body: {
      model,
      ...(system === null ? {} : { instructions: system }),
      input: prompt,
      max_output_tokens: maxTokens + (SMALL_OUTPUT.test(model) ? 0 : REASONING_HEADROOM_TOKENS),
      stream: true,
      // Yanıt sağlayıcıda sonradan okunmak üzere saklanmasın.
      store: false,
    },
  }),
  reader: () => (event) => {
    const response = obj(event.response);
    switch (event.type) {
      case 'response.output_text.delta':
        return [{ type: 'text', text: str(event.delta) }];
      case 'response.refusal.delta':
        throw aiError('refused');
      case 'response.completed':
        return [{ type: 'end', truncated: false }];
      case 'response.incomplete':
        if (obj(response.incomplete_details).reason === 'content_filter') throw aiError('refused');
        return [{ type: 'end', truncated: true }];
      case 'response.failed':
        throw errorFor(str(obj(response.error).code), 200, null);
      case 'error':
        throw errorFor(str(event.code) || str(obj(event.error).code), 200, null);
      default:
        return [];
    }
  },
  httpError,
};
