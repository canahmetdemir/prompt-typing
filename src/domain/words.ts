import type { Analysis } from '../contracts/engine.ts';
import { SLOW_WORD_COUNT, SLOW_WORD_FACTOR } from '../contracts/limits.ts';
import { median } from '../engine/index.ts';

export interface SlowWord { start: number; end: number; text: string; waitMs: number }

/** Beklemesi, kelime beklemelerinin medyanından belirgin uzun olanlar; en uzundan başlar. */
export function slowWords(analysis: Analysis, target: string): SlowWord[] {
  const measured: SlowWord[] = [];
  for (const { start, end, waitMs } of analysis.words) {
    if (waitMs !== null) measured.push({ start, end, text: target.slice(start, end), waitMs });
  }
  const usual = median(measured.map((w) => w.waitMs)) ?? 0;
  return measured
    .filter((w) => w.waitMs > 0 && w.waitMs >= SLOW_WORD_FACTOR * usual)
    .sort((a, b) => b.waitMs - a.waitMs)
    .slice(0, SLOW_WORD_COUNT);
}
