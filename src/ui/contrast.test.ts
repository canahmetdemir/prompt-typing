import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { POINT_KINDS } from '../contracts/content.ts';

const css = readFileSync(resolve(import.meta.dirname, 'tokens.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6}|rgba\([^)]*\))/g)].map((m) => [m[1], m[2]]));
}

const light = block('\n:root');
const themes = { light, dark: { ...light, ...block(":root[data-theme='dark']") } };

/** Saydam renk, altındaki zeminle karıştırılır. */
function rgb(colour: string, under = '#000000'): number[] {
  if (colour.startsWith('#')) return [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  const [r, g, b, a] = colour.match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  const base = rgb(under);
  return [r, g, b].map((c, i) => c * a + base[i]! * (1 - a));
}

function luminance(channels: number[]): number {
  const [r, g, b] = channels.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(text: string, background: string, under?: string): number {
  const [hi, lo] = [luminance(rgb(text)), luminance(rgb(background, under))].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TOPIC_TEXT = { message: 'on-colour', learn: 'on-colour', plan: 'on-colour', work: 'white', code: 'white' };

describe.each(Object.entries(themes))('contrast, %s theme', (_name, t) => {
  const pairs: [string, string][] = [
    ...['ink', 'muted', 'alarm'].flatMap((text) => ['ground', 'sheet', 'soft'].map((bg): [string, string] => [text, bg])),
    ['sheet', 'ink'],
    ...POINT_KINDS.map((kind): [string, string] => ['on-colour', `kind-${kind}`]),
    ...Object.entries(TOPIC_TEXT).map(([topic, text]): [string, string] => [text, `topic-${topic}`]),
    ['white', 'on-colour'],
    ['white', 'danger'],
  ];

  it.each(pairs)('%s on %s reaches AA', (text, background) => {
    expect(ratio(t[text]!, t[background]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('quiet on-colour button reaches AA on every band', () => {
    for (const [name, value] of Object.entries(t)) {
      if (!/^(kind|topic)-/.test(name)) continue;
      expect(ratio(t['on-colour']!, t['on-colour-quiet']!, value), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
