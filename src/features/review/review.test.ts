import { describe, expect, it } from 'vitest';
import { gapKinds, partialUnderstood, versionIndex } from './review.ts';

describe('versionIndex', () => {
  it('reads a 1-based version and falls back to the latest', () => {
    expect(versionIndex('1', 3)).toBe(0);
    expect(versionIndex('3', 3)).toBe(2);
    for (const bad of [undefined, '', '0', '4', '-1', '1.5', 'x']) expect(versionIndex(bad, 3)).toBe(2);
    expect(versionIndex('1', 0)).toBe(-1);
  });
});

describe('partialUnderstood', () => {
  it('returns what has arrived so far', () => {
    expect(partialUnderstood('{"headline":"a","under')).toBe('');
    expect(partialUnderstood('{"understood": "Mağazaya \\"kibar\\" bir')).toBe('Mağazaya "kibar" bir');
    expect(partialUnderstood('{"understood":"a\\u00e7\\u0')).toBe('aç');
    expect(partialUnderstood('{"understood":"satır\\')).toBe('satır');
    expect(partialUnderstood('{"understood":"bitti","clear":[]}')).toBe('bitti');
  });
});

describe('gapKinds', () => {
  const missing = [{ kind: 'form' as const, text: 'a' }, { kind: null, text: 'b' }, { kind: 'result' as const, text: 'c' }, { kind: 'form' as const, text: 'd' }];
  const review = { headline: 'h', tip: 't', understood: 'u', clear: [], missing };

  it('lists each missing kind once, in part order, ignoring null', () => {
    expect(gapKinds(review, [])).toEqual(['result', 'form']);
  });

  it('leaves out parts the user marked', () => {
    expect(gapKinds(review, [{ start: 0, end: 1, kind: 'form' }])).toEqual(['result']);
  });
});
