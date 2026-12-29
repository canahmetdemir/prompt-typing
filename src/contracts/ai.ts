import type { Lang } from './base.ts';

export type ProviderId = 'anthropic' | 'openai' | 'google';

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
  /** Anahtarı da sınar; ücretli istek değildir. Metin üretebilen modeller, yeniden eskiye. */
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
  uiLang: Lang; situation: string; points: readonly { id: string; label: string }[]; prompt: string;
}
/** Bütün alanlar düz metindir. */
export interface Review {
  understood: string;
  clear: readonly string[];
  missing: readonly string[];
  tip: string;
}
