import type { Attempt, WarmupResult } from '../contracts/data.ts';
import type { AppStore } from '../contracts/store.ts';
import { exportFile, newestAttempt, newestWarmup } from './records.ts';
import { checkExport } from './transfer.ts';

export function createMemoryStore(): AppStore {
  // Girişte ve çıkışta kopya: çağıran, IndexedDB'de olduğu gibi depodaki nesneyi değiştiremez.
  const warmups = new Map<string, WarmupResult>();
  const attempts = new Map<string, Attempt>();

  function addMissing<T extends { id: string }>(map: Map<string, T>, records: readonly T[]): number {
    let added = 0;
    for (const record of records) {
      if (map.has(record.id)) continue;
      map.set(record.id, record);
      added++;
    }
    return added;
  }

  return {
    async saveWarmup(result) {
      warmups.set(result.id, structuredClone(result));
    },
    async listWarmups() {
      return structuredClone([...warmups.values()].sort(newestWarmup));
    },
    async saveAttempt(attempt) {
      attempts.set(attempt.id, structuredClone(attempt));
    },
    async getAttempt(id) {
      return structuredClone(attempts.get(id) ?? null);
    },
    async listAttempts() {
      return structuredClone([...attempts.values()].sort(newestAttempt));
    },
    async deleteAttempt(id) {
      attempts.delete(id);
    },
    async exportAll(settings) {
      return structuredClone(exportFile([...warmups.values()], [...attempts.values()], settings));
    },
    async importAll(file) {
      const valid = checkExport(file);
      const added = addMissing(warmups, valid.warmups) + addMissing(attempts, valid.attempts);
      return { added, skipped: valid.warmups.length + valid.attempts.length - added };
    },
    async clear() {
      warmups.clear();
      attempts.clear();
    },
  };
}
