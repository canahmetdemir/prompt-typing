// OpenAI uyumlu `chat/completions`: NVIDIA, OpenRouter, Groq, Mistral ve kullanıcının kendi sunucusu.
import type { AiChunk, AiError, ProviderId } from '../contracts/ai.ts';
import { COMPAT_REASONING_HEADROOM_TOKENS } from '../contracts/limits.ts';
import { type Adapter, type Json, list, obj, str } from './adapter.ts';
import { aiError } from './errors.ts';

export type ChatProvider = Extract<ProviderId, 'nvidia' | 'openrouter' | 'groq' | 'mistral' | 'custom'>;

interface Config {
  base: string;
  /** null: sınır gönderilmez. vLLM, kalan bağlamdan büyük değeri reddeder. */
  limitField: 'max_tokens' | 'max_completion_tokens' | null;
  /** Emin olunmayan model listede kalır. */
  keep: (model: Json) => boolean;
  /** Listenin sınamadığı anahtarı sınayan uç. */
  keyPath?: string;
  /** Tarih alanı anlamsızsa yalnız ada göre sıralanır. */
  undated?: boolean;
}

// Listeleri yetenek bildirmiyor; yalnızca adından sohbet modeli olmadığı belli olanlar elenir.
const NOT_CHAT = new RegExp([
  'embed', 'rerank', 'guard', 'safety', 'moderation', 'detector', 'gliner', 'clip', 'translate', 'calibration',
  'decider', 'starcoder', 'reward', 'whisper', 'orpheus', 'parakeet',
  '(^|[-/_])(pii|bge|tts|asr|decision)([-/_]|$)',
].join('|'), 'i');
const byName = (model: Json) => !NOT_CHAT.test(str(model.id));

const CONFIGS: Record<Exclude<ChatProvider, 'custom'>, Config> = {
  // NVIDIA tarayıcıdan isteğe izin vermiyor; istek bu sitenin sunucusundan aktarılır.
  nvidia: { base: '/relay/nvidia/v1', limitField: 'max_tokens', keep: byName },
  openrouter: {
    base: 'https://openrouter.ai/api/v1',
    limitField: 'max_tokens',
    keyPath: '/key',
    keep: (model) => {
      const output = obj(model.architecture).output_modalities;
      return !Array.isArray(output) || output.includes('text');
    },
  },
  groq: {
    base: 'https://api.groq.com/openai/v1',
    limitField: 'max_completion_tokens',
    keep: (model) => model.active !== false && byName(model),
  },
  mistral: {
    base: 'https://api.mistral.ai/v1',
    limitField: 'max_tokens',
    undated: true,
    keep: (model) => obj(model.capabilities).completion_chat !== false,
  },
};

const QUOTA = /insufficient_quota|billing|credit|spend_limit/;

/** Hata gövdeleri sağlayıcıya göre değişiyor; yalnız durum ve kısa kodlar okunur, metin asla taşınmaz. */
function httpError(status: number, body: Json, retryAfterMs: number | null): AiError {
  const error = typeof body.error === 'object' && body.error !== null ? obj(body.error) : body;
  const tag = `${str(error.code)} ${str(error.type)}`;
  // Akış içindeki hatada HTTP durumu 200'dür; kod sayıysa durum yerine geçer.
  const code = Number(error.code);
  const effective = status < 400 && code >= 400 && code < 600 ? code : status;
  if (QUOTA.test(tag) || effective === 402) return aiError('quota');
  if (/invalid_api_key|authentication_error/.test(tag) || effective === 401) return aiError('invalid-key');
  if (/model_not_found|model_decommissioned|model_not_active/.test(tag) || effective === 404) {
    return aiError('model-not-found');
  }
  if (effective === 403) return aiError('no-access');
  if (/rate_limit/.test(tag) || effective === 429) return aiError('rate-limit', retryAfterMs);
  // 498: Groq'un kapasite dolu kodu.
  if (effective === 408 || effective === 498 || effective >= 500 || /server_error|overloaded|timeout/.test(tag)) {
    return aiError('overloaded', retryAfterMs);
  }
  return aiError('unknown');
}

const OPEN = '<think>';
const CLOSE = '</think>';

/** Yanıtın başındaki <think>…</think> bloğunu, parçalara bölünmüş gelse de atar. */
function withoutThinking() {
  let state: 'start' | 'inside' | 'after' | 'text' = 'start';
  let buffer = '';
  return {
    push(piece: string): string {
      if (state === 'text') return piece;
      buffer += piece;
      if (state === 'start') {
        const head = buffer.trimStart();
        if (OPEN.startsWith(head)) return '';
        if (!head.startsWith(OPEN)) {
          state = 'text';
          return buffer;
        }
        state = 'inside';
        buffer = head.slice(OPEN.length);
      }
      if (state === 'inside') {
        const end = buffer.indexOf(CLOSE);
        if (end < 0) {
          // Kapanış etiketi bölünmüş olabilir; yalnız o kadarı tutulur.
          buffer = buffer.slice(1 - CLOSE.length);
          return '';
        }
        state = 'after';
        buffer = buffer.slice(end + CLOSE.length);
      }
      const text = buffer.trimStart();
      buffer = '';
      if (text) state = 'text';
      return text;
    },
    /** Akış bitti: düşünme bloğu olmadığı anlaşılan bekleyen metin. */
    rest: (): string => (state === 'start' ? buffer : ''),
  };
}

/** `content` düz metindir; Mistral'in akıl yürütme modelleri parça dizisi gönderir. */
const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : list(content).map((part) => (part.type === 'text' ? str(part.text) : '')).join('');

const chunk = (text: string): AiChunk[] => (text === '' ? [] : [{ type: 'text', text }]);

export function chatAdapter(provider: ChatProvider, baseUrl: string | null): Adapter {
  const config: Config = provider === 'custom'
    ? { base: baseUrl ?? '', limitField: null, keep: () => true }
    : CONFIGS[provider];
  const headers = (key: string): Record<string, string> => (key === '' ? {} : { Authorization: `Bearer ${key}` });
  const { keyPath } = config;

  return {
    alphabetic: true,
    ...(keyPath ? { keyCall: (key: string) => ({ url: config.base + keyPath, headers: headers(key) }) } : {}),
    modelsCall: (key) => ({ url: `${config.base}/models`, headers: headers(key) }),
    modelsPage: (body) => ({
      models: list(body.data)
        .filter(config.keep)
        .map((model) => ({
          id: str(model.id),
          label: str(model.name) || str(model.id),
          created: config.undated ? 0 : Number(model.created) || 0,
        })),
      next: null,
    }),
    streamCall: (key, { model, system, prompt, maxTokens }) => ({
      url: `${config.base}/chat/completions`,
      headers: headers(key),
      body: {
        model,
        messages: [
          ...(system === null ? [] : [{ role: 'system', content: system }]),
          { role: 'user', content: prompt },
        ],
        stream: true,
        ...(config.limitField ? { [config.limitField]: maxTokens + COMPAT_REASONING_HEADROOM_TOKENS } : {}),
      },
    }),
    reader() {
      const filter = withoutThinking();
      const end = (truncated: boolean): AiChunk[] => [...chunk(filter.rest()), { type: 'end', truncated }];
      const read = (event: Json): AiChunk[] => {
        if (event.error || event.object === 'error') throw httpError(200, event, null);
        const choice = list(event.choices)[0] ?? {};
        // reasoning ve reasoning_content alanları bilerek okunmaz.
        const text = chunk(filter.push(textOf(obj(choice.delta).content)));
        const reason = str(choice.finish_reason);
        if (reason === '') return text;
        if (reason === 'content_filter') throw aiError('refused');
        if (reason === 'error') throw aiError('overloaded');
        return [...text, ...end(reason === 'length' || reason === 'model_length')];
      };
      return Object.assign(read, { done: () => end(false) });
    },
    httpError,
  };
}
