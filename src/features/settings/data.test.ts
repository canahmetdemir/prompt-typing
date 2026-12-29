import { describe, expect, it, vi } from 'vitest';
import { MAX_IMPORT_BYTES } from '../../contracts/limits.ts';
import { readExport, storeErrorCode } from './data.ts';

describe('readExport', () => {
  it('refuses a large file without reading it', async () => {
    const text = vi.fn(async () => '{}');
    await expect(readExport({ size: MAX_IMPORT_BYTES + 1, text })).rejects.toMatchObject({ code: 'too-large' });
    expect(text).not.toHaveBeenCalled();
  });

  it('rejects a file that is not an export', async () => {
    await expect(readExport({ size: 2, text: async () => '{}' })).rejects.toMatchObject({ code: 'invalid-file' });
  });
});

describe('storeErrorCode', () => {
  it('maps anything unexpected to unknown', () => {
    expect(storeErrorCode({ code: 'quota' })).toBe('quota');
    for (const other of [null, new Error('x'), { code: 'toString' }]) expect(storeErrorCode(other)).toBe('unknown');
  });
});
