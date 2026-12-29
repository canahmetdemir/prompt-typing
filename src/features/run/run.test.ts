import { describe, expect, it } from 'vitest';
import { addedSentences, finding, versionIndex } from './run.ts';

const source = { provider: 'anthropic' as const, model: 'm', at: 0 };
const out = (text: string, truncated = false) => ({ output: { text, truncated, source } });
const none = { output: null };

describe('versionIndex', () => {
  it('falls back to the latest version', () => {
    expect(versionIndex('2', 3)).toBe(1);
    expect(versionIndex('9', 3)).toBe(2);
    expect(versionIndex(undefined, 0)).toBe(-1);
  });
});

describe('addedSentences', () => {
  const pick = (before: string, after: string) => addedSentences(before, after).map((r) => after.slice(r.start, r.end));
  it('finds new and edited sentences only', () => {
    expect(pick('Bir. Üç.', 'Bir. İki. Üç.')).toEqual(['İki.']);
    expect(pick('Bir. Üç.', 'Bir. Dört.')).toEqual(['Dört.']);
    expect(pick('Bir.', 'Bir. Bir.')).toEqual(['Bir.']);
    expect(pick('Bir. İki.', 'Bir.')).toEqual([]);
  });
});

describe('finding', () => {
  it('never claims a change unless two answers exist and differ', () => {
    expect(finding([none])).toBe('ready');
    expect(finding([out('a')])).toBe('answered');
    expect(finding([out('a', true)])).toBe('cut');
    expect(finding([out('a'), none])).toBe('compare');
    expect(finding([none, out('a')])).toBe('compare');
    expect(finding([out('a'), out('a ')])).toBe('same');
    expect(finding([out('a'), out('b')])).toBe('changed');
    expect(finding([out('a'), out('b', true)])).toBe('one-cut');
  });
});
