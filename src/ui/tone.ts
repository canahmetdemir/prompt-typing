import type { PointKind } from '../contracts/content.ts';

/** Bir veya birkaç parçanın zemini: parça sırasıyla, keskin geçişli yatay şeritler. */
export function kindFill(kinds: readonly PointKind[]): string | undefined {
  if (kinds.length === 0) return undefined;
  const share = 100 / kinds.length;
  const stops = kinds.map((kind, i) => `var(--kind-${kind}) ${i * share}% ${(i + 1) * share}%`);
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}
