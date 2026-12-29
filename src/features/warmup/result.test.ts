import { describe, expect, it } from 'vitest';
import type { WarmupResult } from '../../contracts/data.ts';
import type { Analysis, WordStat } from '../../contracts/engine.ts';
import { ENGINE_VERSION } from '../../engine/index.ts';
import { bareWord, findings, lastCompleted } from './result.ts';

const result = (id: string, netWpm: number, over: Partial<WarmupResult> = {}, words: WordStat[] = []) => ({
  id, finishedAt: Number(id), lang: 'tr', inputKind: 'physical', textHash: 'h', ineligible: [],
  analysis: { netWpm, words, engineVersion: ENGINE_VERSION } as unknown as Analysis,
  ...over,
}) as WarmupResult;

it('strips the punctuation around a word', () => {
  expect(bareWord('(değildir.)')).toBe('değildir');
  expect(bareWord('e-posta,')).toBe('e-posta');
  expect(bareWord('...')).toBe('...');
});

it('finds the longest-waited word', () => {
  const words = [
    { start: 0, end: 2, waitMs: 100, errorPositions: 0 }, { start: 3, end: 6, waitMs: 900, errorPositions: 0 },
    { start: 7, end: 9, waitMs: 100, errorPositions: 0 }, { start: 10, end: 12, waitMs: 100, errorPositions: 0 },
  ];
  expect(findings(result('1', 40, {}, words), 'ab cd, ef gh', []).slow).toEqual([{ text: 'cd', waitMs: 900, share: 1 }]);
});

describe('records', () => {
  it('tells a first record from a new one and an ineligible run', () => {
    expect(findings(result('1', 40), '', []).record).toBe('first');
    expect(findings(result('2', 50), '', [result('1', 40)]).record).toBe('new');
    expect(findings(result('2', 30), '', [result('1', 40)]).record).toBeNull();
    const out = findings(result('2', 90, { ineligible: ['blurred'] }), '', [result('1', 40)]);
    expect([out.record, out.reason]).toEqual([null, 'blurred']);
  });

  it('returns the latest completion of the same text', () => {
    expect(lastCompleted([result('5', 1), result('9', 1), result('20', 1, { textHash: 'x' })], 'h')).toBe(9);
    expect(lastCompleted([], 'h')).toBeNull();
  });
});
