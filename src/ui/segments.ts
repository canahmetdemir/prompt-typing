import { POINT_KINDS, type PointKind, type TextMark } from '../contracts/content.ts';

/** Metnin parçaları aynı kalan kesintisiz bölümü. */
export interface Segment { start: number; end: number; text: string; kinds: PointKind[] }

/** Üst üste binen işaretleri, her biri tek bir parça kümesi taşıyan bölümlere ayırır. */
export function segments(text: string, marks: readonly TextMark[]): Segment[] {
  const clamp = (n: number) => Math.min(Math.max(n, 0), text.length);
  const cuts = new Set([0, text.length]);
  for (const mark of marks) cuts.add(clamp(mark.start)).add(clamp(mark.end));
  const edges = [...cuts].sort((a, b) => a - b);
  return edges.slice(1).map((end, i) => {
    const start = edges[i]!;
    const kinds = POINT_KINDS.filter((kind) =>
      marks.some((m) => m.kind === kind && m.start <= start && m.end >= end));
    return { start, end, text: text.slice(start, end), kinds };
  });
}
