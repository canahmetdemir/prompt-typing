import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_CHARS, RELEASE_MIN_TASKS, RELEASE_MIN_TASKS_PER_TOPIC, SITUATION_MAX_CHARS } from '../../src/contracts/limits.ts';
import { hashText } from '../../src/engine/index.ts';
import { buildCatalog, TOPICS } from './build.ts';
import { formatProblem, type SourceFile } from './types.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const LONG = 'Write a short answer about the late delivery and keep every sentence clear. '.repeat(3).trim();

interface Options { header?: Record<string, string | null>; body?: Record<string, string | null>; path?: string }

function task({ header = {}, body = {}, path = 'content/tasks/plan/sample.md' }: Options = {}): SourceFile {
  const fields = {
    rev: '1', status: 'draft', 'title.tr': 'Başlık', 'title.en': 'Title',
    'point.a.tr': 'Bir', 'point.a.en': 'One', 'point.b.tr': 'İki', 'point.b.en': 'Two',
    'point.c.tr': 'Üç', 'point.c.en': 'Three', ...header,
  };
  const sections = {
    'situation.tr': 'Bir durum.', 'situation.en': 'A situation.',
    'example.tr': `Türkçe. ${LONG} ${path}`.replaceAll('/', ' '), 'example.en': `${LONG} ${path}`.replaceAll('/', ' '),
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
    const example = `${LONG}\nSecond paragraph.`;
    const { catalog, problems } = build([task({ body: { 'example.en': example } })]);
    expect(problems).toEqual([]);
    expect(catalog.tasks[0]).toMatchObject({
      id: 'sample', rev: 1, topic: 'plan', title: { tr: 'Başlık', en: 'Title' },
      situation: { tr: 'Bir durum.', en: 'A situation.' },
      example: { en: example },
      exampleHash: { en: hashText(example) },
    });
    expect(catalog.tasks[0]!.points.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it.each<[string, string, SourceFile]>([
    ['frontmatter', 'no header', { path: 'content/tasks/plan/a.md', text: 'hello\n' }],
    ['frontmatter', 'byte order mark', { ...task(), text: `\uFEFF${task().text}` }],
    ['missing-field', 'title.en absent', task({ header: { 'title.en': null } })],
    ['missing-field', 'point without Turkish', task({ header: { 'point.a.tr': null } })],
    ['unknown-field', 'extra field', task({ header: { level: 'easy' } })],
    ['duplicate-field', 'rev twice', { ...task(), text: task().text.replace('rev: 1\n', 'rev: 1\nrev: 2\n') }],
    ['rev', 'rev 0', task({ header: { rev: '0' } })],
    ['status', 'unknown status', task({ header: { status: 'done' } })],
    ['point-count', 'two points', task({ header: { 'point.c.tr': null, 'point.c.en': null } })],
    ['point-count', 'six points', task({ header: Object.fromEntries(['d', 'e', 'f'].flatMap((i) => [[`point.${i}.tr`, 'x'], [`point.${i}.en`, 'x']])) })],
    ['length', 'long title', task({ header: { 'title.en': 'a'.repeat(61) } })],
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
    ['code-mark', 'backtick in a point', task({ header: { 'point.a.en': '`id`' } })],
    ['code-mark', 'braces', situation('send {name}')],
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
