import type { Lang } from './base.ts';
import type { PointKind } from './content.ts';

/** custom: kullanıcının kendi OpenAI uyumlu sunucusu (vLLM, Ollama, LM Studio); adresi Settings.customServer. */
export type ProviderId =
  | 'anthropic' | 'openai' | 'google' | 'nvidia' | 'openrouter' | 'groq' | 'mistral' | 'custom';

export type AiErrorCode =
  | 'invalid-key' | 'no-access' | 'quota' | 'rate-limit' | 'overloaded' | 'model-not-found'
  | 'refused' | 'offline' | 'network' | 'cancelled' | 'bad-response' | 'unknown';
export interface AiError extends Error {
  code: AiErrorCode;
  retryAfterMs: number | null;
}

export interface AiModel { id: string; label: string }
export interface AiRequest { model: string; system: string | null; prompt: string; maxTokens: number }
export type AiChunk = { type: 'text'; text: string } | { type: 'end'; truncated: boolean };

export interface AiClient {
  readonly provider: ProviderId;
  /** Ücretli istek değildir. Anahtarı da sınar; NVIDIA'da liste herkese açık olduğu için sınamaz. Metin üretebilen modeller, yeniden eskiye. */
  listModels(signal: AbortSignal): Promise<readonly AiModel[]>;
  /** Hatalar AiError olarak fırlatılır. Otomatik yeniden deneme yoktur. */
  stream(request: AiRequest, signal: AbortSignal): AsyncIterable<AiChunk>;
}

export type KeyLifetime = 'tab' | 'device';
export interface KeyVault {
  get(provider: ProviderId): { key: string; lifetime: KeyLifetime } | null;
  set(provider: ProviderId, key: string, lifetime: KeyLifetime): void;
  forget(provider: ProviderId): void;
  forgetAll(): void;
}

export interface ReviewInput {
  uiLang: Lang; situation: string; points: readonly { kind: PointKind; label: string; hint: string }[]; prompt: string;
}
/** kind: yorumun ilgili olduğu parça; model geçerli bir parça vermediyse null. */
export interface ReviewItem { kind: PointKind | null; text: string }
/** Bütün metinler düz metindir. */
export interface Review {
  /** Ekranın büyük başlığı: en önemli eksik için kısa bir soru veya eksik yoksa bunu söyleyen cümle. */
  headline: string;
  /** Başlığı açan tek öneri. */
  tip: string;
  understood: string;
  clear: readonly ReviewItem[];
  missing: readonly ReviewItem[];          // önemliden önemsize
}
