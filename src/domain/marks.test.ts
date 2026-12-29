import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { PointKind, Task, TextMark } from '../contracts/content.ts';
import type { Attempt } from '../contracts/data.ts';
import { HISTORY_MIN_ATTEMPTS, HISTORY_WINDOW } from '../contracts/limits.ts';
import {
  carryMarks, kindHistory, kindsAt, markedText, missingKinds, splitSentences, toggleMark,
} from './index.ts';

const sentences = (text: string) => splitSentences(text).map((r) => text.slice(r.start, r.end));
const mark = (start: number, end: number, kind: PointKind): TextMark => ({ start, end, kind });
const points = (...kinds: PointKind[]) => kinds.map((kind) => ({ kind, hint: { tr: '', en: '' } }));

describe('splitSentences', () => {
  it.each<[string, string[]]>([
    ['', []],
    [' \n\t ', []],
    ['Bir e-posta yaz. Kısa olsun!  Olur mu?', ['Bir e-posta yaz.', 'Kısa olsun!', 'Olur mu?']],
    ['satır bir\nsatır iki\r\n\nüç', ['satır bir', 'satır iki', 'üç']],
    ['Bekle... Sonra yaz?! Tamam… Bitti', ['Bekle...', 'Sonra yaz?!', 'Tamam…', 'Bitti']],
    ['He said "stop." Then (I left.) Done.', ['He said "stop."', 'Then (I left.)', 'Done.']],
    ['Saat 3.5 oldu. Örnek.com açılmıyor.', ['Saat 3.5 oldu.', 'Örnek.com açılmıyor.']],
    ['Ofisim 3. kat üzerinde. Gel.', ['Ofisim 3. kat üzerinde.', 'Gel.']],
    ['1. Önce selam ver\n2. Sonra sor', ['1. Önce selam ver', '2. Sonra sor']],
    ['Bütçem 500. Otel ucuz olsun.', ['Bütçem 500.', 'Otel ucuz olsun.']],
    ['Elma vb. Şeyler al. Dr. Ay ile Mr. Fox, e.g. Ada, i.e. Can, etc. Were here.',
      ['Elma vb. Şeyler al.', 'Dr. Ay ile Mr. Fox, e.g. Ada, i.e. Can, etc. Were here.']],
    ['Selam 👋. 🎉 Kutla! 𝒜 ok', ['Selam 👋.', '🎉 Kutla!', '𝒜 ok']],
    ['bitti. ama devam', ['bitti. ama devam']],
  ])('%j', (text, expected) => {
    expect(sentences(text)).toEqual(expected);
  });

  it('returns ordered, non-overlapping, trimmed ranges covering every non-space character', () => {
    const part = fc.constantFrom('a', 'B', 'ç', '3', '.', '!', '?', '…', '"', ')', ' ', '  ', '\n', '👋', 'vb', 'Dr', '\u00A0');
    const text = fc.oneof(fc.array(part, { maxLength: 40 }).map((p) => p.join('')), fc.string({ unit: 'binary' }));
    fc.assert(fc.property(text, (value) => {
      let end = 0;
      for (const range of splitSentences(value)) {
        expect(range.start).toBeGreaterThanOrEqual(end);
        expect(range.end).toBeGreaterThan(range.start);
        expect(value.slice(end, range.start).trim()).toBe('');
        const slice = value.slice(range.start, range.end);
        expect(slice).toBe(slice.trim());
        end = range.end;
      }
      expect(value.slice(end).trim()).toBe('');
    }), { numRuns: 500 });
  });
});

describe('marks', () => {
  const text = 'Bir. İki. Üç.';
  const marks = [mark(0, 4, 'goal'), mark(5, 9, 'form'), mark(10, 13, 'goal')];

  it('adds and removes a mark, keeping them sorted', () => {
    const added = toggleMark(marks, { start: 0, end: 4 }, 'context');
    expect(added.map((m) => [m.start, m.kind])).toEqual([[0, 'goal'], [0, 'context'], [5, 'form'], [10, 'goal']]);
    expect(toggleMark(added, { start: 0, end: 4 }, 'context')).toEqual(marks);
    expect(toggleMark([mark(5, 9, 'goal')], { start: 0, end: 4 }, 'limits')[0]!.start).toBe(0);
    // Aynı başlangıç, farklı bitiş: başka bir işarettir.
    expect(toggleMark(marks, { start: 0, end: 9 }, 'goal')).toHaveLength(4);
  });

  it('reads the kinds of a range and the text of a kind', () => {
    expect(kindsAt([mark(0, 4, 'form'), mark(0, 4, 'goal')], { start: 0, end: 4 })).toEqual(['goal', 'form']);
    expect(kindsAt(marks, { start: 0, end: 3 })).toEqual([]);
    expect(markedText(text, [...marks].reverse(), 'goal')).toBe('Bir. Üç.');
    expect(markedText(text, marks, 'limits')).toBeNull();
  });

  it('calls nothing missing while the text is unmarked', () => {
    const asked = points('limits', 'goal', 'context');
    expect(missingKinds(asked, [])).toEqual([]);
    expect(missingKinds(asked, marks)).toEqual(['context', 'limits']);
  });

  it('carries marks of unchanged sentences, matching duplicates in order', () => {
    expect(carryMarks(text, marks, 'Yeni. Üç. İki! Bir.')).toEqual([mark(6, 9, 'goal'), mark(15, 19, 'goal')]);
    const twice = [mark(0, 4, 'goal'), mark(5, 9, 'form')];
    expect(carryMarks('Bir. Bir.', twice, 'Ek. Bir. Bir. Bir.'))
      .toEqual([mark(4, 8, 'goal'), mark(9, 13, 'form')]);
    expect(carryMarks('', [], 'Bir.')).toEqual([]);
  });
});

describe('kindHistory', () => {
  const task = (id: string, ...kinds: PointKind[]) => ({ id, points: points(...kinds) }) as unknown as Task;
  const tasks = [task('a', 'goal', 'context'), task('b', 'goal', 'form')];
  const attempt = (id: number, taskId: string, ...versions: PointKind[][]) => ({
    id: String(id), taskId, updatedAt: id,
    versions: versions.map((kinds) => ({ marks: kinds.map((kind) => mark(0, 1, kind)) })),
  }) as unknown as Attempt;

  it('counts only asked kinds of the latest marked version', () => {
    const history = kindHistory([
      attempt(3, 'b', ['goal', 'limits']),
      attempt(1, 'a', [], ['goal']),
      attempt(2, 'a', ['goal'], []),
      attempt(4, 'gone', ['goal']),
      attempt(5, 'a'),
    ], tasks);
    expect(history.attempts).toEqual([
      { attemptId: '1', said: ['goal'], missing: ['context'] },
      { attemptId: '3', said: ['goal'], missing: ['form'] },
    ]);
    expect(history.perKind).toEqual([
      { kind: 'goal', asked: 2, said: 2 },
      { kind: 'context', asked: 1, said: 0 },
      { kind: 'form', asked: 1, said: 0 },
    ]);
    expect(history.mostMissed).toBeNull();
  });

  it('keeps the newest window', () => {
    const all = Array.from({ length: HISTORY_WINDOW + 2 }, (_, i) => attempt(i, 'a', ['goal']));
    const ids = kindHistory(all.reverse(), tasks).attempts.map((a) => a.attemptId);
    expect(ids).toHaveLength(HISTORY_WINDOW);
    expect([ids[0], ids.at(-1)]).toEqual(['2', String(HISTORY_WINDOW + 1)]);
  });

  it('names the highest missing share, then more misses, then the kind order', () => {
    const most = (...list: [string, PointKind[]][]) =>
      kindHistory(list.map(([id, kinds], i) => attempt(i, id, kinds)), tasks).mostMissed;
    expect(HISTORY_MIN_ATTEMPTS).toBe(3);
    // form 1/1, context 1/2.
    expect(most(['a', ['goal']], ['a', ['context']], ['b', ['goal']])).toBe('form');
    // form 1/1, context 2/2.
    expect(most(['a', ['goal']], ['a', ['goal']], ['b', ['goal']])).toBe('context');
    // context 1/1, form 1/1.
    expect(most(['a', ['goal']], ['b', ['goal']], ['gone', []], ['b', ['goal', 'form']])).toBe('context');
    expect(most(['a', ['goal', 'context']], ['a', ['goal', 'context']], ['b', ['goal', 'form']])).toBeNull();
  });
});
