import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { SCHEMA_VERSION, type Attempt, type WarmupResult } from '../contracts/data.ts';
import type { AppStore } from '../contracts/store.ts';
import { toStoreError } from './errors.ts';
import { migrate } from './migrations.ts';
import { exportFile, newestAttempt, newestWarmup } from './records.ts';
import { checkExport } from './transfer.ts';

export const DB_NAME = 'prompt-typing';

interface Schema extends DBSchema {
  warmups: { key: string; value: WarmupResult; indexes: { finishedAt: number } };
  attempts: { key: string; value: Attempt; indexes: { updatedAt: number } };
}
type Names = StoreNames<Schema>[];
type Write = IDBPTransaction<Schema, Names, 'readwrite'>;

function open(): Promise<IDBPDatabase<Schema>> {
  let db: IDBPDatabase<Schema> | undefined;
  return openDB<Schema>(DB_NAME, SCHEMA_VERSION, {
    async upgrade(database, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        database.createObjectStore('warmups', { keyPath: 'id' }).createIndex('finishedAt', 'finishedAt');
        database.createObjectStore('attempts', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
        return;
      }
      for (const [name, kind] of [['warmups', 'warmup'], ['attempts', 'attempt']] as const) {
        for (let cursor = await tx.objectStore(name).openCursor(); cursor; cursor = await cursor.continue()) {
          await cursor.update(migrate(kind, cursor.value, oldVersion) as WarmupResult & Attempt);
        }
      }
    },
    // Yeni sürüm başka sekmede açılıyor: onu bekletme.
    blocking() {
      db?.close();
    },
  }).then((opened) => (db = opened));
}

/** Sekme hemen kapanırsa yazma kaybolmasın: isteğin yanıtı beklenmeden işlem tamamlanmaya gönderilir. */
async function commitNow(tx: Write, request: Promise<unknown>): Promise<void> {
  tx.commit();
  await request;
}

export async function openIdbStore(): Promise<AppStore & { close(): void }> {
  const db = await open();

  /** Tek işlem: gövde veya tamamlanma başarısız olursa hiçbir şey yazılmaz. */
  async function write<T>(names: Names, body: (tx: Write) => Promise<T>): Promise<T> {
    let tx: Write | undefined;
    try {
      tx = db.transaction(names, 'readwrite');
      tx.done.catch(() => {});
      const value = await body(tx);
      await tx.done;
      return value;
    } catch (error) {
      const cause = tx?.error ?? error;
      try {
        tx?.abort();
      } catch {
        // işlem zaten bitmiş
      }
      throw toStoreError(cause);
    }
  }

  async function read<T>(body: () => Promise<T>): Promise<T> {
    try {
      return await body();
    } catch (error) {
      throw toStoreError(error);
    }
  }

  return {
    close: () => db.close(),

    saveWarmup: (result) => write(['warmups'], (tx) => commitNow(tx, tx.objectStore('warmups').put(result))),
    listWarmups: () => read(async () => (await db.getAll('warmups')).sort(newestWarmup)),
    saveAttempt: (attempt) => write(['attempts'], (tx) => commitNow(tx, tx.objectStore('attempts').put(attempt))),
    getAttempt: (id) => read(async () => (await db.get('attempts', id)) ?? null),
    listAttempts: () => read(async () => (await db.getAll('attempts')).sort(newestAttempt)),
    deleteAttempt: (id) => write(['attempts'], (tx) => tx.objectStore('attempts').delete(id)),
    exportAll: (settings) => read(async () => {
      const tx = db.transaction(['warmups', 'attempts']);
      const [warmups, attempts] = await Promise.all([
        tx.objectStore('warmups').getAll(),
        tx.objectStore('attempts').getAll(),
      ]);
      return exportFile(warmups, attempts, settings);
    }),
    async importAll(file) {
      const valid = checkExport(file);
      return write(['warmups', 'attempts'], async (tx) => {
        let added = 0;
        const warmups = tx.objectStore('warmups');
        for (const record of valid.warmups) {
          if (await warmups.getKey(record.id)) continue;
          await warmups.add(record);
          added++;
        }
        const attempts = tx.objectStore('attempts');
        for (const record of valid.attempts) {
          if (await attempts.getKey(record.id)) continue;
          await attempts.add(record);
          added++;
        }
        return { added, skipped: valid.warmups.length + valid.attempts.length - added };
      });
    },
    clear: () => write(['warmups', 'attempts'], async (tx) => {
      await tx.objectStore('warmups').clear();
      await tx.objectStore('attempts').clear();
    }),
  };
}
