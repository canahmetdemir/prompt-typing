import { POINT_KINDS, type PointKind, type TaskPoint, type TextMark } from '../../contracts/content.ts';
import type { AttemptVersion } from '../../contracts/data.ts';
import { kindsAt, missingKinds, splitSentences } from '../../domain/index.ts';

/** Adresteki `v` 1'den başlayan sürüm numarasıdır; yoksa veya geçersizse son sürüm. */
export function versionNumber(v: string | undefined, count: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= count ? n : count;
}

// Başlık en önemli eksiği söyler.
const IMPORTANCE: readonly PointKind[] = ['goal', 'result', 'context', 'limits', 'form'];

export function mostImportant(missing: readonly PointKind[]): PointKind | null {
  return IMPORTANCE.find((kind) => missing.includes(kind)) ?? null;
}

/** Önceki sürümde işaretlenmeyip bu sürümde işaretlenen parçalar. */
export function addedKinds(
  points: readonly TaskPoint[], previous: AttemptVersion | undefined, marks: readonly TextMark[],
): readonly PointKind[] {
  if (!previous || marks.length === 0) return [];
  const now = missingKinds(points, marks);
  return missingKinds(points, previous.marks).filter((kind) => !now.includes(kind));
}

/** Görevin parçalarından hiçbirine bağlanmamış cümleler; yazılanın hiçbiri ekrandan kaybolmasın. */
export function looseSentences(text: string, marks: readonly TextMark[], points: readonly TaskPoint[]): string[] {
  const asked = POINT_KINDS.filter((kind) => points.some((p) => p.kind === kind));
  return splitSentences(text)
    .filter((range) => !kindsAt(marks, range).some((kind) => asked.includes(kind)))
    .map((range) => text.slice(range.start, range.end));
}

export interface Writing {
  thinkingSeconds: number;
  writingSeconds: number;
  pause: { word: string; before: boolean; seconds: number } | null;
}

const WORD_EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function wordAt(text: string, at: number): { word: string; before: boolean } | null {
  let start = at;
  while (start < text.length && /\s/.test(text[start]!)) start++;
  if (start >= text.length) return null;
  while (start > 0 && !/\s/.test(text[start - 1]!)) start--;
  const word = (/^\S+/.exec(text.slice(start))?.[0] ?? '').replace(WORD_EDGE, '');
  return word ? { word, before: at <= start } : null;
}

/**
 * Ölçüm sürümün yazılışının tamamını kapsamıyorsa (sayfa yenilenip taslağa dönüldüyse) null:
 * net eklenen karakter, başlangıç metniyle son metnin farkına eşit olmalı.
 */
export function writingSummary(version: AttemptVersion, previous: AttemptVersion | undefined): Writing | null {
  const { stats, text } = version;
  if (stats.typedChars + stats.pastedChars - stats.deletedChars !== text.length - (previous?.text.length ?? 0)) {
    return null;
  }
  const seconds = (ms: number) => Math.round(ms / 1000);
  const longest = stats.pauses[0];
  const place = longest ? wordAt(text, longest.at) : null;
  return {
    thinkingSeconds: seconds(stats.firstKeyMs ?? 0),
    writingSeconds: seconds(stats.activeMs),
    pause: longest && place ? { ...place, seconds: seconds(longest.ms) } : null,
  };
}
