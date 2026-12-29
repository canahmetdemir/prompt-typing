import { describe, expect, it } from 'vitest';
import { buildLines } from './model.ts';

const text = (lines: ReturnType<typeof buildLines>) =>
  lines.map((line) => line.map((g) => g.cells.map((c) => c.ch).join('')));

describe('buildLines', () => {
  it('has exactly one cell per target index, newlines and empty paragraphs included', () => {
    const target = 'Merhaba,\n\niyi  günler.\n';
    const cells = buildLines(target).flatMap((line) => line.flatMap((g) => g.cells));
    expect(cells.map((c) => c.i)).toEqual([...Array(target.length).keys()]);
    expect(cells.map((c) => c.ch).join('')).toBe(target.replaceAll('\n', '↵'));
  });

  it('breaks only at spaces and keeps punctuation and the newline with the last word', () => {
    expect(text(buildLines('Ali, gel.\n\nsen de'))).toEqual([['Ali,', ' ', 'gel.↵'], ['↵'], ['sen', ' ', 'de']]);
  });
});
