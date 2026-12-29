import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Task } from '../contracts/content.ts';
import type { Attempt, IneligibleReason, WarmupResult } from '../contracts/data.ts';
import type { Analysis, WordStat } from '../contracts/engine.ts';
import { COMPOSE_MAX_PAUSES, DELTA_MIN_RESULTS, DELTA_WINDOW, REPEAT_WINDOW_DAYS } from '../contracts/limits.ts';
import {
  contextReasons, createComposeTracker, diffEdit, personalBest, personalDelta, slowWords, suggestTask, warmupFor,
} from './index.ts';

const task = (id: string, topic: Task['topic'] = 'work') => ({ id, topic }) as Task;
const attempt = (taskId: string, updatedAt: number, lang: Attempt['lang'] = 'tr') =>
  ({ taskId, updatedAt, lang }) as Attempt;
let nextId = 0;
const warmup = (netWpm: number, over: Partial<WarmupResult> = {}, engineVersion = 1): WarmupResult => ({
  id: String(nextId), finishedAt: ++nextId, taskId: 't', taskRev: 1, textHash: 'h', lang: 'tr', inputKind: 'physical',
  analysis: { netWpm, engineVersion } as Analysis, ineligible: [], ...over,
});

describe('suggestTask', () => {
  const tasks = [task('a'), task('b'), task('c', 'plan')];
  const pick = (attempts: Attempt[], topic: Task['topic'] | 'any' = 'work') =>
    suggestTask(tasks, { topic, lang: 'tr' }, attempts, () => 0.99)?.id;

  it('prefers untried tasks of the topic, then the one tried longest ago', () => {
    expect(pick([attempt('b', 5)])).toBe('a');
    // Bir görevin son denemesi sayılır.
    expect(pick([attempt('a', 1), attempt('b', 2), attempt('a', 3)])).toBe('b');
    expect(pick([attempt('a', 1), attempt('b', 2)], 'any')).toBe('c');
  });

  it('counts attempts per language and returns null for an empty topic', () => {
    expect(pick([attempt('a', 1), attempt('b', 2, 'en')])).toBe('b');
    expect(pick([], 'code')).toBeUndefined();
  });
});

describe('warmupFor', () => {
  const tasks = [task('a'), task('b'), task('c'), task('p', 'plan')];

  it('takes another task of the same topic, the least recently typed one', () => {
    for (const rng of [() => 0, () => 0.5, () => 0.999]) expect(warmupFor(tasks[0]!, tasks, [], rng)?.id).not.toBe('a');
    const done = [warmup(1, { taskId: 'b' }), warmup(1, { taskId: 'c' })];
    expect(warmupFor(tasks[0]!, tasks, done, () => 0.9)?.id).toBe('b');
  });

  it('returns null when the topic has no other task', () => {
    expect(warmupFor(tasks[3]!, tasks, [], () => 0)).toBeNull();
  });
});

describe('records', () => {
  const window = REPEAT_WINDOW_DAYS * 86_400_000;

  it('marks a text repeated inside the window', () => {
    expect(contextReasons({ finishedAt: window, lastCompletedAt: null })).toEqual([]);
    expect(contextReasons({ finishedAt: window, lastCompletedAt: 1 })).toEqual(['repeat-text']);
    expect(contextReasons({ finishedAt: window, lastCompletedAt: 0 })).toEqual([]);
  });

  it('personalBest keeps languages and input kinds apart and skips ineligible or old results', () => {
    const results = [
      warmup(40), warmup(50), warmup(50), warmup(90, { lang: 'en' }), warmup(91, { inputKind: 'touch' }),
      warmup(92, { ineligible: ['repeat-text'] }), warmup(93, {}, 0),
    ];
    expect(personalBest(results, { lang: 'tr', inputKind: 'physical' })).toBe(results[1]);
    expect(personalBest(results, { lang: 'en', inputKind: 'touch' })).toBeNull();
  });

  it('personalDelta compares with the median of recent comparable results', () => {
    const old = warmup(1000);
    const recent = Array.from({ length: DELTA_WINDOW }, (_, i) =>
      warmup(50, { ineligible: (i % 2 ? ['repeat-text'] : []) as IneligibleReason[] }));
    const noise = [warmup(500, { lang: 'en' }), warmup(500, { ineligible: ['idle'] })];
    const now = warmup(60);
    const later = warmup(999);
    expect(personalDelta(now, [old, ...recent, ...noise, now, later])).toBeCloseTo(0.2);
    expect(personalDelta(now, recent.slice(0, DELTA_MIN_RESULTS - 1))).toBeNull();
  });
});

describe('slowWords', () => {
  const target = 'bir iki üç dört beş altı';
  const stats = (waits: (number | null)[]): Analysis => {
    const spans = [...target.matchAll(/\S+/g)].map((m) => [m.index, m.index + m[0].length] as const);
    const words: WordStat[] = spans.map(([start, end], i) => ({ start, end, waitMs: waits[i] ?? null, errorPositions: 0 }));
    return { words } as unknown as Analysis;
  };

  it('returns the longest waits at or above twice the median, at most three', () => {
    expect(slowWords(stats([100, 100, 100, 200, 199, null]), target).map((w) => w.text)).toEqual(['dört']);
    expect(slowWords(stats([100, 100, 100, 100, 100, 100]), target)).toEqual([]);
    const many = slowWords(stats([10, 10, 10, 10, 10, 10].map((v, i) => (i < 4 ? v : 90 + i))), target);
    expect(many.map((w) => w.waitMs)).toEqual([95, 94]);
    expect(slowWords({ words: [] } as unknown as Analysis, '')).toEqual([]);
  });

  it('is limited to the slow word count', () => {
    const long = { words: Array.from({ length: 11 }, (_, i) => ({ start: i, end: i + 1, waitMs: i < 6 ? 1 : 10 + i, errorPositions: 0 })) };
    expect(slowWords(long as unknown as Analysis, 'abcdefghijk').map((w) => w.text)).toEqual(['k', 'j', 'i']);
  });
});

const text = fc.string({ unit: fc.constantFrom('a', 'b', ' ', 'ş', '\n'), maxLength: 30 });

describe('diffEdit', () => {
  it('applying the diff reproduces the new value, and the edit is minimal at both ends', () => {
    fc.assert(fc.property(text, text, (before, after) => {
      const { at, removed, inserted } = diffEdit(before, after);
      const added = after.slice(at, at + inserted);
      expect(before.slice(0, at) + added + before.slice(at + removed)).toBe(after);
      if (removed > 0 && inserted > 0) {
        expect(before[at]).not.toBe(added[0]);
        expect(before[at + removed - 1]).not.toBe(added.at(-1));
      }
      if (before === after) expect([removed, inserted]).toEqual([0, 0]);
    }), { numRuns: 1000 });
  });
});

/** Gerçek metni tutup izleyiciyi diffEdit ile besler. */
function writer(openedAt = 0) {
  const tracker = createComposeTracker(openedAt);
  let value = '';
  const set = (t: number, next: string, pasted = false) => {
    tracker.apply({ op: 'edit', t, ...diffEdit(value, next), pasted });
    value = next;
  };
  return { tracker, set, get value() { return value; } };
}

describe('createComposeTracker', () => {
  it('reports nothing before the first edit', () => {
    expect(createComposeTracker(100).stats(99_999)).toEqual({
      firstKeyMs: null, activeMs: 0, typedChars: 0, pastedChars: 0, deletedChars: 0, pauses: [],
    });
  });

  it('counts thinking time, active time, characters and pauses', () => {
    const w = writer(1000);
    w.set(4000, 'M');
    w.set(5000, 'Me');
    w.set(7000, 'Mer');
    w.set(10_000, 'Merh');
    w.set(10_500, 'Mer');
    w.set(10_600, 'Mer yapıştırılan', true);
    expect(w.tracker.stats(11_000)).toEqual({
      firstKeyMs: 3000, activeMs: 1000 + 2000 + 500 + 100 + 400,
      typedChars: 4, pastedChars: 13, deletedChars: 1, pauses: [{ at: 3, ms: 3000 }],
    });
    // Son değişiklikten sonraki uzun bekleme ne etkin süreye ne duraklara girer.
    expect(w.tracker.stats(60_000).activeMs).toBe(3600);
  });

  it('leaves away time out of thinking, pauses and active time', () => {
    const w = writer();
    w.tracker.apply({ op: 'leave', t: 100 });
    w.tracker.apply({ op: 'return', t: 5100 });
    w.set(6000, 'a');
    w.tracker.apply({ op: 'leave', t: 6500 });
    // Sekme gizlenmesi ve odak kaybı art arda gelebilir.
    w.tracker.apply({ op: 'leave', t: 9000 });
    w.tracker.apply({ op: 'return', t: 20_000 });
    w.set(20_500, 'ab');
    w.tracker.apply({ op: 'leave', t: 20_600 });
    w.tracker.apply({ op: 'return', t: 30_000 });
    w.set(33_000, 'abc');
    expect(w.tracker.stats(33_000)).toMatchObject({ firstKeyMs: 1000, activeMs: 1000, pauses: [{ at: 2, ms: 3100 }] });
    w.tracker.apply({ op: 'leave', t: 33_100 });
    expect(w.tracker.stats(90_000).activeMs).toBe(1100);
  });

  it('moves a pause with edits before it and ignores edits after it', () => {
    const w = writer();
    w.set(0, 'Selam. ');
    w.set(5000, 'Selam. Yarın');
    w.set(5100, 'Merhaba, Selam. Yarın');
    w.set(5200, 'Merhaba, Selam. Yarın gel');
    expect(w.tracker.stats(5200).pauses).toEqual([{ at: 16, ms: 5000 }]);
    w.set(5300, 'Selam. Yarın gel');
    expect(w.tracker.stats(5300).pauses).toEqual([{ at: 7, ms: 5000 }]);
  });

  it('keeps a pause while the text after it is corrected, drops it when the text before it is deleted', () => {
    const w = writer();
    w.set(0, 'Selam. ');
    w.set(5000, 'Selam. x');
    w.set(5100, 'Selam. ');
    w.set(5200, 'Selam. y');
    expect(w.tracker.stats(5200).pauses).toEqual([{ at: 7, ms: 5000 }]);
    w.set(5300, 'Selam.y');
    expect(w.tracker.stats(5300).pauses).toEqual([]);
  });

  it('drops pauses inside a replaced selection and records a pause that ends in a deletion', () => {
    const w = writer();
    w.set(0, 'bir iki ');
    w.set(3000, 'bir iki üç');
    w.set(3100, 'dört');
    expect(w.tracker.stats(3100).pauses).toEqual([]);
    w.set(9000, 'dör');
    expect(w.tracker.stats(9000).pauses).toEqual([{ at: 3, ms: 5900 }]);
  });

  it('keeps only the longest pauses, longest first, without losing the others', () => {
    const w = writer();
    let t = 0;
    for (let i = 1; i <= COMPOSE_MAX_PAUSES + 3; i++) w.set((t += 2000 + i * 100), 'a'.repeat(i));
    const { pauses } = w.tracker.stats(t);
    expect(pauses).toHaveLength(COMPOSE_MAX_PAUSES);
    expect(pauses.map((p) => p.ms)).toEqual([2800, 2700, 2600, 2500, 2400]);
    // En uzunların üstü silinince sıradakiler görünür.
    w.set(t + 10, 'aaa');
    expect(w.tracker.stats(t + 10).pauses.map((p) => p.ms)).toEqual([2400, 2300, 2200]);
  });

  it('pause positions always stay inside the text and character counts add up', () => {
    fc.assert(fc.property(fc.array(fc.tuple(text, fc.integer({ min: 0, max: 5000 }), fc.boolean())), (steps) => {
      const w = writer();
      let t = 0;
      for (const [next, gap, pasted] of steps) w.set((t += gap), next, pasted);
      const s = w.tracker.stats(t);
      for (const pause of s.pauses) {
        expect(pause.at).toBeGreaterThanOrEqual(0);
        expect(pause.at).toBeLessThanOrEqual(w.value.length);
      }
      expect(s.typedChars + s.pastedChars - s.deletedChars).toBe(w.value.length);
      expect(s.activeMs).toBeLessThanOrEqual(t);
    }), { numRuns: 500 });
  });
});
