// Taslağın tek yazıcısı. Zamanlayıcı yoktur: bir yazma sürerken gelen değişiklikler birikir ve
// o bitince tek seferde yazılır. Ayrılırken beklenmeden yazılır; depo yazmaları çağrı sırasıyla
// uyguladığı için eski metin yeninin üstüne gelemez.
import type { ComposeTracker } from '../../contracts/compose.ts';
import type { Attempt } from '../../contracts/data.ts';
import type { AppStore } from '../../contracts/store.ts';
import { openingText } from './draft.ts';

/**
 * Deponun henüz onaylamadığı taslaklar, sekme boyunca. Ekrandan hemen dönülünce veya yazma
 * başarısız olunca metin buradan geri gelir.
 */
export const unsaved = new Map<string, Attempt>();

/** Ekrandan çıkıp dönünce aynı sürümün ölçümü sürer; sayfa yenilenince sıfırlanır. */
export const trackers = new Map<string, { tracker: ComposeTracker; text: string }>();

export interface KeeperState {
  /** Ekrandaki metin depoda taslak olarak duruyor. */
  stored: boolean;
  failed: boolean;
  /** Depoya henüz geçmemiş değişiklik var. */
  dirty: boolean;
}

export interface KeeperOptions {
  store: AppStore;
  /** Depodan veya `unsaved` içinden gelen deneme; yoksa ilk değişiklikte `create` çağrılır. */
  attempt: Attempt | null;
  create: () => Attempt;
  onstate: (state: KeeperState) => void;
}

export function createKeeper({ store, attempt, create, onstate }: KeeperOptions) {
  let base = attempt;
  let text = attempt ? openingText(attempt) : '';
  const pending = attempt !== null && unsaved.has(attempt.id);
  // saved: deponun onayladığı metin. issued: yazılmak üzere son gönderilen.
  let saved: string | null = pending ? null : text;
  let issued: string | null = saved;
  let hasDraft = !pending && attempt !== null && attempt.draft !== null;
  let failed = false;
  let closed = false;
  let inFlight = 0;

  const state = (): KeeperState => ({
    stored: hasDraft && saved === text && issued === text,
    failed,
    dirty: base !== null && !closed && (saved !== text || issued !== text),
  });
  const report = () => onstate(state());

  function write(): void {
    if (!base) return;
    const record: Attempt = { ...base, draft: text, updatedAt: Date.now() };
    const sent = text;
    issued = sent;
    inFlight++;
    store.saveAttempt(record).then(
      () => {
        saved = sent;
        hasDraft = true;
        failed = false;
        if (unsaved.get(record.id)?.draft === sent) unsaved.delete(record.id);
      },
      (error: unknown) => {
        console.error(error);
        failed = true;
        issued = null;
      },
    ).finally(() => {
      inFlight--;
      // Hata sonrası kendiliğinden yinelenmez; sonraki değişiklik yeniden dener.
      if (!failed) pump();
      report();
    });
  }

  function pump(): void {
    if (!closed && inFlight === 0 && text !== issued) write();
  }

  const keeper = {
    get attempt(): Attempt | null {
      return base;
    },
    get text(): string {
      return text;
    },
    state,

    change(next: string): void {
      text = next;
      if (closed) return;
      if (!base) {
        if (next.trim() === '') return;
        base = create();
      }
      unsaved.set(base.id, { ...base, draft: next, updatedAt: Date.now() });
      pump();
      report();
    },

    /** Ekrandan veya sayfadan ayrılırken: süren yazmayı beklemeden son metni gönderir. */
    flush(): void {
      if (!closed && base && text !== issued) write();
    },

    /** "Bitirdim": hata olursa taslak olduğu gibi kalır ve hata fırlatılır. */
    async finish(build: (current: Attempt) => Attempt): Promise<Attempt> {
      const current = base ?? create();
      closed = true;
      try {
        const record = build(current);
        await store.saveAttempt(record);
        base = record;
        unsaved.delete(record.id);
        return record;
      } catch (error) {
        closed = false;
        base = current;
        issued = null;
        failed = true;
        unsaved.set(current.id, { ...current, draft: text, updatedAt: Date.now() });
        report();
        throw error;
      }
    },

    /**
     * Sekmeye dönüldüğünde depodaki güncel kayıt: başka sekmede eklenen sürümler ezilmez.
     * Burada saklanmamış yazı yoksa metin de güncellenir.
     */
    refresh(fresh: Attempt): void {
      if (closed || !base || fresh.id !== base.id) return;
      const clean = saved === text && issued === text;
      base = fresh;
      if (!clean) return;
      text = saved = issued = openingText(fresh);
      hasDraft = fresh.draft !== null;
      report();
    },
  };
  return keeper;
}

export type Keeper = ReturnType<typeof createKeeper>;
