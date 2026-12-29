// Kaynak dosyalardan katalog üretir; dosya sistemi bilmez.
import type { Topic } from '../../src/contracts/base.ts';
import type { Catalog, Task } from '../../src/contracts/content.ts';
import { RELEASE_MIN_TASKS, RELEASE_MIN_TASKS_PER_TOPIC } from '../../src/contracts/limits.ts';
import { hashText } from '../../src/engine/index.ts';
import { checkId, parseTask } from './parse.ts';
import type { Problem, Report, SourceFile } from './types.ts';

export const TOPICS: readonly Topic[] = ['message', 'learn', 'plan', 'work', 'code'];

export interface BuildResult { catalog: Catalog; problems: Problem[] }

export function buildCatalog(files: readonly SourceFile[], opts: { release: boolean }): BuildResult {
  const problems: Problem[] = [];
  const tasks: Task[] = [];
  const ids = new Map<string, string>();
  const hashes = new Map<string, string>();

  const unique = (seen: Map<string, string>, key: string, at: string, line: number, rule: string, what: string, report: Report) => {
    const first = seen.get(key);
    if (first === undefined) seen.set(key, at);
    else report(line, rule, `${what} is already used at ${first}`);
  };

  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const report: Report = (line, rule, message) => problems.push({ file: file.path, line, rule, message });
    const match = /^content\/tasks\/([^/]+)\/([^/]+)\.md$/.exec(file.path);
    if (!match) {
      report(1, 'unknown-file', 'expected content/tasks/<topic>/<id>.md');
      continue;
    }
    const [, folder = '', id = ''] = match;
    const topic = TOPICS.find((t) => t === folder);
    if (!topic) {
      report(1, 'unknown-topic', `unknown topic folder "${folder}" (${TOPICS.join(', ')})`);
      continue;
    }
    checkId(id, 1, report);
    unique(ids, id, `${file.path}:1`, 1, 'duplicate-id', `id "${id}"`, report);
    const parsed = parseTask(file.text, report);
    if (!parsed) continue;

    const { rev, title, summary, situation, points, example, exampleMarks } = parsed;
    const exampleHash = { tr: hashText(example.tr), en: hashText(example.en) };
    for (const lang of ['tr', 'en'] as const) {
      const line = parsed.exampleLines[lang];
      unique(hashes, exampleHash[lang], `${file.path}:${line}`, line, 'duplicate-example', 'this example', report);
    }
    if (opts.release && parsed.status !== 'approved') {
      report(parsed.statusLine, 'release-status', 'a release needs "status: approved"');
    }
    tasks.push({ id, rev, topic, title, summary, situation, points, example, exampleMarks, exampleHash });
  }

  if (opts.release) {
    const short = (file: string, count: number, min: number) => {
      if (count < min) problems.push({ file, line: 1, rule: 'release-count', message: `${count} tasks; a release needs ${min}` });
    };
    short('content/tasks', tasks.length, RELEASE_MIN_TASKS);
    for (const topic of TOPICS) {
      short(`content/tasks/${topic}`, tasks.filter((t) => t.topic === topic).length, RELEASE_MIN_TASKS_PER_TOPIC);
    }
  }

  return { catalog: { tasks }, problems };
}
