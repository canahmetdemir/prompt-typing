import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Attempt } from '../../contracts/data.ts';
import type { AppStore } from '../../contracts/store.ts';
import { openStore } from '../../storage/index.ts';
import { finishAttempt, findResumable } from './draft.ts';
import { createKeeper, unsaved } from './keeper.ts';

const stats = { firstKeyMs: 1, activeMs: 1, typedChars: 1, pastedChars: 0, deletedChars: 0, pauses: [] };
const fresh = (): Attempt => ({
  id: crypto.randomUUID(), startedAt: 1, updatedAt: 1, taskId: 'a', taskRev: 1, lang: 'tr', draft: null, versions: [],
});
const settle = () => new Promise((done) => setTimeout(done, 30));
let store: AppStore;

beforeEach(async () => {
  unsaved.clear();
  store = (await openStore()).store;
  await store.clear();
});

const keep = (attempt: Attempt | null = null, target = store) =>
  createKeeper({ store: target, attempt, create: fresh, onstate: () => {} });

describe('keeper', () => {
  it('creates nothing for blank text', async () => {
    const keeper = keep();
    keeper.change('  ');
    keeper.flush();
    await settle();
    expect(await store.listAttempts()).toEqual([]);
  });

  it('keeps the newest text when writes overlap', async () => {
    const keeper = keep();
    for (const text of ['a', 'ab', 'abc']) keeper.change(text);
    keeper.flush();
    keeper.change('abcd');
    keeper.flush();
    await settle();
    expect((await store.getAttempt(keeper.attempt!.id))?.draft).toBe('abcd');
    expect(keeper.state()).toEqual({ stored: true, failed: false, dirty: false });
    expect(unsaved.size).toBe(0);
  });

  it('a read issued right after flush sees the text', async () => {
    const keeper = keep();
    keeper.change('a');
    keeper.change('ab');
    keeper.flush();
    expect((await store.getAttempt(keeper.attempt!.id))?.draft).toBe('ab');
  });

  it('never brings a draft back after finishing', async () => {
    const keeper = keep();
    keeper.change('a');
    keeper.change('ab');
    const done = keeper.finish((current) => finishAttempt(current, 'ab', stats, 2));
    keeper.change('abc');
    keeper.flush();
    await done;
    await settle();
    const stored = await store.getAttempt(keeper.attempt!.id);
    expect(stored?.draft).toBeNull();
    expect(stored?.versions.map((v) => v.text)).toEqual(['ab']);
  });

  it('keeps the text and reports failure when the store refuses', async () => {
    const broken: AppStore = { ...store, saveAttempt: () => Promise.reject(new Error('quota')) };
    const keeper = keep(null, broken);
    keeper.change('hello');
    await settle();
    expect(keeper.state()).toEqual({ stored: false, failed: true, dirty: true });
    await expect(keeper.finish((c) => finishAttempt(c, 'hello', stats, 2))).rejects.toThrow();
    expect(unsaved.get(keeper.attempt!.id)?.draft).toBe('hello');
  });

  it('refresh keeps versions another tab added', async () => {
    const keeper = keep();
    keeper.change('one');
    await settle();
    const other = finishAttempt(keeper.attempt!, 'one', stats, 2);
    await store.saveAttempt(other);
    keeper.refresh((await store.getAttempt(other.id))!);
    keeper.change('one two');
    await settle();
    expect((await store.getAttempt(other.id))?.versions).toHaveLength(1);
  });
});

describe('draft', () => {
  it('resumes only a non-empty draft of the same task and language', () => {
    const list = [{ ...fresh(), draft: ' ' }, { ...fresh(), draft: 'x', lang: 'en' as const }, { ...fresh(), draft: 'y' }];
    expect(findResumable(list, 'a', 'tr')?.draft).toBe('y');
  });

  it('adds no version for an unchanged text and carries marks otherwise', () => {
    const first = finishAttempt(fresh(), 'Bir. İki.', stats, 2);
    const marked = { ...first, versions: [{ ...first.versions[0]!, marks: [{ start: 0, end: 4, kind: 'goal' as const }] }] };
    expect(finishAttempt(marked, 'Bir. İki.', stats, 3).versions).toHaveLength(1);
    expect(finishAttempt(marked, 'Bir. Üç.', stats, 3).versions[1]!.marks).toEqual([{ start: 0, end: 4, kind: 'goal' }]);
  });
});
