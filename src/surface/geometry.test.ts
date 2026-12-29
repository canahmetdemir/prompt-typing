import { describe, expect, it } from 'vitest';
import { caretAt, firstVisibleRow, layoutRows } from './geometry.ts';

describe('surface geometry', () => {
  // Yazı tipleri farklı olunca aynı satırdaki ortalar birkaç piksel oynar.
  const boxes = [{ x: 0, y: 20, w: 7 }, { x: 7, y: 23, w: 11 }, { x: 0, y: 60, w: 9 }];
  const g = layoutRows(boxes, 40);

  it('groups mixed-font boxes into rows', () => {
    expect(g.rowOf).toEqual([0, 0, 1]);
    expect(g.rowTops).toEqual([0, 40]);
  });

  it('places the caret after the last cell at the end', () => {
    expect(caretAt(g, 1)).toEqual({ x: 7, row: 0, w: 11 });
    expect(caretAt(g, 3)).toEqual({ x: 9, row: 1, w: 9 });
    expect(caretAt(layoutRows([], 40), 0)).toBeNull();
  });

  it('keeps the active row in the upper half', () => {
    expect(firstVisibleRow(3, 5, 4)).toBe(0);
    for (const visible of [1, 2, 3, 5, 8]) {
      for (let row = 0; row < 30; row++) {
        const position = row - firstVisibleRow(row, visible, 30);
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThanOrEqual(Math.max(0, visible / 2 - 0.5));
      }
    }
  });
});
