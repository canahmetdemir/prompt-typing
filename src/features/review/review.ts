import type { Review } from '../../contracts/ai.ts';
import { POINT_KINDS, type PointKind, type TextMark } from '../../contracts/content.ts';

/** `?v=` 1'den başlayan sürüm sırasıdır; yoksa veya geçersizse son sürüm. Sürüm yoksa -1. */
export function versionIndex(v: string | undefined, count: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : count - 1;
}

/**
 * Metnin sonunda çağrısı gösterilecek parçalar: modelin eksik dediği ve kullanıcının da cümle
 * işaretlemediği parçalar. İşaretli bir parçaya "ne istiyorsun?" diye sorulmaz; not olarak kalır.
 */
export function gapKinds(review: Review, marks: readonly TextMark[]): PointKind[] {
  return POINT_KINDS.filter((kind) =>
    review.missing.some((item) => item.kind === kind) && !marks.some((mark) => mark.kind === kind));
}

/** Akmakta olan JSON yanıtından "understood" alanının şimdiye kadar gelen kısmı. */
export function partialUnderstood(raw: string): string {
  const match = /"understood"\s*:\s*"((?:[^"\\]|\\u[\da-fA-F]{4}|\\[^u])*)/.exec(raw);
  if (!match) return '';
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return '';
  }
}
