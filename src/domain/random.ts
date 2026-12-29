/** `rng` [0, 1) verir; dizi boş olmamalı. */
export function randomItem<T>(items: readonly T[], rng: () => number): T {
  return items[Math.min(Math.floor(rng() * items.length), items.length - 1)]!;
}
