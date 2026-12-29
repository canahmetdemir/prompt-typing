import { POINT_KINDS, type PointKind, type Task, type TextMark } from '../../contracts/content.ts';

/** Adresteki `v` 1'den başlayan sürüm numarasıdır; yoksa veya geçersizse son sürüm. */
export function versionNumber(v: string | undefined, count: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= count ? n : count;
}

/** Seçilebilecek parçalar; görev silinmişse hepsi. */
export function askedKinds(task: Task | undefined): readonly PointKind[] {
  return POINT_KINDS.filter((kind) => !task || task.points.some((p) => p.kind === kind));
}

export function unmarkedKinds(kinds: readonly PointKind[], marks: readonly TextMark[]): readonly PointKind[] {
  return kinds.filter((kind) => !marks.some((m) => m.kind === kind));
}
