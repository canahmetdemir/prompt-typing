import type { Lang } from '../../contracts/base.ts';
import { formatNumber } from '../../i18n/index.ts';
import type { Writing } from './analysis.ts';
import { messages } from './messages.ts';

function duration(seconds: number): string {
  const part = (value: number, unit: 'minute' | 'second') =>
    formatNumber(value, { style: 'unit', unit, unitDisplay: 'long' });
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && part(minutes, 'minute'), (rest || !minutes) && part(rest, 'second')].filter(Boolean).join(' ');
}

/** Yazma akışını düz cümlelerle anlatır; ölçülmeyen bölüm yazılmaz. */
export function describeWriting(writing: Writing | null, lang: Lang): string {
  if (!writing) return '';
  const t = messages[lang];
  const { thinkingSeconds: thought, writingSeconds: wrote, pause } = writing;
  const out: string[] = [];
  if (thought && wrote) out.push(t.thoughtAndWrote({ thought: duration(thought), wrote: duration(wrote) }));
  else if (thought) out.push(t.thought({ thought: duration(thought) }));
  else if (wrote) out.push(t.wrote({ wrote: duration(wrote) }));
  if (pause && pause.seconds) {
    const say = pause.before ? t.pauseBefore : t.pauseDuring;
    out.push(say({ word: pause.word, time: duration(pause.seconds) }));
  }
  return out.join(' ');
}
