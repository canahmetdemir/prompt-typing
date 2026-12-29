// Metni cümlelere ayırma ve kullanıcının cümlelere verdiği parçalar.
import { POINT_KINDS, type PointKind, type Task, type TaskPoint, type TextMark } from '../contracts/content.ts';
import type { Attempt } from '../contracts/data.ts';
import { HISTORY_MIN_ATTEMPTS, HISTORY_WINDOW } from '../contracts/limits.ts';

export interface SentenceRange { start: number; end: number }

const BREAK = /\n|[.!?…]+["'”’»)\]}]*(?=\s)/gu;
const ABBREVIATION = /(?<![\p{L}\p{N}])(?:vb|vs|dr|mr|mrs|e\.g|i\.e|etc)$/iu;
// Satır başındaki "1." gibi sıra sayısı; cümle sonundaki "500." bölünmeye devam eder.
const ORDINAL = /^\s*\d+$/;
const LOWER_NEXT = /[^\S\n]*\p{Ll}/uy;

function continues(text: string, sentence: string, mark: string, end: number): boolean {
  LOWER_NEXT.lastIndex = end;
  if (LOWER_NEXT.test(text)) return true;
  return mark === '.' && (ABBREVIATION.test(sentence) || ORDINAL.test(sentence));
}

/** Baştaki ve sondaki boşluğu atılmış cümle aralıkları; boşluk dışındaki her şeyi kapsar. */
export function splitSentences(text: string): readonly SentenceRange[] {
  const out: SentenceRange[] = [];
  let from = 0;
  const cut = (to: number) => {
    const part = text.slice(from, to);
    const start = from + part.length - part.trimStart().length;
    const end = from + part.trimEnd().length;
    if (start < end) out.push({ start, end });
    from = to;
  };
  for (const match of text.matchAll(BREAK)) {
    const [mark] = match;
    const end = match.index + mark.length;
    if (mark === '\n' || !continues(text, text.slice(from, match.index), mark, end)) cut(end);
  }
  cut(text.length);
  return out;
}

const order = (kind: PointKind) => POINT_KINDS.indexOf(kind);
const byPlace = (a: TextMark, b: TextMark) => a.start - b.start || order(a.kind) - order(b.kind) || a.end - b.end;
const sameRange = (a: SentenceRange, b: SentenceRange) => a.start === b.start && a.end === b.end;
const kindsIn = (marks: readonly TextMark[]) => POINT_KINDS.filter((kind) => marks.some((m) => m.kind === kind));

/** Aynı aralık ve parça varsa kaldırır, yoksa ekler. */
export function toggleMark(marks: readonly TextMark[], range: SentenceRange, kind: PointKind): readonly TextMark[] {
  const rest = marks.filter((m) => !(m.kind === kind && sameRange(m, range)));
  if (rest.length === marks.length) rest.push({ start: range.start, end: range.end, kind });
  return rest.sort(byPlace);
}

export function kindsAt(marks: readonly TextMark[], range: SentenceRange): readonly PointKind[] {
  return kindsIn(marks.filter((m) => sameRange(m, range)));
}

export function markedText(text: string, marks: readonly TextMark[], kind: PointKind): string | null {
  const parts = marks.filter((m) => m.kind === kind).sort(byPlace).map((m) => text.slice(m.start, m.end));
  return parts.length > 0 ? parts.join(' ') : null;
}

/** İşaretlenmemiş metinde hiçbir şey "eksik" sayılmaz. */
export function missingKinds(points: readonly TaskPoint[], marks: readonly TextMark[]): readonly PointKind[] {
  if (marks.length === 0) return [];
  const said = kindsIn(marks);
  return POINT_KINDS.filter((kind) => !said.includes(kind) && points.some((p) => p.kind === kind));
}

/** Aynen kalan cümlelerin işaretleri yeni metne taşınır; yinelenen cümleler sırayla eşleşir. */
export function carryMarks(oldText: string, oldMarks: readonly TextMark[], newText: string): readonly TextMark[] {
  const old = new Map<string, SentenceRange[]>();
  for (const range of splitSentences(oldText)) {
    const sentence = oldText.slice(range.start, range.end);
    const same = old.get(sentence);
    if (same) same.push(range);
    else old.set(sentence, [range]);
  }
  return splitSentences(newText).flatMap(({ start, end }) => {
    const match = old.get(newText.slice(start, end))?.shift();
    return match ? kindsAt(oldMarks, match).map((kind) => ({ start, end, kind })) : [];
  });
}

export interface HistoryAttempt { attemptId: string; said: readonly PointKind[]; missing: readonly PointKind[] }
export interface KindCount { kind: PointKind; asked: number; said: number }
export interface KindHistory {
  attempts: readonly HistoryAttempt[];       // eskiden yeniye
  perKind: readonly KindCount[];
  mostMissed: PointKind | null;
}

function mostMissedOf(counts: readonly KindCount[]): PointKind | null {
  const missed = (c: KindCount) => c.asked - c.said;
  const [worst] = counts
    .filter((c) => missed(c) > 0)
    .sort((a, b) => missed(b) / b.asked - missed(a) / a.asked || missed(b) - missed(a));
  return worst?.kind ?? null;
}

export function kindHistory(attempts: readonly Attempt[], tasks: readonly Task[]): KindHistory {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rows = [...attempts]
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .flatMap((attempt) => {
      const task = byId.get(attempt.taskId);
      const marks = attempt.versions.at(-1)?.marks ?? [];
      if (!task || marks.length === 0) return [];
      const marked = kindsIn(marks);
      const asked = POINT_KINDS.filter((kind) => task.points.some((p) => p.kind === kind));
      return [{
        attemptId: attempt.id,
        said: asked.filter((kind) => marked.includes(kind)),
        missing: asked.filter((kind) => !marked.includes(kind)),
      }];
    })
    .slice(-HISTORY_WINDOW);

  const perKind = POINT_KINDS.map((kind) => {
    const said = rows.filter((r) => r.said.includes(kind)).length;
    return { kind, said, asked: said + rows.filter((r) => r.missing.includes(kind)).length };
  }).filter((c) => c.asked > 0);

  return { attempts: rows, perKind, mostMissed: rows.length < HISTORY_MIN_ATTEMPTS ? null : mostMissedOf(perKind) };
}
