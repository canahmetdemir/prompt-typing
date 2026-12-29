import { SCHEMA_VERSION } from '../contracts/data.ts';
import { storeError } from './errors.ts';

/** vN → vN+1. Saf olmalı; yayımlandıktan sonra değiştirilmez. */
export interface Migration {
  warmup(record: unknown): unknown;
  attempt(record: unknown): unknown;
  settings(value: unknown): unknown;
}

/** Anahtar N, geçişin başladığı sürümdür. Şema 1'de henüz geçiş yok. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export function migrate(kind: keyof Migration, value: unknown, from: number): unknown {
  let out = value;
  for (let v = from; v < SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw storeError('invalid-file', `no migration from schema ${v}`);
    out = step[kind](out);
  }
  return out;
}

/** İçe aktarma: eski sürümü yükseltir, yeni sürümü reddeder. Doğrulama ayrıca yapılır. */
export function upgradeExport(raw: unknown): unknown {
  const file = raw as Record<string, unknown> | null;
  if (typeof file !== 'object' || file === null || file.format !== 'prompt-typing') {
    throw storeError('invalid-file', 'not a Prompt Typing export');
  }
  const version = file.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw storeError('invalid-file', 'bad schemaVersion');
  }
  if (version > SCHEMA_VERSION) throw storeError('newer-version', `export uses schema ${version}`);
  if (version === SCHEMA_VERSION) return file;
  if (!Array.isArray(file.warmups) || !Array.isArray(file.attempts)) throw storeError('invalid-file', 'missing lists');
  return {
    ...file,
    schemaVersion: SCHEMA_VERSION,
    settings: migrate('settings', file.settings, version),
    warmups: file.warmups.map((r) => migrate('warmup', r, version)),
    attempts: file.attempts.map((r) => migrate('attempt', r, version)),
  };
}
