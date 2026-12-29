// Örnek metnindeki {parça} etiketleri (ARCHITECTURE.md bölüm 7).
import { POINT_KINDS, type PointKind, type TextMark } from '../../src/contracts/content.ts';
import type { Report } from './types.ts';

export interface Tag { at: number; kinds: readonly PointKind[]; line: number }

const TAG = /\{([^{}]*)\}/g;
const SENTENCE_START = /^$|[.!?][')]* +$/;

/** Bir kaynak satırından etiketleri ayırır; `at` silinmiş satırdaki konumdur. */
export function stripTags(raw: string, line: number, report: Report): { text: string; tags: Tag[] } {
  let text = '';
  let from = 0;
  const tags: Tag[] = [];
  for (const match of raw.matchAll(TAG)) {
    const fail = (message: string) => report(line, 'tag', `${match[0]}: ${message}`);
    text += raw.slice(from, match.index);
    from = match.index + match[0].length;
    const names = match[1]!.split('+');
    const kinds = POINT_KINDS.filter((kind) => names.includes(kind));
    // Süzgeç tekrarsızdır: sayı tutmuyorsa bilinmeyen veya yinelenen ad vardır.
    if (kinds.length !== names.length) fail(`unknown or repeated part (${POINT_KINDS.join(', ')}; join with +)`);
    if (!SENTENCE_START.test(text)) fail('a tag must stand at the start of a sentence');
    if (/^(?: |\{|$)/.test(raw.slice(from))) fail('a tag must be directly followed by its text');
    tags.push({ at: text.length, kinds, line });
  }
  text += raw.slice(from);
  if (/[{}]/.test(text)) {
    report(line, 'tag', 'malformed tag: unmatched or nested brace');
    text = text.replace(/[{}]/g, '');
  }
  return { text, tags };
}

/** Her etiket, sonraki etikete kadar olan metni (boşlukları atılmış) işaretler. */
export function marksFrom(text: string, tags: readonly Tag[]): TextMark[] {
  return tags.flatMap(({ at, kinds }, i) => {
    const part = text.slice(at, tags[i + 1]?.at ?? text.length);
    const start = at + part.length - part.trimStart().length;
    const end = at + part.trimEnd().length;
    return start < end ? kinds.map((kind) => ({ start, end, kind })) : [];
  });
}
