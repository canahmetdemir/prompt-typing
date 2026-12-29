import type { InputKind, Lang } from '../contracts/base.ts';
import type { IneligibleReason, WarmupResult } from '../contracts/data.ts';
import { DELTA_MIN_RESULTS, DELTA_WINDOW, REPEAT_WINDOW_DAYS } from '../contracts/limits.ts';
import { COMPARABLE_SINCE, median } from '../engine/index.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const comparable = (r: WarmupResult): boolean => r.analysis.engineVersion >= COMPARABLE_SINCE;

/** `lastCompletedAt`: aynı metnin (textHash) bir önceki tamamlanışı. */
export function contextReasons(c: {
  finishedAt: number; lastCompletedAt: number | null;
}): readonly IneligibleReason[] {
  const repeated = c.lastCompletedAt !== null && c.finishedAt - c.lastCompletedAt < REPEAT_WINDOW_DAYS * DAY_MS;
  return repeated ? ['repeat-text'] : [];
}

/** En yüksek net WPM; eşitlikte ilk ulaşan. */
export function personalBest(
  results: readonly WarmupResult[],
  group: { lang: Lang; inputKind: InputKind },
): WarmupResult | null {
  let best: WarmupResult | null = null;
  for (const r of results) {
    if (r.lang !== group.lang || r.inputKind !== group.inputKind || r.ineligible.length > 0 || !comparable(r)) continue;
    const better = best === null || r.analysis.netWpm > best.analysis.netWpm
      || (r.analysis.netWpm === best.analysis.netWpm && r.finishedAt < best.finishedAt);
    if (better) best = r;
  }
  return best;
}

/** Son sonuçların medyanına göre oransal fark; yeterli sonuç yoksa null. */
export function personalDelta(result: WarmupResult, history: readonly WarmupResult[]): number | null {
  const previous = history
    .filter((r) => r.id !== result.id && r.finishedAt < result.finishedAt && comparable(r)
      && r.lang === result.lang && r.inputKind === result.inputKind
      // Tekrar yazılan metin rekor sayılmaz ama eğilimi gösterir.
      && r.ineligible.every((reason) => reason === 'repeat-text'))
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .slice(0, DELTA_WINDOW);
  if (previous.length < DELTA_MIN_RESULTS) return null;
  const usual = median(previous.map((r) => r.analysis.netWpm))!;
  return usual > 0 ? result.analysis.netWpm / usual - 1 : null;
}
