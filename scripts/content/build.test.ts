import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EXAMPLE_CHARS, HINT_MAX_CHARS, RELEASE_MIN_TASKS, RELEASE_MIN_TASKS_PER_TOPIC, SITUATION_MAX_CHARS,
  SUMMARY_MAX_CHARS, TITLE_MAX_CHARS,
} from '../../src/contracts/limits.ts';
import { hashText } from '../../src/engine/index.ts';
import { buildCatalog, TOPICS } from './build.ts';
import { formatProblem, type SourceFile } from './types.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const LONG = 'Write a short answer about the late delivery and keep every sentence clear. '.repeat(3).trim();
const TAGGED = `{goal}${LONG} {context}It is late. {result}Say so.`;

interface Options { header?: Record<string, string | null>; body?: Record<string, string | null>; path?: string }

function task({ header = {}, body = {}, path = 'content/tasks/plan/sample.md' }: Options = {}): SourceFile {
  const fields = {
    rev: '1', status: 'draft', 'title.tr': 'Başlık', 'title.en': 'Title', 'summary.tr': 'Özet', 'summary.en': 'Summary',
    'point.goal.tr': 'Bir', 'point.goal.en': 'One', 'point.context.tr': 'İki', 'point.context.en': 'Two',
    'point.result.tr': 'Üç', 'point.result.en': 'Three', ...header,
  };
  const sections = {
    'situation.tr': 'Bir durum.', 'situation.en': 'A situation.',
    'example.tr': `${TAGGED} Türkçe ${path}`.replaceAll('/', ' '), 'example.en': `${TAGGED} ${path}`.replaceAll('/', ' '),
    ...body,
  };
  const head = Object.entries(fields).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`);
  const rest = Object.entries(sections).filter(([, v]) => v !== null).map(([k, v]) => `## ${k}\n${v}\n`);
  return { path, text: `---\n${head.join('\n')}\n---\n${rest.join('\n')}` };
}
const build = (files: SourceFile[], release = false) => buildCatalog(files, { release });
const rules = (...files: SourceFile[]) => build(files).problems.map((p) => p.rule);
const situation = (text: string) => task({ body: { 'situation.en': text } });

describe('content checks', () => {
  it('builds a task with paragraphs, ordered points and example hashes', () => {
    const reordered = task({ body: { 'example.en': `{result}${LONG}\n{goal+context}Second paragraph.` } });
    // Başlıktaki sıra ne olursa olsun noktalar POINT_KINDS sırasıyla çıkar.
    reordered.text = reordered.text.replace(/(point\.goal[\s\S]*?)(point\.result[\s\S]*?)(?=---)/, '$2$1');
    const example = `${LONG}\nSecond paragraph.`;
    const second = { start: LONG.length + 1, end: example.length };
    const { catalog, problems } = build([reordered]);
    expect(problems).toEqual([]);
    expect(catalog.tasks[0]).toMatchObject({
      id: 'sample', rev: 1, topic: 'plan', title: { tr: 'Başlık', en: 'Title' }, summary: { tr: 'Özet', en: 'Summary' },
      situation: { tr: 'Bir durum.', en: 'A situation.' },
      example: { en: example },
      exampleMarks: { en: [
        { start: 0, end: LONG.length, kind: 'result' },
        { ...second, kind: 'goal' },
        { ...second, kind: 'context' },
      ] },
      exampleHash: { en: hashText(example) },
    });
    expect(catalog.tasks[0]!.points).toEqual([
      { kind: 'goal', hint: { tr: 'Bir', en: 'One' } },
      { kind: 'context', hint: { tr: 'İki', en: 'Two' } },
      { kind: 'result', hint: { tr: 'Üç', en: 'Three' } },
    ]);
  });

  it('allows untagged leading text and leaves it unmarked', () => {
    const { catalog, problems } = build([task({ body: { 'example.en': `Hello there. ${TAGGED}` } })]);
    expect(problems).toEqual([]);
    expect(catalog.tasks[0]!.exampleMarks.en[0]).toMatchObject({ start: 'Hello there. '.length, kind: 'goal' });
  });

  it('measures the length without tags', () => {
    const text = 'a'.repeat(EXAMPLE_CHARS.max - '. b. c'.length);
    expect(rules(task({ body: { 'example.en': `{goal}${text}. {context}b. {result}c` } }))).toEqual([]);
  });

  it('keeps offsets right for any tagged example', () => {
    const word = fc.constantFrom('yaz', 'kısa', 'şöyle', 'lamba', 'kargo', 'parcel', 'request', 'ığdır');
    // Alt sınır 200 karakteri, üst sınır 500 karakteri aşmayacak biçimde.
    const sentence = fc.array(word, { minLength: 10, maxLength: 11 }).map((w) => `A ${w.join(' ')}.`);
    const piece = fc.record({
      sentence, gap: fc.constantFrom(' ', '\n'),
      kinds: fc.subarray(['goal', 'context', 'result'], { minLength: 1 }),
    });
    const all = fc.array(piece, { minLength: 5, maxLength: 5 });
    fc.assert(fc.property(all, (pieces) => {
      pieces[0]!.kinds = ['goal', 'context', 'result'];
      const source = pieces.map((p, i) => `${i ? p.gap : ''}{${p.kinds.join('+')}}${p.sentence}`).join('');
      const { catalog, problems } = build([task({ body: { 'example.en': source } })]);
      expect(problems).toEqual([]);
      const [built] = catalog.tasks;
      expect(built!.exampleMarks.en.map((m) => [built!.example.en.slice(m.start, m.end), m.kind]))
        .toEqual(pieces.flatMap((p) => p.kinds.map((kind) => [p.sentence, kind])));
    }));
  });

  it.each<[string, string]>([
    ['tag', `{aim}${TAGGED}`],
    ['tag', `{goal+goal}${TAGGED}`],
    ['tag', `{}${TAGGED}`],
    ['tag', `{ goal }${TAGGED}`],
    ['tag', `${TAGGED} {goal`],
    ['tag', `${TAGGED} goal} x`],
    ['tag', `${TAGGED} And {goal}more.`],
    ['tag', `${TAGGED}{goal}More.`],
    ['tag', `${TAGGED} {goal} More.`],
    ['tag', `${TAGGED} {goal}`],
    ['tag', `{goal}{context}${TAGGED}`],
    ['unmarked-point', `{goal+context}${LONG}`],
    ['extra-mark', `${TAGGED} {limits}No more.`],
  ])('%s: example %#', (rule, example) => {
    expect(rules(task({ body: { 'example.en': example } }))).toContain(rule);
  });

  it('reports a tag problem on its own line', () => {
    const file = task({ body: { 'example.en': `${TAGGED}\n{aim}More.` } });
    const line = file.text.split('\n').findIndex((row) => row.startsWith('{aim}')) + 1;
    expect(build([file]).problems).toMatchObject([{ rule: 'tag', line }]);
  });

  it.each<[string, string, SourceFile]>([
    ['frontmatter', 'no header', { path: 'content/tasks/plan/a.md', text: 'hello\n' }],
    ['frontmatter', 'byte order mark', { ...task(), text: `\uFEFF${task().text}` }],
    ['missing-field', 'title.en absent', task({ header: { 'title.en': null } })],
    ['missing-field', 'point without Turkish', task({ header: { 'point.goal.tr': null } })],
    ['missing-field', 'summary.tr absent', task({ header: { 'summary.tr': null } })],
    ['unknown-field', 'extra field', task({ header: { level: 'easy' } })],
    ['duplicate-field', 'rev twice', { ...task(), text: task().text.replace('rev: 1\n', 'rev: 1\nrev: 2\n') }],
    ['rev', 'rev 0', task({ header: { rev: '0' } })],
    ['status', 'unknown status', task({ header: { status: 'done' } })],
    ['point-count', 'two points', task({ header: { 'point.result.tr': null, 'point.result.en': null } })],
    ['point-count', 'six points', task({ header: Object.fromEntries(['form', 'limits', 'f'].flatMap((i) => [[`point.${i}.tr`, 'x'], [`point.${i}.en`, 'x']])) })],
    ['point-kind', 'unknown point', task({ header: { 'point.tone.tr': 'x', 'point.tone.en': 'x' } })],
    ['length', 'long title', task({ header: { 'title.en': 'a'.repeat(TITLE_MAX_CHARS + 1) } })],
    ['length', 'long summary', task({ header: { 'summary.en': 'a'.repeat(SUMMARY_MAX_CHARS + 1) } })],
    ['length', 'long hint', task({ header: { 'point.goal.en': 'a'.repeat(HINT_MAX_CHARS + 1) } })],
    ['length', 'long situation', situation('a '.repeat(SITUATION_MAX_CHARS / 2) + 'a')],
    ['length', 'short example', task({ body: { 'example.tr': 'a'.repeat(EXAMPLE_CHARS.min - 1) } })],
    ['length', 'long example', task({ body: { 'example.en': 'a '.repeat(EXAMPLE_CHARS.max / 2) + 'a' } })],
    ['missing-section', 'no English example', task({ body: { 'example.en': null } })],
    ['unknown-section', 'German section', task({ body: { 'example.de': 'x' } })],
    ['duplicate-section', 'situation twice', { ...task(), text: `${task().text}\n## situation.tr\nx\n` }],
    ['outside-section', 'text before the first heading', { ...task(), text: task().text.replace('## situation.tr', 'x\n## situation.tr') }],
    ['blank-lines', 'empty line inside a section', situation('a\n\nb')],
    ['outer-space', 'trailing space', situation('a ')],
    ['unknown-topic', 'folder poem', task({ path: 'content/tasks/poem/a.md' })],
    ['unknown-file', 'text file', task({ path: 'content/tasks/plan/a.txt' })],
    ['id', 'capital in file name', task({ path: 'content/tasks/plan/Sample.md' })],
    ['nfc', 'decomposed letter', situation('cafe\u0301')],
    ['bmp', 'emoji', situation('ok 🙂')],
    ['tab', 'tab', situation('a\tb')],
    ['invisible', 'zero width space', situation('a\u200Bb')],
    ['invisible', 'CR line ending', situation('a\r')],
    ['curly-quote', 'curly quote', situation('“a”')],
    ['dash', 'long dash', situation('a — b')],
    ['ellipsis', 'ellipsis', situation('a…')],
    ['nbsp', 'non-breaking space', situation('a\u00A0b')],
    ['code-mark', 'double quote', situation('say "hi"')],
    ['code-mark', 'backtick in a point', task({ header: { 'point.goal.en': '`id`' } })],
    ['code-mark', 'braces', situation('send {name}')],
    ['code-mark', 'tag in a situation', situation('{goal}Send it.')],
    ['code-mark', 'tag in a hint', task({ header: { 'point.goal.en': '{goal}Why?' } })],
    ['list-mark', 'bullet list', situation('- first')],
    ['domain', 'bare domain', situation('see docs.acme.io now')],
    ['domain', 'e-mail host', situation('mail ali@sirket.biz')],
    ['ip', 'private address', situation('host 10.0.0.1')],
    ['banned-name', 'company name', situation("OpenAI'nin yolu")],
    ['banned-name', 'model name', situation('use gpt-4 here')],
    ['secret', 'API key shape', situation('key sk-abcdefghij0123456789')],
  ])('%s: %s', (rule, _what, file) => {
    expect(rules(file)).toContain(rule);
  });

  it('accepts ordinary Turkish punctuation and documentation addresses', () => {
    const line = "Ankara'da saat 12:30; %20 indirim (en çok 500 ₺) - mail ali@example.com, olur mu?";
    expect(rules(situation(line))).toEqual([]);
  });

  it('rejects duplicate ids and duplicate examples and names the first place', () => {
    expect(rules(task(), task({ path: 'content/tasks/code/sample.md' }))).toContain('duplicate-id');
    const copy = build([task(), { ...task(), path: 'content/tasks/plan/copy.md' }]).problems;
    expect(copy.map((p) => p.rule)).toEqual(['duplicate-example', 'duplicate-example']);
    expect(copy[0]?.message).toContain('content/tasks/plan/copy.md:');
  });

  it('names the file, line and rule', () => {
    const file = situation('fine line\nbad\tline');
    const line = file.text.split('\n').findIndex((row) => row.startsWith('bad')) + 1;
    expect(formatProblem(build([file]).problems[0]!)).toMatch(new RegExp(`^content/tasks/plan/sample\\.md:${line}: \\[tab\\] `));
  });
});

describe('release', () => {
  const approved = () => TOPICS.flatMap((topic) =>
    Array.from({ length: Math.max(RELEASE_MIN_TASKS_PER_TOPIC, RELEASE_MIN_TASKS / TOPICS.length) }, (_, i) =>
      task({ header: { status: 'approved' }, path: `content/tasks/${topic}/${topic}-${i}.md` })));

  it('succeeds with enough approved tasks', () => {
    expect(build(approved(), true).problems).toEqual([]);
  });

  it('fails on a single draft', () => {
    const [first, ...rest] = approved();
    const draft = { ...first!, text: first!.text.replace('status: approved', 'status: draft') };
    expect(build([draft, ...rest], true).problems).toMatchObject([{ rule: 'release-status', line: 3 }]);
  });

  it('fails when the pool or a topic is too small', () => {
    expect(build(approved().slice(2), true).problems.map((p) => [p.rule, p.file])).toEqual([
      ['release-count', 'content/tasks'], ['release-count', `content/tasks/${TOPICS[0]}`],
    ]);
  });
});

it('builds the repository content without problems', () => {
  const files = readdirSync(join(ROOT, 'content/tasks'), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => {
      const full = join(e.parentPath, e.name);
      return { path: relative(ROOT, full).split(sep).join('/'), text: readFileSync(full, 'utf8') };
    });
  expect(build(files).problems).toEqual([]);
});
