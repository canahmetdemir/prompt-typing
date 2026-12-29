import type { Attempt, ExportFile, Settings, WarmupResult } from './data.ts';

export type StoreErrorCode = 'unavailable' | 'quota' | 'newer-version' | 'invalid-file' | 'too-large' | 'unknown';
export interface StoreError extends Error { code: StoreErrorCode }
export interface ImportReport { added: number; skipped: number }

export interface AppStore {
  saveWarmup(result: WarmupResult): Promise<void>;
  listWarmups(): Promise<WarmupResult[]>;                 // yeniden eskiye
  /** Ekler veya aynı kimliği değiştirir. */
  saveAttempt(attempt: Attempt): Promise<void>;
  getAttempt(id: string): Promise<Attempt | null>;
  listAttempts(): Promise<Attempt[]>;                     // updatedAt'e göre yeniden eskiye
  deleteAttempt(id: string): Promise<void>;
  exportAll(settings: Settings): Promise<ExportFile>;
  /** Var olan kimliklere dokunmaz. */
  importAll(file: ExportFile): Promise<ImportReport>;
  clear(): Promise<void>;
}

export interface OpenedStore {
  store: AppStore;
  persistence: 'persistent' | 'memory';
  reason: StoreErrorCode | null;
}
