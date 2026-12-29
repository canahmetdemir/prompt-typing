import type { StoreErrorCode } from '../../contracts/store.ts';
import { MAX_IMPORT_BYTES } from '../../contracts/limits.ts';
import { parseExportFile } from '../../storage/index.ts';

const CODES: Record<StoreErrorCode, true> = {
  unavailable: true, quota: true, 'newer-version': true, 'invalid-file': true, 'too-large': true, unknown: true,
};

export function storeErrorCode(error: unknown): StoreErrorCode {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && Object.hasOwn(CODES, code) ? (code as StoreErrorCode) : 'unknown';
}

/** Boyut, dosya belleğe okunmadan önce denetlenir. */
export async function readExport(file: { size: number; text: () => Promise<string> }) {
  if (file.size > MAX_IMPORT_BYTES) throw Object.assign(new Error('import file is too large'), { code: 'too-large' });
  return parseExportFile(await file.text());
}
