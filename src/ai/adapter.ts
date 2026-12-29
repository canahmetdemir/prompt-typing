import type { AiChunk, AiError, AiModel, AiRequest } from '../contracts/ai.ts';

export type Json = Record<string, unknown>;

export const obj = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};
export const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(obj) : []);
export const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface Call {
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface Adapter {
  /** Listede eşit tarihli modeller ada göre sıralanır. */
  alphabetic?: boolean;
  /** Listeden önce anahtarı sınayan istek; yalnız listesi herkese açık sağlayıcıda. */
  keyCall?(key: string): Call;
  /** Model listesinin bir sayfası; `cursor` ilk sayfada null. */
  modelsCall(key: string, cursor: string | null): Call;
  modelsPage(body: Json): { models: (AiModel & { created: number })[]; next: string | null };
  streamCall(key: string, request: AiRequest): Call;
  /** Her akış için yeni bir okuyucu. `end` parçası akışın düzgün bittiğini gösterir. */
  reader(): ((event: Json) => AiChunk[]) & {
    /** `[DONE]` de düzgün bitiş sayılıyorsa. */
    done?: () => AiChunk[];
  };
  httpError(status: number, body: Json, retryAfterMs: number | null): AiError;
}
