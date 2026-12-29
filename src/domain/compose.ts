import type { ComposePause, ComposeStats, ComposeTracker } from '../contracts/compose.ts';
import { COMPOSE_MAX_PAUSES, COMPOSE_PAUSE_MS } from '../contracts/limits.ts';

export interface TextEdit { at: number; removed: number; inserted: number }

/** İki değer arasındaki en küçük tek değişiklik; aynıysa ikisi de 0. */
export function diffEdit(before: string, after: string): TextEdit {
  const shortest = Math.min(before.length, after.length);
  let at = 0;
  while (at < shortest && before[at] === after[at]) at++;
  let tail = 0;
  while (tail < shortest - at && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return { at, removed: before.length - at - tail, inserted: after.length - at - tail };
}

/** `openedAt`: yazma alanının görünür olduğu an; olay zamanlarıyla aynı saatten. */
export function createComposeTracker(openedAt: number): ComposeTracker {
  let pauses: ComposePause[] = [];
  let firstKeyMs: number | null = null;
  let lastEdit: number | null = null;
  let activeMs = 0;
  let typedChars = 0;
  let pastedChars = 0;
  let deletedChars = 0;
  // Son değişiklikten (yoksa açılıştan) beri ayrı kalınan süre.
  let awayMs = 0;
  let leftAt: number | null = null;

  const comeBack = (t: number): void => {
    if (leftAt !== null) awayMs += t - leftAt;
    leftAt = null;
  };

  /** Son değişiklikten `t` anına, ayrı kalınan süre çıkarılmış. */
  const since = (from: number, t: number): number =>
    Math.max(0, t - from - awayMs - (leftAt === null ? 0 : t - leftAt));

  /**
   * Durak, kendisinden önceki karaktere bağlıdır: o karakter silinirse durak düşer.
   * Böylece duraktan sonra yazılanı düzeltmek durağı yok etmez.
   */
  function shift(at: number, removed: number, inserted: number): void {
    pauses = pauses.flatMap((pause) => {
      const anchor = pause.at - 1;
      if (anchor < at) return [pause];
      if (anchor < at + removed) return [];
      return [{ at: pause.at + inserted - removed, ms: pause.ms }];
    });
  }

  return {
    apply(event) {
      if (event.op === 'leave') {
        leftAt ??= event.t;
        return;
      }
      comeBack(event.t);
      if (event.op === 'return') return;
      const { t, at, removed, inserted, pasted } = event;
      if (removed === 0 && inserted === 0) return;

      shift(at, removed, inserted);
      if (lastEdit === null) {
        firstKeyMs = since(openedAt, t);
      } else {
        const gap = since(lastEdit, t);
        if (gap > COMPOSE_PAUSE_MS) pauses.push({ at, ms: gap });
        else activeMs += gap;
      }
      lastEdit = t;
      awayMs = 0;
      if (pasted) pastedChars += inserted;
      else typedChars += inserted;
      deletedChars += removed;
    },

    stats(now): ComposeStats {
      const tail = lastEdit === null ? 0 : since(lastEdit, now);
      return {
        firstKeyMs,
        activeMs: activeMs + (tail > COMPOSE_PAUSE_MS ? 0 : tail),
        typedChars,
        pastedChars,
        deletedChars,
        pauses: [...pauses].sort((a, b) => b.ms - a.ms).slice(0, COMPOSE_MAX_PAUSES),
      };
    },
  };
}
