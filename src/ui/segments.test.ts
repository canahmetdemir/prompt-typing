import { describe, expect, it } from 'vitest';
import { segments } from './segments.ts';
import { kindFill } from './tone.ts';

describe('segments', () => {
  it('keeps the text whole and orders kinds as POINT_KINDS', () => {
    const parts = segments('abcdef', [
      { start: 2, end: 4, kind: 'form' },
      { start: 0, end: 4, kind: 'goal' },
      { start: 5, end: 99, kind: 'limits' },
    ]);
    expect(parts.map((p) => [p.text, p.kinds])).toEqual([
      ['ab', ['goal']], ['cd', ['goal', 'form']], ['e', []], ['f', ['limits']],
    ]);
  });

  it('returns nothing for an empty text', () => {
    expect(segments('', [])).toEqual([]);
  });

  it('fills several kinds with hard-stop bands', () => {
    expect(kindFill([])).toBeUndefined();
    expect(kindFill(['goal', 'form']))
      .toBe('linear-gradient(to bottom, var(--kind-goal) 0% 50%, var(--kind-form) 50% 100%)');
  });
});
