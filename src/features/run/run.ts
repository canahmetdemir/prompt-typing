import type { AttemptVersion } from '../../contracts/data.ts';
import { splitSentences, type SentenceRange } from '../../domain/index.ts';

/** `?v=` 1'den başlayan sürüm sırasıdır; yoksa veya geçersizse son sürüm. Sürüm yoksa -1. */
export function versionIndex(v: string | undefined, count: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : count - 1;
}

/** Yeni metinde olup öncekinde olmayan (veya değişmiş) cümleler. */
export function addedSentences(before: string, after: string): SentenceRange[] {
  const left = splitSentences(before).map((r) => before.slice(r.start, r.end));
  return splitSentences(after).filter((r) => {
    const at = left.indexOf(after.slice(r.start, r.end));
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
}

export type Finding = 'ready' | 'answered' | 'cut' | 'compare' | 'one-cut' | 'same' | 'changed';

/** Büyük başlık yalnızca saklanan cevapların gösterdiğini söyler. */
export function finding(versions: readonly Pick<AttemptVersion, 'output'>[]): Finding {
  const [first, second] = versions.map((v) => v.output);
  if (versions.length === 1) return !first ? 'ready' : first.truncated ? 'cut' : 'answered';
  if (!first || !second) return 'compare';
  if (first.truncated || second.truncated) return 'one-cut';
  return first.text.trim() === second.text.trim() ? 'same' : 'changed';
}
