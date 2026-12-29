import type { AiError, AiErrorCode } from '../contracts/ai.ts';

// Mesaj yalnızca koddur: sağlayıcı metni anahtarın parçalarını yankılayabilir.
export function aiError(code: AiErrorCode, retryAfterMs: number | null = null): AiError {
  return Object.assign(new Error(`ai:${code}`), { name: 'AiError', code, retryAfterMs });
}

export function isAiError(value: unknown): value is AiError {
  return value instanceof Error && value.name === 'AiError' && 'code' in value;
}
