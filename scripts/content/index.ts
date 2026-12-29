// content/tasks altındaki görevleri denetler ve src/content/generated/catalog.json üretir.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { buildCatalog, TOPICS } from './build.ts';
import { formatProblem, type SourceFile } from './types.ts';

const ROOT = resolve(import.meta.dirname, '../..');

function sources(dir: string): SourceFile[] {
  const base = join(ROOT, dir);
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => {
      const full = join(e.parentPath, e.name);
      return { path: relative(ROOT, full).split(sep).join('/'), text: readFileSync(full, 'utf8') };
    });
}

const release = process.argv.includes('--release');
const { catalog, problems } = buildCatalog(sources('content/tasks'), { release });

if (problems.length > 0) {
  for (const problem of problems) console.error(formatProblem(problem));
  console.error(`content: ${problems.length} problem(s); no catalog was written.`);
  process.exit(1);
}

const out = join(ROOT, 'src/content/generated');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'catalog.json'), `${JSON.stringify(catalog)}\n`);
const perTopic = TOPICS.map((t) => `${t} ${catalog.tasks.filter((x) => x.topic === t).length}`).join(', ');
console.log(`content: ${catalog.tasks.length} tasks written (${perTopic})${release ? ' (release)' : ''}.`);
