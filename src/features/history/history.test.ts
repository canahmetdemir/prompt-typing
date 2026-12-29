import { describe, expect, it } from 'vitest';
import type { PointKind } from '../../contracts/content.ts';
import type { KindHistory } from '../../domain/index.ts';
import { cells, finding, recentDay } from './history.ts';

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ attemptId: String(i), said: [] as PointKind[], missing: [] as PointKind[] }));
const history = (n: number, perKind: KindHistory['perKind'], mostMissed: PointKind | null): KindHistory =>
  ({ attempts: rows(n), perKind, mostMissed });

describe('finding', () => {
  it('waits for enough marked attempts', () => {
    expect(finding(history(2, [], null))).toEqual({ type: 'few', have: 2 });
  });

  it('says so when nothing was skipped', () => {
    expect(finding(history(3, [{ kind: 'goal', asked: 3, said: 3 }], null))).toEqual({ type: 'all' });
  });

  it('is firm only for a majority that leads alone', () => {
    const lead = history(5, [{ kind: 'result', asked: 5, said: 1 }, { kind: 'form', asked: 5, said: 4 }], 'result');
    expect(finding(lead)).toEqual({ type: 'dominant', kind: 'result', asked: 5, missed: 4 });
    const half = history(4, [{ kind: 'result', asked: 4, said: 2 }], 'result');
    expect(finding(half).type).toBe('some');
    const tied = history(5, [{ kind: 'result', asked: 5, said: 1 }, { kind: 'form', asked: 5, said: 1 }], 'result');
    expect(finding(tied).type).toBe('some');
  });
});

describe('cells', () => {
  it('keeps unasked parts apart from missing ones', () => {
    const h: KindHistory = {
      attempts: [
        { attemptId: 'a', said: ['form'], missing: [] },
        { attemptId: 'b', said: [], missing: ['form'] },
        { attemptId: 'c', said: ['goal'], missing: [] },
      ],
      perKind: [], mostMissed: null,
    };
    expect(cells(h, 'form')).toEqual(['said', 'missing', 'unasked']);
  });
});

describe('recentDay', () => {
  const now = new Date(2026, 11, 29, 0, 30).getTime();
  it('uses calendar days', () => {
    expect(recentDay(new Date(2026, 11, 29, 0, 1).getTime(), now)).toBe('today');
    expect(recentDay(new Date(2026, 11, 28, 23, 59).getTime(), now)).toBe('yesterday');
    expect(recentDay(new Date(2026, 11, 27, 23).getTime(), now)).toBeNull();
  });
});
