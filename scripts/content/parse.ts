// Görev dosyası biçimi (ARCHITECTURE.md bölüm 7).
import type { Lang, Localized } from '../../src/contracts/base.ts';
import { POINT_KINDS, type TaskPoint, type TextMark } from '../../src/contracts/content.ts';
import {
  EXAMPLE_CHARS, HINT_MAX_CHARS, POINT_COUNT, SITUATION_MAX_CHARS, SUMMARY_MAX_CHARS, TITLE_MAX_CHARS,
} from '../../src/contracts/limits.ts';
import { checkChars, checkMarks, checkWords } from './rules.ts';
import { marksFrom, stripTags, type Tag } from './tags.ts';
import type { Report, Status } from './types.ts';

const LANGS: readonly Lang[] = ['tr', 'en'];
const SECTIONS = ['situation', 'example'] as const;
const FIELD = /^(rev|status|title\.(?:tr|en)|summary\.(?:tr|en)|point\.[^.]+\.(?:tr|en))$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface ParsedTask {
  rev: number; status: Status; statusLine: number;
  title: Localized; summary: Localized; situation: Localized; example: Localized;
  points: TaskPoint[];
  exampleMarks: Record<Lang, TextMark[]>;
  /** Örneğin ilk satırlarının kaynak numarası. */
  exampleLines: Readonly<Record<Lang, number>>;
}

export function checkId(id: string, line: number, report: Report): void {
  if (!ID.test(id)) report(line, 'id', `id "${id}" must use lowercase letters, digits and single hyphens`);
}

interface Value { value: string; line: number }

/** Hata varsa null döner; bütün hatalar `report` ile bildirilir. */
export function parseTask(source: string, report: Report): ParsedTask | null {
  let failed = false;
  const fail: Report = (line, rule, message) => {
    failed = true;
    report(line, rule, message);
  };

  const rows = (source.endsWith('\n') ? source.slice(0, -1) : source).split('\n');
  const close = rows.indexOf('---', 1);
  if (rows[0] !== '---' || close < 0) {
    fail(1, 'frontmatter', 'file must start with a header between two "---" lines (no byte order mark, LF line endings)');
    return null;
  }
  rows.forEach((row, i) => checkChars(row, i + 1, fail));

  const check = (text: string, line: number) => {
    checkMarks(text, line, fail);
    checkWords(text, line, fail);
  };

  const fields = new Map<string, Value>();
  for (let i = 1; i < close; i++) {
    const match = /^([^:]+):(.*)$/.exec(rows[i] ?? '');
    const key = match?.[1]?.trim() ?? '';
    if (!match) fail(i + 1, 'frontmatter', 'header lines must look like "name: value"');
    else if (!FIELD.test(key)) fail(i + 1, 'unknown-field', `unknown field "${key}"`);
    else if (fields.has(key)) fail(i + 1, 'duplicate-field', `field "${key}" is given twice`);
    else fields.set(key, { value: (match[2] ?? '').trim(), line: i + 1 });
  }
  const field = (key: string): Value => {
    const found = fields.get(key);
    if (!found?.value) fail(found?.line ?? close + 1, 'missing-field', `required field "${key}" is missing or empty`);
    return found ?? { value: '', line: close + 1 };
  };

  const rev = field('rev');
  if (rev.value && !/^[1-9]\d*$/.test(rev.value)) fail(rev.line, 'rev', 'rev must be a positive whole number');
  const status = field('status');
  if (status.value && status.value !== 'draft' && status.value !== 'approved') {
    fail(status.line, 'status', `unknown status "${status.value}" (draft, approved)`);
  }

  const localized = (prefix: string, max: number): Localized => {
    const [tr, en] = LANGS.map((lang) => {
      const { value, line } = field(`${prefix}.${lang}`);
      check(value, line);
      if (value.length > max) fail(line, 'length', `${prefix}.${lang} has ${value.length} characters; at most ${max}`);
      return value;
    });
    return { tr: tr!, en: en! };
  };
  const title = localized('title', TITLE_MAX_CHARS);
  const summary = localized('summary', SUMMARY_MAX_CHARS);

  const lineOf = (name: string) => (fields.get(`point.${name}.tr`) ?? fields.get(`point.${name}.en`))!.line;
  const names = [...new Set([...fields.keys()].filter((k) => k.startsWith('point.')).map((k) => k.split('.')[1]!))];
  if (names.length < POINT_COUNT.min || names.length > POINT_COUNT.max) {
    fail(1, 'point-count', `${names.length} points; allowed ${POINT_COUNT.min}-${POINT_COUNT.max}`);
  }
  for (const name of names) {
    if (!POINT_KINDS.some((kind) => kind === name)) {
      fail(lineOf(name), 'point-kind', `unknown point "${name}" (${POINT_KINDS.join(', ')})`);
    }
  }
  const kinds = POINT_KINDS.filter((kind) => names.includes(kind));
  const points = kinds.map((kind) => ({ kind, hint: localized(`point.${kind}`, HINT_MAX_CHARS) }));

  const sections = new Map<string, { line: number; rows: Value[] }>();
  let current: { line: number; rows: Value[] } | null = null;
  for (let i = close + 1; i < rows.length; i++) {
    const row = rows[i]!;
    const heading = /^## (.*)$/.exec(row);
    if (!heading) {
      if (current) current.rows.push({ value: row, line: i + 1 });
      else if (row !== '') fail(i + 1, 'outside-section', 'text must follow a "## situation.<lang>" or "## example.<lang>" heading');
      continue;
    }
    const name = heading[1]!;
    current = { line: i + 1, rows: [] };
    if (!SECTIONS.some((s) => LANGS.some((l) => name === `${s}.${l}`))) fail(i + 1, 'unknown-section', `unknown section "${name}"`);
    else if (sections.has(name)) fail(i + 1, 'duplicate-section', `section "${name}" is given twice`);
    else sections.set(name, current);
  }

  const body = (name: string, strip: (row: Value) => string = (row) => row.value): Value => {
    const section = sections.get(name);
    const lines = [...(section?.rows ?? [])];
    while (lines[0]?.value === '') lines.shift();
    while (lines.at(-1)?.value === '') lines.pop();
    if (lines.length === 0) fail(section?.line ?? rows.length, 'missing-section', `section "## ${name}" is missing or empty`);
    const texts = lines.map((row) => {
      const text = strip(row);
      if (row.value === '') fail(row.line, 'blank-lines', 'no empty lines inside a section; each line is one paragraph');
      else if (text !== text.trim()) fail(row.line, 'outer-space', 'space at the start or end of the line');
      check(text, row.line);
      return text;
    });
    return { value: texts.join('\n'), line: lines[0]?.line ?? section?.line ?? rows.length };
  };

  /** Etiketler metinden silinir; konumlar silinmiş metne göredir. */
  const tagged = (lang: Lang) => {
    const tags: Tag[] = [];
    let offset = 0;
    const text = body(`example.${lang}`, ({ value, line }) => {
      const row = stripTags(value, line, fail);
      tags.push(...row.tags.map((tag) => ({ ...tag, at: offset + tag.at })));
      offset += row.text.length + 1;
      return row.text;
    });
    return { ...text, tags, marks: marksFrom(text.value, tags) };
  };

  const situations = { tr: body('situation.tr'), en: body('situation.en') };
  const examples = { tr: tagged('tr'), en: tagged('en') };
  for (const lang of LANGS) {
    const situation = situations[lang];
    if (situation.value.length > SITUATION_MAX_CHARS) {
      fail(situation.line, 'length', `situation.${lang} has ${situation.value.length} characters; at most ${SITUATION_MAX_CHARS}`);
    }
    const { value, line, tags, marks } = examples[lang];
    if (value) {
      for (const kind of kinds) {
        if (!marks.some((mark) => mark.kind === kind)) fail(line, 'unmarked-point', `example.${lang} has no {${kind}} tag`);
      }
      for (const tag of tags) {
        for (const kind of tag.kinds) {
          if (!kinds.includes(kind)) fail(tag.line, 'extra-mark', `{${kind}} is not a point of this task`);
        }
      }
    }
    if (value && (value.length < EXAMPLE_CHARS.min || value.length > EXAMPLE_CHARS.max)) {
      fail(line, 'length', `example.${lang} has ${value.length} characters; allowed ${EXAMPLE_CHARS.min}-${EXAMPLE_CHARS.max}`);
    }
  }

  if (failed) return null;
  return {
    rev: Number(rev.value),
    status: status.value as Status,
    statusLine: status.line,
    title,
    summary,
    points,
    situation: { tr: situations.tr.value, en: situations.en.value },
    example: { tr: examples.tr.value, en: examples.en.value },
    exampleMarks: { tr: examples.tr.marks, en: examples.en.marks },
    exampleLines: { tr: examples.tr.line, en: examples.en.line },
  };
}
