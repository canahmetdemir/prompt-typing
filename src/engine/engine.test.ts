import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Analysis, type CellState, type EngineEvent, EventFlag } from '../contracts/engine.ts';
import { Aligner } from './align.ts';
import { analyze, createSession, hashText, median } from './index.ts';
import { rhythmOf } from './stats.ts';

const ins = (ch: string, t: number, flags = 0): EngineEvent => ({ op: 'insert', t, ch, code: null, flags });
const del = (t: number, count = 1, flags = 0): EngineEvent => ({ op: 'delete', t, count, code: null, flags });
const type = (s: string, start = 0, step = 200): EngineEvent[] =>
  [...s].map((ch, i) => ins(ch, start + i * step));

const blank = (target: string) =>
  Array.from({ length: target.length }, () => ({ state: 'pending' as CellState, extras: 0, got: null as string | null }));

function run(target: string, events: readonly EngineEvent[]) {
  const session = createSession(target);
  const cells = blank(target);
  const accepted = events.map((event) => {
    const step = session.apply(event);
    for (const { index, ...cell } of step.changes) cells[index] = cell;
    return step.accepted;
  });
  return { session, cells, accepted };
}

function result(target: string, events: readonly EngineEvent[]): Analysis {
  const { session } = run(target, events);
  return analyze({ target, events: session.log(), inputKind: 'physical' });
}

const states = (cells: { state: CellState }[]) => cells.map((c) => c.state);
const waits = (a: Analysis) => a.words.map((w) => w.waitMs);

describe('motor, örnek', () => {
  it('worked-example', () => {
    // "evet, bugün": bir harf yanlış basılıp düzeltiliyor, bir harf atlanıyor.
    const events = [
      ins('e', 0), ins('v', 300), ins('e', 500), ins('t', 700), ins('.', 900), del(1200),
      ins(',', 1500), ins(' ', 1700), ins('b', 2100), ins('g', 2300), ins('ü', 2700), ins('n', 3000),
    ];
    const a = result('evet, bugün', events);
    expect(a.counts).toEqual({
      target: 11, correct: 10, residual: 1, erasedWrong: 1, erasedCorrect: 0, inserted: 11, deleteActions: 1,
    });
    expect(a.durationMs).toBe(3000);
    expect(a.rawWpm).toBeCloseTo((10 / 5) / (3000 / 60_000));
    expect(a.netWpm).toBeCloseTo((9 / 5) / (3000 / 60_000));
    expect(a.accuracy).toBeCloseTo(10 / 12);
    expect(a.residualErrorRate).toBeCloseTo(1 / 12);
    expect(a.correctedErrorRate).toBeCloseTo(1 / 12);
    expect(a.rhythm).toBeNull();
    expect(a.words).toEqual([
      { start: 0, end: 5, waitMs: 300, errorPositions: 1 },
      { start: 6, end: 11, waitMs: 400, errorPositions: 1 },
    ]);
  });
});

describe('motor, kelimeler', () => {
  it('splits on spaces and newlines, keeps punctuation, counts the wait before the first letter', () => {
    const a = result('Selam,\n\nne haber?', [...type('Selam,\n\n'), ...type('ne ', 4000), ...type('haber?', 4600)]);
    expect(a.words.map((w) => [w.start, w.end])).toEqual([[0, 6], [8, 10], [11, 17]]);
    // "ne" öncesi bekleme: son satır sonu 1400, "n" 4000.
    expect(waits(a)).toEqual([200, 2600, 200]);
  });

  it('does not measure the very first character or waits above the limit', () => {
    expect(waits(result('a bc', [ins('a', 0), ins(' ', 100), ins('b', 6000), ins('c', 6200)]))).toEqual([null, 200]);
    expect(waits(result('ab', [ins('a', 0), ins('b', 5001)]))).toEqual([null]);
  });
});

describe('motor, istatistik', () => {
  it('rhythm-reference', () => {
    expect(rhythmOf([300, 200, 200, 200, 300, 300, 200, 400, 200, 400, 300])).toBeCloseTo(80);
  });

  it('median and hash', () => {
    expect(median([])).toBeNull();
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(hashText('')).toBe('cbf29ce484222325');
    expect(hashText('a')).toBe('af63dc4c8601ec8c');
    expect(hashText('foobar')).toBe('85944171f73967e8');
  });
});

describe('motor, hizalama', () => {
  it('skipped-letter-resyncs', () => {
    const target = 'merhaba dost';
    const { session, cells } = run(target, type('mrhaba dost'));
    expect(session.status).toBe('finished');
    expect(cells[1]!.state).toBe('skipped');
    expect(states(cells).filter((s) => s === 'correct')).toHaveLength(11);
    expect(result(target, type('mrhaba dost')).counts.residual).toBe(1);
  });

  it('extra-letter-holds-cursor', () => {
    const target = 'selam sana';
    const { session, cells } = run(target, type('sella'));
    expect(session.cursor).toBe(4);
    expect(states(cells).slice(0, 4)).toEqual(['correct', 'correct', 'correct', 'correct']);
    // İki l'den hangisinin fazla olduğu belirsiz; geri izleme eşleşmeyi sonrakine verir.
    expect(cells.map((c) => c.extras).filter(Boolean)).toEqual([1]);
    expect(cells[2]!.extras).toBe(1);
    expect(result(target, type('sellam sana')).counts.residual).toBe(1);
  });

  it('wrong cells carry the typed character, and only while wrong', () => {
    const { session, cells } = run('kedi', type('kwd'));
    expect(cells.map((c) => c.got)).toEqual([null, 'w', null, null]);
    session.apply(del(900, 2));
    expect(session.apply(ins('r', 1000)).changes).toEqual([{ index: 1, state: 'wrong', extras: 0, got: 'r' }]);
    session.apply(del(1100));
    expect(session.apply(ins('e', 1200)).changes).toEqual([{ index: 1, state: 'correct', extras: 0, got: null }]);
  });

  it('transposition-no-jump', () => {
    const session = createSession('the quick');
    type('teh q').forEach((event, i) => expect(session.apply(event).cursor).toBeLessThanOrEqual(i + 1));
    const { cells } = run('the quick', type('teh q'));
    expect(session.cursor).toBe(5);
    expect(states(cells).slice(0, 5)).toEqual(['correct', 'wrong', 'wrong', 'correct', 'correct']);
    expect(result('the quick', type('teh quick')).counts.residual).toBe(2);
  });

  it('blocks-after-8-wrong', () => {
    const { session, accepted } = run('abcdefghijklmnopqrstuvwxyz', type('zzzzzzzzzzzz'));
    expect(accepted.filter(Boolean)).toHaveLength(8);
    expect(session.blocked).toBe(true);
    expect(session.typed).toBe('zzzzzzzz');
    expect(session.log()).toHaveLength(8);
    session.apply(del(5000));
    expect(session.blocked).toBe(false);
    expect(session.apply(ins('h', 5200)).accepted).toBe(true);
  });

  it('skip-then-erase-is-IFd', () => {
    const target = 'evet oldu';
    const events = [...type('evt o'), del(1200, 3), ...type('et oldu', 1400)];
    const a = result(target, events);
    expect(a.counts).toMatchObject({ erasedCorrect: 3, erasedWrong: 0, residual: 0 });
    expect(a.accuracy).toBe(1);
    expect(a.words[0]!.errorPositions).toBe(1);
  });

  it('raw-wpm-ignores-skipped', () => {
    const a = result('merhaba dost', type('mrhaba dost', 0, 100));
    expect(a.counts.residual).toBe(1);
    expect(a.rawWpm).toBeCloseTo((10 / 5) / (1000 / 60_000));
    expect(a.netWpm).toBeCloseTo(a.rawWpm);
  });

  it('enter-counts-one', () => {
    const a = result('a\nb', type('a\nb'));
    expect(a.counts).toMatchObject({ target: 3, correct: 3, inserted: 3, residual: 0 });
  });

  it('last-char-wrong-finishes', () => {
    const { session, cells } = run('abc', type('abx'));
    expect(session.status).toBe('finished');
    expect(cells[2]!.state).toBe('wrong');
    expect(session.apply(del(900)).accepted).toBe(false);
    expect(session.typed).toBe('abx');
  });
});

describe('motor, zaman', () => {
  const words = 'abcdefghij'.repeat(4);

  it('held-backspace-one-action', () => {
    const events = [
      ...type('abcx'), del(900), del(950, 1, EventFlag.REPEAT), del(1000, 1, EventFlag.REPEAT),
      ...type('bcde', 1200),
    ];
    const a = result('abcde', events);
    expect(a.counts).toMatchObject({ deleteActions: 1, erasedCorrect: 2, erasedWrong: 1 });
  });

  it('gap-over-5s-not-iki', () => {
    const a = result('abcd', [ins('a', 0), ins('b', 5000), ins('c', 10_001), ins('d', 10_201)]);
    expect(waits(a)).toEqual([5000]);
    expect(a.durationMs).toBe(10_201);
  });

  it('idle-30s', () => {
    expect(result('ab', [ins('a', 0), ins('b', 29_999)]).issues).not.toContain('idle');
    expect(result('ab', [ins('a', 0), ins('b', 30_000)]).issues).toContain('idle');
  });

  it('blur-keeps-clock', () => {
    const a = result('abcd', [
      { op: 'blur', t: 500 }, ins('a', 1000), ins('b', 1200), { op: 'blur', t: 1300 }, ins('c', 4000), ins('d', 4200),
    ]);
    expect(a.durationMs).toBe(3200);
    expect(a.issues).toContain('blurred');
    // a→b ve c→d; odak kaybını aşan b→c beklemesi sayılmaz.
    expect(waits(a)).toEqual([200]);
  });

  it('coarse-clock-hides-rhythm', () => {
    const fine = result(words, type(words, 0, 187));
    expect(fine.coarseClock).toBe(false);
    expect(fine.rhythm).toBe(100);
    const coarse = result(words, type(words, 0, 200));
    expect(coarse.coarseClock).toBe(true);
    expect(coarse.rhythm).toBeNull();
    const touch = analyze({ target: words, events: type(words, 0, 187), inputKind: 'touch' });
    expect(touch.rhythm).toBeNull();
  });

  it('iki-skips-first-key-after-delete', () => {
    // b silmeden sonraki ilk tuş: ondan önceki uzun bekleme ölçülmez.
    const a = result('abcd', [...type('ax'), del(400), ins('b', 4000), ins('c', 4200), ins('d', 4400)]);
    expect(waits(a)).toEqual([200]);
  });

  it('normalizes time and drops events before the first insert', () => {
    const { session } = run('abc', [del(1), { op: 'blur', t: 2 }, ins('a', 100.4), ins('b', 90), ins('c', 351)]);
    expect(session.log().map((e) => e.t)).toEqual([0, 0, 251]);
    expect(session.status).toBe('finished');
  });
});

describe('motor, özellik', () => {
  const alphabet = fc.constantFrom('a', 'b', 'ç', ',', '.', ' ', '\n');
  const target = fc.string({ unit: alphabet, minLength: 1, maxLength: 60 });
  // Çoğunlukla hedefi izleyen, arada yanlış, atlama, fazla karakter ve silme yapan bir yazar.
  const op = fc.oneof(
    { weight: 12, arbitrary: fc.constant({ kind: 'next' as const }) },
    { weight: 2, arbitrary: alphabet.map((ch) => ({ kind: 'char' as const, ch })) },
    { weight: 1, arbitrary: fc.integer({ min: 2, max: 3 }).map((skip) => ({ kind: 'skip' as const, skip })) },
    { weight: 2, arbitrary: fc.integer({ min: 1, max: 10 }).map((count) => ({ kind: 'delete' as const, count })) },
  );
  type Op = typeof op extends fc.Arbitrary<infer T> ? T : never;
  const ops = fc.array(op, { maxLength: 120 });
  const gap = fc.array(fc.integer({ min: 0, max: 7000 }), { minLength: 1, maxLength: 10 });

  function drive(text: string, list: readonly Op[], gaps: readonly number[]) {
    const session = createSession(text);
    const cells = blank(text);
    let t = 0;
    list.forEach((o, i) => {
        t += gaps[i % gaps.length]!;
        const at = session.cursor + (o.kind === 'skip' ? o.skip - 1 : 0);
        const event = o.kind === 'delete' ? del(t, o.count) : ins(o.kind === 'char' ? o.ch : text[at] ?? 'a', t);
        for (const { index, ...cell } of session.apply(event).changes) cells[index] = cell;
    });
    return { session, cells };
  }

  function fromScratch(text: string, typed: string) {
    const aligner = new Aligner(text);
    for (const ch of typed) aligner.insert(ch);
    const path = aligner.path();
    return {
      cursor: aligner.cursor,
      cells: [...text].map((_, i) => ({
        state: path.cells[i] ?? 'pending',
        extras: path.extras[i] ?? 0,
        got: path.cells[i] === 'wrong' ? typed[path.typed.findIndex((l) => l.pos === i)]! : null,
      })),
    };
  }

  const analyzed = (text: string, events: readonly EngineEvent[]) =>
    analyze({ target: text, events, inputKind: 'physical' });

  it('Yeniden oynatma aynı sonucu verir', () => {
    fc.assert(fc.property(target, ops, gap, (text, list, gaps) => {
      const { session, cells } = drive(text, list, gaps);
      const again = run(text, session.log());
      expect(again.session.log()).toEqual(session.log());
      expect(again.cells).toEqual(cells);
      expect(analyzed(text, again.session.log())).toEqual(analyzed(text, session.log()));
    }));
  });

  it('oranlar 0–1; net ≤ ham; C + INF = max(|P|,|T|)', () => {
    fc.assert(fc.property(target, ops, gap, (text, list, gaps) => {
      const { session } = drive(text, list, gaps);
      const a = analyzed(text, session.log());
      for (const rate of [a.accuracy, a.residualErrorRate, a.correctedErrorRate]) {
        expect(rate).toBeGreaterThanOrEqual(0);
        expect(rate).toBeLessThanOrEqual(1);
      }
      expect(a.netWpm).toBeLessThanOrEqual(a.rawWpm);
      expect(a.counts.correct + a.counts.residual).toBe(Math.max(text.length, session.typed.length));
    }), { numRuns: 300 });
  });

  it('canlı hücre değişimlerinin toplamı baştan hizalamaya eşit', () => {
    fc.assert(fc.property(target, ops, (text, list) => {
      const { session, cells } = drive(text, list, [100]);
      const fresh = fromScratch(text, session.typed);
      expect(session.cursor).toBe(fresh.cursor);
      expect(cells).toEqual(fresh.cells);
    }), { numRuns: 1000 });
  });

  it('ekle-sil durumu geri getirir', () => {
    fc.assert(fc.property(target, ops, fc.string({ unit: alphabet, minLength: 1, maxLength: 6 }), (text, list, extra) => {
      const { session, cells } = drive(text, list, [100]);
      const before = { typed: session.typed, cursor: session.cursor, blocked: session.blocked };
      const after = cells.map((c) => ({ ...c }));
      let added = 0;
      for (const ch of extra) {
        const step = session.apply(ins(ch, 1e6));
        if (step.accepted) added++;
        for (const { index, ...cell } of step.changes) after[index] = cell;
      }
      fc.pre(session.status === 'running' && added > 0);
      for (const { index, ...cell } of session.apply(del(2e6, added)).changes) after[index] = cell;
      expect({ typed: session.typed, cursor: session.cursor, blocked: session.blocked }).toEqual(before);
      expect(after).toEqual(cells);
    }), { numRuns: 500 });
  });
});
