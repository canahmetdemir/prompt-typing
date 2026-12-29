// ARCHITECTURE.md bölüm 1'deki modül tablosunu ve kuralları zorlar.
import { readdirSync, readFileSync } from 'node:fs';
import { posix, relative, resolve, sep } from 'node:path';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const FEATURES = ['home', 'warmup', 'task', 'mark', 'attempt', 'review', 'run', 'history', 'settings', 'about']
  .map((n) => `features/${n}`);
const BASE = ['contracts', 'engine', 'domain', 'input', 'storage', 'content', 'i18n', 'ui', 'surface', 'ai'];
const MODULES = [...BASE, 'connect', ...FEATURES, 'app', 'scripts/content'];

const ALLOWED: Record<string, readonly string[]> = {
  contracts: [],
  engine: ['contracts'],
  domain: ['contracts', 'engine'],
  input: ['contracts'],
  storage: ['contracts', 'engine'],
  content: ['contracts'],
  i18n: ['contracts'],
  ui: ['contracts', 'i18n'],
  surface: ['contracts'],
  ai: ['contracts'],
  connect: ['contracts', 'i18n', 'ui', 'ai'],
  ...Object.fromEntries(FEATURES.map((f) => [f, [...BASE, 'connect']])),
  app: [...BASE, 'connect', ...FEATURES],
  'scripts/content': ['contracts', 'engine'],
};

/** Ne bileşen barındırabilen ne de Svelte içe aktarabilen modüller. */
const NO_SVELTE = new Set(['contracts', 'engine', 'domain', 'input', 'storage', 'content', 'ai', 'scripts/content']);
const PURE = new Set(['contracts', 'engine', 'domain']);

function moduleOf(path: string): string | null {
  if (path.startsWith('scripts/content/')) return 'scripts/content';
  const [root, first, second] = path.split('/');
  if (root !== 'src' || first === undefined) return null;
  const name = first === 'features' ? `features/${second}` : first;
  return MODULES.includes(name) ? name : null;
}

const moduleDir = (name: string) => (name.startsWith('scripts/') ? name : `src/${name}`);

interface Scan { imports: string[]; banned: string[] }

function scanScript(path: string, code: string): Scan {
  const out: Scan = { imports: [], banned: [] };
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (node: ts.Node): void => {
    let spec: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) spec = node.moduleSpecifier;
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) spec = node.argument.literal;
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      spec = node.arguments[0];
      if (spec && !ts.isStringLiteralLike(spec)) out.banned.push('non-literal import()');
    }
    if (spec && ts.isStringLiteralLike(spec)) out.imports.push(spec.text);

    if (ts.isIdentifier(node) && (node.text === 'Date' || node.text === 'performance')) out.banned.push(node.text);
    if (ts.isPropertyAccessExpression(node)) {
      const name = node.name.text;
      if (name === 'random' && node.expression.getText() === 'Math') out.banned.push('Math.random');
      if (name === 'toLowerCase' || name === 'toUpperCase') out.banned.push(name);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

function scanSvelte(code: string): Scan {
  const out: Scan = { imports: [], banned: [] };
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (typeof value !== 'object' || value === null) return;
    const node = value as Record<string, unknown>;
    const source = (node.source ?? node.argument) as { value?: unknown; literal?: { value?: unknown } } | undefined;
    if (['ImportDeclaration', 'ImportExpression', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'TSImportType']
      .includes(node.type as string)) {
      const spec = source?.value ?? source?.literal?.value;
      if (typeof spec === 'string') out.imports.push(spec);
      else if (node.type === 'ImportExpression') out.banned.push('non-literal import()');
    }
    if (node.type === 'HtmlTag') out.banned.push('{@html}');
    // Sabit style="..." CSP'ye takılır; style: yönergesi serbesttir.
    if (node.type === 'Attribute' && node.name === 'style') out.banned.push('style attribute');
    Object.values(node).forEach(visit);
  };
  visit(parse(code, { modern: true }));
  return out;
}

function check(path: string, code: string): string[] {
  const from = moduleOf(path);
  if (!from) return [`${path}: not inside a known module`];
  const errors: string[] = [];
  const fail = (message: string) => errors.push(`${path}: ${message}`);
  const isTest = /\.test\.ts$/.test(path);
  const isSvelte = path.endsWith('.svelte');
  const { imports, banned } = isSvelte ? scanSvelte(code) : scanScript(path, code);

  if (isSvelte && (NO_SVELTE.has(from) || from === 'i18n')) fail(`module "${from}" cannot contain components`);
  for (const what of banned) {
    const everywhere = ['{@html}', 'style attribute', 'non-literal import()'].includes(what);
    if (everywhere || (PURE.has(from) && !isTest)) fail(`forbidden: ${what}`);
  }

  for (const spec of imports) {
    if (spec === 'svelte/store') fail('svelte/store is forbidden; use runes');
    if (!spec.startsWith('.')) {
      if (PURE.has(from) && !isTest) fail(`module "${from}" cannot import package "${spec}"`);
      else if (NO_SVELTE.has(from) && /^svelte($|\/)/.test(spec)) fail(`module "${from}" cannot import "${spec}"`);
      continue;
    }
    const bare = spec.replace(/\?.*$/, '');
    if (!/\.(ts|svelte|json|css)$/.test(bare)) fail(`relative import without extension: "${spec}"`);
    const target = posix.normalize(posix.join(posix.dirname(path), bare));
    if (isTest && target.startsWith('tests/fixtures/')) continue;
    const to = moduleOf(target);
    if (!to) {
      fail(`import leaves the module tree: "${spec}"`);
      continue;
    }
    if (bare.endsWith('.svelte') && NO_SVELTE.has(from)) fail(`module "${from}" cannot import a component`);
    if (to === from) continue;
    if (!ALLOWED[from]?.includes(to)) fail(`module "${from}" cannot import "${to}" ("${spec}")`);
    else if (to !== 'contracts' && target !== `${moduleDir(to)}/index.ts`) {
      fail(`import other modules through index.ts only: "${spec}"`);
    }
  }
  return errors;
}

function sources(dir: string): string[] {
  return readdirSync(resolve(ROOT, dir), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|svelte)$/.test(e.name))
    .map((e) => relative(ROOT, resolve(e.parentPath, e.name)).split(sep).join('/'))
    .filter((p) => !p.endsWith('.d.ts') && !p.includes('/generated/'));
}

describe('architecture', () => {
  const files = [...sources('src'), ...sources('scripts/content')];

  it('every module has an index.ts', () => {
    const missing = MODULES.filter((m) => m !== 'contracts' && !files.includes(`${moduleDir(m)}/index.ts`));
    expect(missing).toEqual([]);
  });

  it('source files follow the module table', () => {
    expect(files.flatMap((p) => check(p, readFileSync(resolve(ROOT, p), 'utf8')))).toEqual([]);
  });

  it.each([
    ['src/engine/a.ts', "import { x } from '../storage/index.ts';"],
    ['src/engine/a.ts', "export * from 'idb';"],
    ['src/engine/a.ts', 'const now = Date.now();'],
    ['src/domain/a.ts', 'const r = Math.random();'],
    ['src/contracts/a.ts', "const s = 'A'.toLowerCase();"],
    ['src/surface/a.ts', "type T = import('../engine/index.ts').T;"],
    ['src/domain/a.ts', "import { x } from '../engine/session.ts';"],
    ['src/domain/a.ts', "import { x } from './helpers';"],
    ['src/features/attempt/a.ts', "import { x } from '../warmup/index.ts';"],
    ['src/features/attempt/a.ts', "await import('../../app/index.ts');"],
    ['src/features/attempt/A.svelte', `<script lang="ts">import { x } from '../../app/index.ts';</script>`],
    ['src/features/attempt/A.svelte', "<script>import { writable } from 'svelte/store';</script>"],
    ['src/features/attempt/A.svelte', '<p style="color: red">x</p>'],
    ['src/features/attempt/A.svelte', '<p>{@html "x"}</p>'],
    ['src/storage/a.ts', "import { tick } from 'svelte';"],
    ['src/ui/a.ts', "import { x } from '../connect/index.ts';"],
    ['src/connect/a.ts', "import { x } from '../storage/index.ts';"],
    ['src/nowhere/a.ts', 'export {};'],
  ])('rejects a violation in %s: %s', (path, code) => {
    expect(check(path, code)).not.toEqual([]);
  });

  it.each([
    ['src/engine/a.ts', "import type { Lang } from '../contracts/base.ts';"],
    ['src/engine/a.test.ts', "import { it } from 'vitest';\nconst d = new Date();"],
    ['src/features/warmup/a.ts', "import { analyze } from '../../engine/index.ts';"],
    ['src/features/review/a.ts', "import { x } from '../../connect/index.ts';"],
    ['src/connect/A.svelte', `<script lang="ts">import { x } from '../ui/index.ts';</script>`],
    ['src/features/attempt/A.svelte', '<p style:color={"red"}>x</p>'],
  ])('accepts %s: %s', (path, code) => {
    expect(check(path, code)).toEqual([]);
  });
});
