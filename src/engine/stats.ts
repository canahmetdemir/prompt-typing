import { CHARS_PER_WORD } from '../contracts/limits.ts';

/** Net hız için doğru, ham hız için basılan karakter sayısı verilir. */
export function wpm(chars: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  // İlk karakterin süresi ölçülmediği için sayıdan bir düşülür.
  return Math.max(chars - 1, 0) / CHARS_PER_WORD / (durationMs / 60_000);
}

/** Doğrusal enterpolasyon, konum (n − 1) × q; dizi sıralı ve boş olmayan olmalı. */
function quantile(sorted: readonly number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  const a = sorted[low]!;
  const b = sorted[Math.min(low + 1, sorted.length - 1)]!;
  return a + (b - a) * (at - low);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return quantile([...values].sort((a, b) => a - b), 0.5);
}

/** Örnek eşiğini çağıran uygular. */
export function rhythmOf(ikis: readonly number[]): number | null {
  if (ikis.length === 0) return null;
  const sorted = [...ikis].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  return q1 + q3 > 0 ? 100 * (1 - (q3 - q1) / (q3 + q1)) : null;
}
