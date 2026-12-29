import type { ExportFile } from '../contracts/data.ts';
import { MAX_IMPORT_BYTES } from '../contracts/limits.ts';
import { storeError } from './errors.ts';
import { upgradeExport } from './migrations.ts';
import { validateExport } from './validate.ts';

export function checkExport(value: unknown): ExportFile {
  try {
    return validateExport(upgradeExport(value));
  } catch (error) {
    if ((error as Error).name === 'StoreError') throw error;
    throw storeError('invalid-file', (error as Error).message);
  }
}

export function parseExportFile(text: string): ExportFile {
  // Her UTF-16 birimi en az bir bayttır; önce ucuz denetim.
  if (text.length > MAX_IMPORT_BYTES || new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    throw storeError('too-large', 'import file is too large');
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw storeError('invalid-file', 'not valid JSON');
  }
  return checkExport(value);
}
