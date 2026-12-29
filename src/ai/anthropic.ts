import type { AiError } from '../contracts/ai.ts';
import { REASONING_HEADROOM_TOKENS } from '../contracts/limits.ts';
import { type Adapter, type Json, list, obj, str } from './adapter.ts';
import { aiError } from './errors.ts';

const BASE = 'https://api.anthropic.com/v1';

const headers = (key: string) => ({
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
});

function httpError(status: number, body: Json, retryAfterMs: number | null): AiError {
  const error = obj(body.error);
  const type = str(error.type);
  // Kullanıcının kendi koyduğu harcama sınırı 400 döner ve yalnızca mesajından anlaşılır.
  const spendLimit = str(error.message).startsWith('You have reached your specified');
  if (
    type === 'billing_error' || status === 402 || spendLimit
    || str(obj(error.details).error_code) === 'enforced_spend_limit_reached'
  ) return aiError('quota');
  // Tarayıcıdan isteğe kapalı kurum da 401 döner; anahtar geçerlidir.
  if (str(error.message).startsWith('CORS requests are not allowed')) return aiError('no-access');
  if (type === 'authentication_error' || status === 401) return aiError('invalid-key');
  if (type === 'permission_error' || status === 403) return aiError('no-access');
  if (type === 'not_found_error' || status === 404) return aiError('model-not-found');
  if (type === 'rate_limit_error' || status === 429) return aiError('rate-limit', retryAfterMs);
  if (type === 'overloaded_error' || type === 'api_error' || type === 'timeout_error' || status >= 500) {
    return aiError('overloaded', retryAfterMs);
  }
  return aiError('unknown');
}

export const anthropic: Adapter = {
  modelsCall: (key, cursor) => ({
    url: `${BASE}/models?limit=1000${cursor ? `&after_id=${encodeURIComponent(cursor)}` : ''}`,
    headers: headers(key),
  }),
  modelsPage: (body) => ({
    models: list(body.data).map((model) => ({
      id: str(model.id),
      label: str(model.display_name) || str(model.id),
      created: Date.parse(str(model.created_at)) || 0,
    })),
    next: body.has_more === true ? str(body.last_id) || null : null,
  }),
  streamCall: (key, { model, system, prompt, maxTokens }) => ({
    url: `${BASE}/messages`,
    headers: headers(key),
    body: {
      model,
      max_tokens: maxTokens + REASONING_HEADROOM_TOKENS,
      ...(system === null ? {} : { system }),
      messages: [{ role: 'user', content: prompt }],
      stream: true,
    },
  }),
  reader() {
    let stop = '';
    return (event) => {
      const delta = obj(event.delta);
      switch (event.type) {
        case 'content_block_delta':
          return delta.type === 'text_delta' ? [{ type: 'text', text: str(delta.text) }] : [];
        case 'message_delta':
          stop = str(delta.stop_reason) || stop;
          if (stop === 'refusal') throw aiError('refused');
          return [];
        case 'message_stop':
          return [{ type: 'end', truncated: stop === 'max_tokens' || stop === 'model_context_window_exceeded' }];
        case 'error':
          throw httpError(200, event, null);
        default:
          return [];
      }
    };
  },
  httpError,
};
