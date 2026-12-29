import type { IneligibleReason, WarmupResult } from '../../contracts/data.ts';
import { personalBest, personalDelta, slowWords } from '../../domain/index.ts';

export interface Slow { text: string; waitMs: number; share: number }
export interface Findings {
  slow: readonly Slow[];
  /** Son sonuçların medyanına göre oransal fark. */
  delta: number | null;
  record: 'new' | 'first' | null;
  reason: IneligibleReason | null;
}

/** Ekranda kelime, bitişik noktalaması olmadan gösterilir. */
export function bareWord(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || word;
}

export function findings(result: WarmupResult, target: string, history: readonly WarmupResult[]): Findings {
  const words = slowWords(result.analysis, target);
  const longest = words[0]?.waitMs ?? 1;
  const isBest = personalBest([...history, result], result)?.id === result.id;
  return {
    slow: words.map((w) => ({ text: bareWord(w.text), waitMs: w.waitMs, share: w.waitMs / longest })),
    delta: personalDelta(result, history),
    record: !isBest ? null : personalBest(history, result) ? 'new' : 'first',
    reason: result.ineligible[0] ?? null,
  };
}

/** Aynı metnin en son tamamlandığı an. */
export function lastCompleted(history: readonly WarmupResult[], textHash: string): number | null {
  const times = history.filter((r) => r.textHash === textHash).map((r) => r.finishedAt);
  return times.length ? Math.max(...times) : null;
}
