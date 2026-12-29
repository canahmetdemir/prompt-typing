// İçe aktarılan dosya güvenilmez: her alan denetlenir ve sonuç yalnızca bilinen alanlardan
// kurulur, böylece fazladan anahtarlar (__proto__ dahil) depoya geçmez.
import type { Review, ReviewItem } from '../contracts/ai.ts';
import type { ComposePause, ComposeStats } from '../contracts/compose.ts';
import { POINT_KINDS, type PointKind, type TextMark } from '../contracts/content.ts';
import type { AiSource, Attempt, AttemptVersion, ExportFile, IneligibleReason, Settings, WarmupResult } from '../contracts/data.ts';
import type { Analysis, SessionIssue, WordStat } from '../contracts/engine.ts';
import { MAX_VERSIONS } from '../contracts/limits.ts';
import { storeError } from './errors.ts';
import { INPUT_KINDS, LANGS, PROVIDERS, THEMES, TOPICS } from './settings.ts';

type Check<T> = (value: unknown, path: string) => T;
type Shape<T> = { [K in keyof T]-?: Check<T[K]> };

function fail(path: string, what: string): never {
  throw storeError('invalid-file', `${path}: ${what}`);
}

const object = <T>(shape: Shape<T>): Check<T> => (value, path) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'expected object');
  const out: Record<string, unknown> = {};
  for (const name of Object.keys(shape)) {
    if (!Object.hasOwn(value, name)) fail(path, `missing key "${name}"`);
    out[name] = shape[name as keyof T]((value as Record<string, unknown>)[name], `${path}.${name}`);
  }
  return out as T;
};

const array = <T>(item: Check<T>, max = Infinity): Check<T[]> => (value, path) => {
  if (!Array.isArray(value)) fail(path, 'expected array');
  if (value.length > max) fail(path, 'too many items');
  return Array.from(value, (v, i) => item(v, `${path}[${i}]`));
};

const oneOf = <T>(allowed: readonly T[]): Check<T> => (value, path) =>
  allowed.includes(value as T) ? (value as T) : fail(path, 'unknown value');

const nullable = <T>(check: Check<T>): Check<T | null> => (value, path) =>
  value === null ? null : check(value, path);

const str: Check<string> = (value, path) => (typeof value === 'string' ? value : fail(path, 'expected string'));
const bool: Check<boolean> = (value, path) => (typeof value === 'boolean' ? value : fail(path, 'expected boolean'));

const matching = (pattern: RegExp): Check<string> => (value, path) =>
  pattern.test(str(value, path)) ? (value as string) : fail(path, 'bad format');

const number = (min = 0, max = Number.MAX_VALUE): Check<number> => (value, path) =>
  typeof value === 'number' && value >= min && value <= max ? value : fail(path, 'number out of range');

const integer = (min = 0, max = Number.MAX_SAFE_INTEGER): Check<number> => (value, path) =>
  Number.isInteger(value) ? number(min, max)(value, path) : fail(path, 'expected integer');

const count = integer();
const duration = number();
const ratio = number(0, 1);
const epochMs = integer(0, 8.64e15);
const id = matching(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i);
const lang = oneOf(LANGS);

const issues = Object.keys({
  'too-short': true, 'too-brief': true, blurred: true, idle: true, 'bulk-input': true,
} satisfies Record<SessionIssue, true>) as SessionIssue[];
const reasons: readonly IneligibleReason[] = [...issues, 'repeat-text'];

const analysis = object<Analysis>({
  engineVersion: integer(1),
  durationMs: duration,
  counts: object<Analysis['counts']>({
    target: count, correct: count, residual: count, erasedWrong: count, erasedCorrect: count,
    inserted: count, deleteActions: count,
  }),
  netWpm: duration, rawWpm: duration,
  accuracy: ratio, residualErrorRate: ratio, correctedErrorRate: ratio,
  rhythm: nullable(number(0, 100)),
  words: array(object<WordStat>({ start: count, end: count, waitMs: nullable(duration), errorPositions: count })),
  coarseClock: bool,
  issues: array(oneOf(issues)),
});

const warmup = object<WarmupResult>({
  id,
  finishedAt: epochMs,
  taskId: str,
  taskRev: count,
  textHash: matching(/^[\da-f]{16}$/),
  lang,
  inputKind: oneOf(INPUT_KINDS),
  analysis,
  ineligible: array(oneOf(reasons)),
});

const stats = object<ComposeStats>({
  firstKeyMs: nullable(duration),
  activeMs: duration,
  typedChars: count,
  pastedChars: count,
  deletedChars: count,
  pauses: array(object<ComposePause>({ at: count, ms: duration })),
});

const source = object<AiSource>({ provider: oneOf(PROVIDERS), model: str, at: epochMs });

const textMark = object<TextMark>({ start: count, end: count, kind: oneOf(POINT_KINDS) });

const reviewItem = object<ReviewItem>({ kind: oneOf<PointKind | null>([...POINT_KINDS, null]), text: str });

const versionShape = object<AttemptVersion>({
  savedAt: epochMs,
  text: str,
  stats,
  marks: array(textMark),
  review: nullable(object<Review & { source: AiSource }>({
    headline: str, tip: str, understood: str, clear: array(reviewItem), missing: array(reviewItem), source,
  })),
  output: nullable(object<NonNullable<AttemptVersion['output']>>({ text: str, truncated: bool, source })),
});

/** İşaretler metnin içinde kalmalı; aynısı iki kez tutulmaz. */
const version: Check<AttemptVersion> = (value, path) => {
  const out = versionShape(value, path);
  const marks = new Map<string, TextMark>();
  out.marks.forEach((mark, i) => {
    if (mark.start >= mark.end || mark.end > out.text.length) fail(`${path}.marks[${i}]`, 'range outside the text');
    marks.set(`${mark.start}:${mark.end}:${mark.kind}`, mark);
  });
  return { ...out, marks: [...marks.values()] };
};

const attempt = object<Attempt>({
  id,
  startedAt: epochMs,
  updatedAt: epochMs,
  taskId: str,
  taskRev: count,
  lang,
  draft: nullable(str),
  versions: array(version, MAX_VERSIONS),
});

const exportedSettings = object<Omit<Settings, 'customServer'>>({
  uiLang: oneOf<Settings['uiLang']>([...LANGS, null]),
  textLang: oneOf<Settings['textLang']>([...LANGS, null]),
  theme: oneOf(THEMES),
  topic: oneOf<Settings['topic']>(['any', ...TOPICS]),
  skipWarmup: bool,
  ai: nullable(object<NonNullable<Settings['ai']>>({ provider: oneOf(PROVIDERS), model: str })),
});

/** Dosyadaki sunucu adresi hiç okunmaz. */
const settings: Check<Settings> = (value, path) => ({ ...exportedSettings(value, path), customServer: null });

const exportShape = object<ExportFile>({
  format: oneOf(['prompt-typing']),
  schemaVersion: integer(1),
  exportedAt: matching(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/),
  settings,
  warmups: array(warmup),
  attempts: array(attempt),
});

/** Güncel şemadaki dosyayı doğrular ve yalnızca bilinen alanlardan oluşan bir kopya döner. */
export function validateExport(value: unknown): ExportFile {
  const file = exportShape(value, 'file');
  for (const name of ['warmups', 'attempts'] as const) {
    if (new Set(file[name].map((r) => r.id)).size !== file[name].length) fail(`file.${name}`, 'duplicate id');
  }
  return file;
}
