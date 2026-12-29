import type { StoreError, StoreErrorCode } from '../contracts/store.ts';

export function storeError(code: StoreErrorCode, message: string): StoreError {
  return Object.assign(new Error(message), { name: 'StoreError', code });
}

export function toStoreError(cause: unknown): StoreError {
  if (cause instanceof Error && cause.name === 'StoreError') return cause as StoreError;
  const { name = '', message = String(cause) } = (cause ?? {}) as { name?: string; message?: string };
  const code: StoreErrorCode =
    name === 'QuotaExceededError' ? 'quota'
      : name === 'VersionError' ? 'newer-version'
        // InvalidStateError: bağlantı kapanmış.
        : name === 'InvalidStateError' || name === 'SecurityError' ? 'unavailable'
          : 'unknown';
  return Object.assign(storeError(code, message), { cause });
}
