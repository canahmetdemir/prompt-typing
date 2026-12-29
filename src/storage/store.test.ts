import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import * as fc from 'fast-check';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Attempt, ExportFile, WarmupResult } from '../contracts/data.ts';
import { MAX_IMPORT_BYTES, MAX_VERSIONS } from '../contracts/limits.ts';
import type { AppStore } from '../contracts/store.ts';
import { analyze, createSession } from '../engine/index.ts';
import { DB_NAME, openIdbStore } from './idb.ts';
import { loadSettings, openStore, parseExportFile, saveSettings } from './index.ts';
import { createMemoryStore } from './memory.ts';
import { defaultSettings, sanitizeSettings } from './settings.ts';

const fixtureText = readFileSync(new URL('./fixtures/export-v1.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(fixtureText) as ExportFile;
// Örnek dosyada sunucu adresi yok; okununca null olur.
const parsedFixture = (): ExportFile => ({ ...fixture(), settings: { ...fixture().settings, customServer: null } });

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const warmup = (n: number, patch: Partial<WarmupResult> = {}): WarmupResult =>
  ({ ...fixture().warmups[0]!, id: uuid(n), finishedAt: 1000 + n, ...patch });
const attempt = (n: number, patch: Partial<Attempt> = {}): Attempt =>
  ({ ...fixture().attempts[0]!, id: uuid(n), updatedAt: 3000 + n, ...patch });
const fileOf = (warmups: WarmupResult[], attempts: Attempt[]): ExportFile => ({ ...fixture(), warmups, attempts });

const settings = defaultSettings();
const dump = (s: AppStore) => s.exportAll(settings).then(({ warmups, attempts }) => ({ warmups, attempts }));

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory() as unknown as typeof indexedDB;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each([
  ['memory', async () => createMemoryStore()],
  ['indexeddb', () => openIdbStore()],
] as const)('AppStore contract: %s', (_name, create) => {
  let store: AppStore;
  beforeEach(async () => {
    store = await create();
  });

  it('lists warmups newest first', async () => {
    for (const n of [2, 3, 1]) await store.saveWarmup(warmup(n));
    expect((await store.listWarmups()).map((r) => r.id)).toEqual([uuid(3), uuid(2), uuid(1)]);
  });

  it('saves, replaces, orders and deletes attempts', async () => {
    await store.saveAttempt(attempt(1));
    await store.saveAttempt(attempt(2));
    await store.saveAttempt(attempt(1, { updatedAt: 9000, draft: 'again' }));
    expect((await store.listAttempts()).map((a) => a.id)).toEqual([uuid(1), uuid(2)]);
    expect((await store.getAttempt(uuid(1)))!.draft).toBe('again');
    await store.deleteAttempt(uuid(1));
    await store.deleteAttempt(uuid(7));
    expect(await store.getAttempt(uuid(1))).toBeNull();
    expect(await store.listAttempts()).toHaveLength(1);
  });

  it('does not share objects with the caller', async () => {
    const original = attempt(1);
    await store.saveAttempt(original);
    original.taskId = 'changed';
    (await store.getAttempt(uuid(1)))!.taskId = 'changed';
    expect((await store.getAttempt(uuid(1)))!.taskId).toBe('late-parcel');
  });

  it('never exports anything but the known settings fields', async () => {
    const leaky = { ...settings, apiKey: 'sk-leak', ai: { provider: 'openai', model: 'm', key: 'sk-leak' } };
    vi.stubGlobal('localStorage', { getItem: () => 'sk-leak' });
    const file = await store.exportAll(leaky as never);
    expect(JSON.stringify(file)).not.toContain('sk-leak');
    expect(file.settings.ai).toEqual({ provider: 'openai', model: 'm' });
  });

  it('round-trips an export through parseExportFile', async () => {
    await store.saveWarmup(warmup(1));
    await store.saveAttempt(attempt(2));
    const before = await dump(store);
    const text = JSON.stringify(await store.exportAll(settings));
    await store.clear();
    expect(await dump(store)).toEqual({ warmups: [], attempts: [] });
    expect(await store.importAll(parseExportFile(text))).toEqual({ added: 2, skipped: 0 });
    expect(await dump(store)).toEqual(before);
  });

  it('leaves existing ids untouched on import', async () => {
    await store.saveWarmup(warmup(1));
    await store.saveAttempt(attempt(2));
    const incoming = fileOf(
      [warmup(1, { taskId: 'other' }), warmup(3)],
      [attempt(2, { taskId: 'other' }), attempt(4)],
    );
    expect(await store.importAll(incoming)).toEqual({ added: 2, skipped: 2 });
    expect((await store.listWarmups()).map((r) => r.taskId)).toEqual(['late-parcel', 'late-parcel']);
    expect((await store.getAttempt(uuid(2)))!.taskId).toBe('late-parcel');
  });

  it('writes nothing when any record in the file is invalid', async () => {
    const broken = fileOf([warmup(1)], [attempt(2, { startedAt: -1 })]);
    await expect(store.importAll(broken)).rejects.toMatchObject({ code: 'invalid-file' });
    expect(await dump(store)).toEqual({ warmups: [], attempts: [] });
  });
});

describe('indexeddb failures', () => {
  function quotaOn(storeName: string, method: 'add' | 'put') {
    const original = IDBObjectStore.prototype[method];
    vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === storeName) throw new DOMException('full', 'QuotaExceededError');
      return original.apply(this, args as Parameters<typeof original>);
    });
  }

  it('surfaces a full disk as a quota error', async () => {
    const store = await openIdbStore();
    quotaOn('attempts', 'put');
    await expect(store.saveAttempt(attempt(1))).rejects.toMatchObject({ name: 'StoreError', code: 'quota' });
  });

  it('rolls the whole import back when the disk fills mid-write', async () => {
    const store = await openIdbStore();
    quotaOn('attempts', 'add');
    await expect(store.importAll(fileOf([warmup(1)], [attempt(2)]))).rejects.toMatchObject({ code: 'quota' });
    vi.restoreAllMocks();
    expect(await store.listWarmups()).toEqual([]);
  });

  it('keeps data across reopen', async () => {
    const first = await openIdbStore();
    await first.saveAttempt(attempt(1));
    first.close();
    expect(await (await openStore()).store.getAttempt(uuid(1))).not.toBeNull();
  });

  it('closes on versionchange so a newer app can upgrade', async () => {
    const store = await openIdbStore();
    const newer = await openDB(DB_NAME, 2);
    await expect(store.listAttempts()).rejects.toMatchObject({ code: 'unavailable' });
    newer.close();
  });

  it('does not touch a database written by a newer version', async () => {
    const newer = await openDB(DB_NAME, 2, { upgrade: (db) => void db.createObjectStore('future') });
    await newer.put('future', 'kept', 1);
    newer.close();
    expect(await openStore()).toMatchObject({ persistence: 'memory', reason: 'newer-version' });
    const after = await openDB(DB_NAME);
    expect(await after.get('future', 1)).toBe('kept');
    after.close();
    expect(() => parseExportFile(JSON.stringify({ ...fixture(), schemaVersion: 2 })))
      .toThrowError(expect.objectContaining({ code: 'newer-version' }));
  });

  it('falls back to memory when IndexedDB cannot be opened', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const missing = await openStore();
    expect(missing).toMatchObject({ persistence: 'memory', reason: 'unavailable' });
    await missing.store.saveAttempt(attempt(1));
    expect(await missing.store.listAttempts()).toHaveLength(1);

    for (const [name, reason] of [['SecurityError', 'unavailable'], ['QuotaExceededError', 'quota']]) {
      vi.stubGlobal('indexedDB', { open: () => { throw new DOMException('no', name); } });
      expect(await openStore()).toMatchObject({ persistence: 'memory', reason });
    }
  });
});

describe('parseExportFile', () => {
  const rejects = (text: string, code = 'invalid-file') =>
    expect(() => parseExportFile(text)).toThrowError(expect.objectContaining({ code }));
  const mutated = (change: (f: any) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const f = fixture();
    change(f);
    return JSON.stringify(f);
  };

  it('accepts the schema 1 sample file', () => {
    expect(parseExportFile(fixtureText)).toEqual(parsedFixture());
  });

  it('rejects oversized files before parsing', () => {
    rejects(' '.repeat(MAX_IMPORT_BYTES + 1), 'too-large');
    rejects('ş'.repeat(MAX_IMPORT_BYTES / 2 + 1), 'too-large');
  });

  it.each(['', 'nope', 'null', '[]', '{}', '"x"', '{"format":"other","schemaVersion":1}'])('rejects %j', (t) => rejects(t));

  it.each(['__proto__', 'constructor', 'apiKey'])('drops the unknown key %s at any depth', (key) => {
    let text = fixtureText;
    for (const anchor of ['{', '"settings": {', '"ai": {', '"analysis": {', '"stats": {', '"source": {', '"marks": [\n            {', '"missing": [{']) {
      text = text.replace(anchor, `${anchor} "${key}": {"polluted": true},`);
    }
    const parsed = parseExportFile(text);
    expect(parsed).toStrictEqual(parsedFixture());
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each<[string, (f: any) => void]>([ // eslint-disable-line @typescript-eslint/no-explicit-any
    ['missing field', (f) => delete f.warmups[0].textHash],
    ['wrong type', (f) => (f.warmups[0].finishedAt = '1')],
    ['unknown enum', (f) => (f.warmups[0].lang = 'toString')],
    ['ratio above one', (f) => (f.warmups[0].analysis.accuracy = 2)],
    ['negative count', (f) => (f.warmups[0].analysis.counts.correct = -1)],
    ['non-uuid id', (f) => (f.attempts[0].id = '__proto__')],
    ['duplicate id', (f) => f.attempts.push(f.attempts[0])],
    ['too many versions', (f) => (f.attempts[0].versions = Array(MAX_VERSIONS + 1).fill(f.attempts[0].versions[0]))],
    ['non-text review', (f) => (f.attempts[0].versions[0].review.tip = { html: 'x' })],
    ['old checked list', (f) => delete f.attempts[0].versions[0].marks],
    ['fractional mark', (f) => (f.attempts[0].versions[0].marks[0].start = 0.5)],
    ['negative mark', (f) => (f.attempts[0].versions[0].marks[0].start = -1)],
    ['empty mark', (f) => (f.attempts[0].versions[0].marks[0].end = 0)],
    ['mark past the text', (f) => (f.attempts[0].versions[0].marks[0].end = 21)],
    ['unknown mark kind', (f) => (f.attempts[0].versions[0].marks[0].kind = 'tone')],
    ['unknown review kind', (f) => (f.attempts[0].versions[0].review.clear[0].kind = 'tone')],
    ['plain review item', (f) => (f.attempts[0].versions[0].review.missing = ['x'])],
    ['missing headline', (f) => delete f.attempts[0].versions[0].review.headline],
    ['unknown provider', (f) => (f.attempts[0].versions[0].output.source.provider = 'other')],
    ['bad settings', (f) => (f.settings.theme = 'neon')],
    ['bad date', (f) => (f.exportedAt = 'yesterday')],
  ])('rejects %s', (_name, change) => rejects(mutated(change)));

  it('drops exact duplicate marks', () => {
    const parsed = parseExportFile(mutated((f) => f.attempts[0].versions[0].marks.push(f.attempts[0].versions[0].marks[0])));
    expect(parsed).toEqual(parsedFixture());
  });

  it('rejects numbers that overflow to Infinity', () => {
    rejects(fixtureText.replace('"netWpm": 10', '"netWpm": 1e999'));
  });
});

describe('with the real engine', () => {
  const target = 'Kısa bir e-posta yaz.';
  const anyEvent = fc.oneof(
    { weight: 8, arbitrary: fc.record({ op: fc.constant('insert' as const), ch: fc.constantFrom(...target, 'z'), code: fc.constant(null), flags: fc.integer({ min: 0, max: 15 }) }) },
    { weight: 2, arbitrary: fc.record({ op: fc.constant('delete' as const), count: fc.integer({ min: 0, max: 4 }), code: fc.constant(null), flags: fc.constantFrom(0, 1) }) },
    { weight: 1, arbitrary: fc.record({ op: fc.constant('blur' as const) }) },
  );

  it('imports whatever the engine produces', () => {
    const steps = fc.array(fc.tuple(anyEvent, fc.double({ min: 0, max: 40_000, noNaN: true })), { maxLength: 60 });
    fc.assert(fc.property(steps, (list) => {
      const session = createSession(target);
      let t = 0;
      for (const [event, gap] of list) session.apply({ ...event, t: (t += gap) });
      const analysis = analyze({ target, events: session.log(), inputKind: 'physical' });
      const file = fileOf([warmup(1, { analysis, ineligible: [...analysis.issues] })], []);
      expect(parseExportFile(JSON.stringify(file)).warmups[0]!.analysis).toEqual(analysis);
    }));
  });
});

describe('server address and provider', () => {
  const own = { ...settings, ai: { provider: 'custom' as const, model: 'm' }, customServer: 'http://localhost:8000/v1' };

  it('is left out of the export', async () => {
    const file = await createMemoryStore().exportAll(own);
    expect(file.settings.customServer).toBeNull();
    expect(JSON.stringify(file)).not.toContain('localhost');
  });

  it('cannot be set by an imported file', () => {
    const file = fixture();
    file.settings.customServer = 'https://evil.example.test/v1';
    expect(parseExportFile(JSON.stringify(file)).settings.customServer).toBeNull();
  });

  it.each([
    ['http://localhost:8000/v1', true],
    ['https://gpu.example.test', true],
    ['http://u:p@host/v1', false],
    ['http://host/v1?x=1', false],
    ['http://host/v1/', false],
    ['javascript:alert(1)', false],
    ['nonsense', false],
    [5, false],
  ])('keeps a stored address %j only if well formed', (value, kept) => {
    expect(sanitizeSettings({ customServer: value }).customServer).toBe(kept ? value : null);
  });
});

describe('settings', () => {
  const data = new Map<string, string>();
  const fake = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
  beforeEach(() => {
    data.clear();
    vi.stubGlobal('localStorage', fake);
  });

  it('round-trips under pt.settings with a version', () => {
    const s = { ...defaultSettings(), theme: 'dark' as const, ai: { provider: 'google' as const, model: 'm' } };
    expect(saveSettings(s)).toBe(true);
    expect(JSON.parse(data.get('pt.settings')!)).toEqual({ v: 1, ...s });
    expect(loadSettings()).toEqual(s);
  });

  it('falls back field by field', () => {
    data.set('pt.settings', '{"v":1,"theme":"neon","topic":"plan","skipWarmup":1,"ai":{"provider":"x","model":"m"}}');
    expect(loadSettings()).toEqual({ ...defaultSettings(), topic: 'plan' });
    for (const bad of ['{', 'null', '7']) {
      data.set('pt.settings', bad);
      expect(loadSettings()).toEqual(defaultSettings());
    }
  });

  it('survives unavailable or full localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadSettings()).toEqual(defaultSettings());
    expect(saveSettings(defaultSettings())).toBe(false);
    vi.stubGlobal('localStorage', { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } });
    expect(saveSettings(defaultSettings())).toBe(false);
  });
});
