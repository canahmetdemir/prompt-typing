import type { OpenedStore } from '../contracts/store.ts';
import { toStoreError } from './errors.ts';
import { openIdbStore } from './idb.ts';
import { createMemoryStore } from './memory.ts';

export { defaultSettings, loadSettings, saveSettings } from './settings.ts';
export { parseExportFile } from './transfer.ts';

/** Asla reddetmez: IndexedDB açılamazsa sekme ömürlü bellek deposu döner. */
export async function openStore(): Promise<OpenedStore> {
  try {
    return { store: await openIdbStore(), persistence: 'persistent', reason: null };
  } catch (error) {
    const { code } = toStoreError(error);
    return { store: createMemoryStore(), persistence: 'memory', reason: code === 'unknown' ? 'unavailable' : code };
  }
}
