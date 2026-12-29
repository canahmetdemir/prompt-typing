// İlk yükte indirilen JavaScript'in gzip boyutunu denetler; katalog hariç.
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { INITIAL_JS_GZIP_MAX_BYTES } from '../src/contracts/limits.ts';

const dist = resolve(process.argv[2] ?? 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');

const files = new Set<string>();
for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
  const isScript = tag.startsWith('<script');
  if (!isScript && !/\brel="modulepreload"/.test(tag)) continue;
  const url = (isScript ? /\bsrc="([^"]+)"/ : /\bhref="([^"]+)"/).exec(tag)?.[1];
  if (!url) continue;
  if (/^(?:[a-z]+:)?\/\//i.test(url)) {
    console.error(`check-size: third-party script is not allowed: ${url}`);
    process.exit(1);
  }
  if (!/^catalog[-.]/.test(basename(url))) files.add(url.replace(/^\.?\//, ''));
}

if (files.size === 0) {
  console.error(`check-size: no script found in ${join(dist, 'index.html')}`);
  process.exit(1);
}

let total = 0;
for (const file of files) {
  const size = gzipSync(readFileSync(join(dist, file))).length;
  total += size;
  console.log(`  ${file}: ${size} B gzip`);
}
console.log(`check-size: initial JavaScript ${total} B gzip (limit ${INITIAL_JS_GZIP_MAX_BYTES} B)`);
if (total > INITIAL_JS_GZIP_MAX_BYTES) {
  console.error('check-size: over budget');
  process.exit(1);
}
