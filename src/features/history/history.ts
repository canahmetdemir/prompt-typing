import type { PointKind } from '../../contracts/content.ts';
import { HISTORY_MIN_ATTEMPTS } from '../../contracts/limits.ts';
import type { KindHistory } from '../../domain/index.ts';

export type Finding =
  | { type: 'few'; have: number }
  | { type: 'all' }
  /** dominant: parça istendiği denemelerin çoğunda ve diğerlerinden sık atlanmış. */
  | { type: 'dominant' | 'some'; kind: PointKind; asked: number; missed: number };

export function finding({ attempts, perKind, mostMissed }: KindHistory): Finding {
  if (attempts.length < HISTORY_MIN_ATTEMPTS) return { type: 'few', have: attempts.length };
  const top = perKind.find((c) => c.kind === mostMissed);
  if (!top) return { type: 'all' };
  const share = (c: { asked: number; said: number }) => (c.asked - c.said) / c.asked;
  const missed = top.asked - top.said;
  const dominant = missed * 2 > top.asked && perKind.every((c) => c === top || share(c) < share(top));
  return { type: dominant ? 'dominant' : 'some', kind: top.kind, asked: top.asked, missed };
}

export type Cell = 'said' | 'missing' | 'unasked';

export function cells({ attempts }: KindHistory, kind: PointKind): Cell[] {
  return attempts.map((a) => (a.said.includes(kind) ? 'said' : a.missing.includes(kind) ? 'missing' : 'unasked'));
}

/** Yerel takvim gününe göre; daha eski veya ileri tarihler için null. */
export function recentDay(at: number, now: number): 'today' | 'yesterday' | null {
  const day = (ms: number) => new Date(ms).toDateString();
  if (day(at) === day(now)) return 'today';
  const before = new Date(now);
  before.setDate(before.getDate() - 1);
  return day(at) === before.toDateString() ? 'yesterday' : null;
}
