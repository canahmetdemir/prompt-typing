import { describe, expect, it } from 'vitest';
import type { AttemptVersion } from '../../contracts/data.ts';
import { looseSentences, mostImportant, versionNumber, writingSummary } from './analysis.ts';

const version = (text: string, typed: number, pauses: { at: number; ms: number }[] = []): AttemptVersion => ({
  savedAt: 0, text, marks: [], review: null, output: null,
  stats: { firstKeyMs: 12_000, activeMs: 108_000, typedChars: typed, pastedChars: 0, deletedChars: 0, pauses },
});

describe('analysis', () => {
  it('reads the version number from the address', () => {
    expect([undefined, '0', '1', '2', '3', 'x', '1.5'].map((v) => versionNumber(v, 2))).toEqual([2, 2, 1, 2, 2, 2, 2]);
  });

  it('picks the most important missing part', () => {
    expect(mostImportant(['form', 'context', 'result'])).toBe('result');
    expect(mostImportant([])).toBeNull();
  });

  it('keeps sentences that belong to no asked part', () => {
    const marks = [{ start: 0, end: 4, kind: 'goal' as const }, { start: 5, end: 9, kind: 'limits' as const }];
    const points = [{ kind: 'goal' as const, hint: { tr: '', en: '' } }];
    expect(looseSentences('Bir. İki. Üç.', marks, points)).toEqual(['İki.', 'Üç.']);
  });

  it('names the word after the longest pause', () => {
    const text = 'Kargo geldi, mesajıma bakmadılar.';
    const summary = writingSummary(version(text, text.length, [{ at: 13, ms: 6000 }]), undefined);
    expect(summary).toEqual({
      thinkingSeconds: 12, writingSeconds: 108, pause: { word: 'mesajıma', before: true, seconds: 6 },
    });
  });

  it('stays silent when the numbers cover only part of the writing', () => {
    expect(writingSummary(version('abcdef', 2), undefined)).toBeNull();
    expect(writingSummary(version('abcdef', 2), version('abcd', 4))).not.toBeNull();
  });
});
