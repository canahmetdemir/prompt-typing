import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InputKind } from '../contracts/base.ts';
import { EventFlag, type EngineEvent } from '../contracts/engine.ts';
import type { InputFixture, RawInputEvent } from '../contracts/input.ts';
import { createInputMapper } from './mapper.ts';
import { sanitize } from './text.ts';

const { BULK, UNTRACKED, COMPOSED, REPEAT } = EventFlag;
const DIR = resolve(import.meta.dirname, '../../tests/fixtures/input');
const fixtures = readdirSync(DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => ({ file, data: JSON.parse(readFileSync(resolve(DIR, file), 'utf8')) as InputFixture }));
const fixture = (id: string) => fixtures.find((f) => f.data.id === id)!.data;

/** Hizalamasız sahte oturum: imleç = yazılan uzunluk. */
function session(target: string, kind: InputKind = 'physical', typed = '') {
  const mapper = createInputMapper(kind);
  const events: EngineEvent[] = [];
  const state = { typed, blocked: false };
  const send = (raw: RawInputEvent) => {
    const decision = mapper.handle(raw, { ...state, remaining: target.slice(state.typed.length) });
    for (const e of decision.events) {
      if (e.op === 'insert') state.typed += e.ch;
      else if (e.op === 'delete') state.typed = state.typed.slice(0, -e.count);
    }
    events.push(...decision.events);
    return decision;
  };
  return { mapper, events, state, send, inserts: () => events.filter((e) => e.op === 'insert') };
}

function replay(f: InputFixture) {
  const s = session(f.target, f.keyboard, f.raw[0]?.value ?? '');
  let composing = false;
  for (const raw of f.raw) {
    if (raw.type === 'compositionstart') composing = true;
    if (raw.type === 'compositionend') composing = false;
    s.send(raw);
    if (!composing && (raw.type === 'input' || raw.type === 'compositionend')) {
      expect(s.state.typed, `${f.id} t=${raw.t}`).toBe(sanitize(raw.value));
    }
  }
  return s;
}

// Yapay olaylar: kural testidir, hiçbir tarayıcı veya klavyede doğrulanmamıştır.
const down = (t: number, value: string, key: string, code: string, more: Partial<RawInputEvent> = {}): RawInputEvent =>
  ({ type: 'keydown', t, value, key, code, ...more });
const before = (t: number, value: string, inputType: string, data: string | null = null): RawInputEvent =>
  ({ type: 'beforeinput', t, value, inputType, data, cancelable: inputType !== 'insertCompositionText' });
const input = (t: number, value: string, inputType: string, data: string | null = null): RawInputEvent =>
  ({ type: 'input', t, value, inputType, data });
const start = (t: number, value: string): RawInputEvent => ({ type: 'compositionstart', t, value, data: '' });
const end = (t: number, value: string, data = ''): RawInputEvent => ({ type: 'compositionend', t, value, data });
const typeKey = (s: ReturnType<typeof session>, t: number, ch: string, code: string, more?: Partial<RawInputEvent>) => {
  const value = s.state.typed;
  s.send(down(t, value, ch, code, more));
  s.send(before(t + 1, value, 'insertText', ch));
  s.send(input(t + 2, value + ch, 'insertText', ch));
};
const openDead = (s: ReturnType<typeof session>, t: number) => {
  const value = s.state.typed;
  s.send(down(t, value, 'Dead', 'Digit3', { shift: true }));
  s.send(start(t + 1, value));
  s.send(before(t + 1, value, 'insertCompositionText', '^'));
  s.send(input(t + 2, value + '^', 'insertCompositionText', '^'));
};
const commit = (s: ReturnType<typeof session>, t: number, key: string, code: string, text: string) => {
  const value = s.state.typed;
  s.send(down(t, value + '^', key, code, { isComposing: true }));
  s.send(before(t + 1, value + '^', 'insertCompositionText', text));
  s.send(input(t + 2, value + text, 'insertCompositionText', text));
  s.send(end(t + 3, value + text, text));
};
const insert = (ch: string, t: number, code: string | null, flags = 0): EngineEvent =>
  ({ op: 'insert', ch, t, code, flags });

describe('fixtures', () => {
  it.each(fixtures)('$file carries its own name and ends with the textarea value', ({ file, data }) => {
    expect(`${data.id}.json`).toBe(file);
    expect(replay(data).state.typed).toBe(data.expectedTyped);
  });

  it.each(fixtures)('$file has no bulk or untracked insert', ({ data }) => {
    expect(replay(data).inserts().filter((e) => e.flags & (BULK | UNTRACKED))).toEqual([]);
  });

  it('circumflex plus a is a single â timed from the dead key', () => {
    expect(replay(fixture('dead-circumflex')).inserts()).toEqual([
      insert('k', 1000, 'KeyK'), insert('â', 1420, 'KeyA', COMPOSED), insert('r', 2100, 'KeyR'),
    ]);
  });

  it('letters come from a physical keyboard with their codes', () => {
    const s = replay(fixture('letters'));
    expect(s.inserts().map((e) => e.code)).toEqual(['KeyI', 'Quote', 'Quote', 'Semicolon', 'BracketLeft']);
    expect(s.mapper.detectedKind()).toBe('physical');
  });

  it('enter is one newline; option+enter adds nothing', () => {
    expect(replay(fixture('enter')).inserts()).toEqual([
      insert('a', 925.1, 'KeyA'), insert('\n', 3176, 'Enter'), insert('b', 3595.9, 'KeyB'),
    ]);
  });

  it('word-delete-count', () => {
    const deletes = replay(fixture('hold-backspace')).events;
    expect(deletes.map((e) => e.op === 'delete' && e.count)).toEqual([5, 7, 4, 5, 10]);
    expect(deletes.every((e) => e.op === 'delete' && e.flags === 0)).toBe(true);
  });
});

describe('input', () => {
  it('altgr chords and option characters wait for their text', () => {
    const s = session('@€');
    typeKey(s, 10, '@', 'KeyQ', { ctrl: true, alt: true });
    typeKey(s, 20, '€', 'KeyE', { altGraph: true });
    expect(s.events).toEqual([insert('@', 10, 'KeyQ'), insert('€', 20, 'KeyE')]);
  });

  it('dead key then space types the circumflex itself', () => {
    const s = session('^x');
    openDead(s, 10);
    expect(s.events).toEqual([]);
    commit(s, 30, ' ', 'Space', '^');
    typeKey(s, 50, 'x', 'KeyX');
    expect(s.events).toEqual([insert('^', 10, 'Space', COMPOSED), insert('x', 50, 'KeyX')]);
  });

  it('dead key then a letter it cannot combine with gives two characters', () => {
    const s = session('^n');
    openDead(s, 10);
    commit(s, 30, 'n', 'KeyN', '^n');
    expect(s.events).toEqual([insert('^', 10, 'Digit3', COMPOSED), insert('n', 30, 'KeyN', COMPOSED)]);
  });

  it('a second dead key commits the first and opens a new composition', () => {
    const s = session('^^');
    openDead(s, 10);
    s.send(down(30, '^', 'Dead', 'Digit3', { shift: true, isComposing: true }));
    s.send(input(31, '^', 'insertCompositionText', '^'));
    s.send(end(31, '^', '^'));
    s.send(start(32, '^'));
    // İkinci ^ metni bitirdiği için compositionend beklenmeden girer.
    s.send(input(33, '^^', 'insertCompositionText', '^'));
    expect(s.state.typed).toBe('^^');
    expect(s.send(end(90, '^^', '^')).events).toEqual([]);
    expect(s.events).toEqual([10, 30].map((t) => insert('^', t, 'Digit3', COMPOSED)));
  });

  it('pending dead key waits when it does not finish the text', () => {
    const s = session('^x');
    openDead(s, 10);
    expect(s.events).toEqual([]);
  });

  it('composition-cancelled', () => {
    const s = session('abc');
    openDead(s, 10);
    s.send(down(20, '^', 'Backspace', 'Backspace', { isComposing: true }));
    s.send(input(21, '', 'deleteContentBackward'));
    s.send(end(22, ''));
    expect(s.events).toEqual([]);
    // İptalin Dead tuşu, ardından gelen toplu eklemeyi gizlememeli.
    s.send(down(30, '', 'a', 'KeyA'));
    s.send(input(31, 'ab', 'insertText', 'ab'));
    expect(s.inserts().map((e) => e.flags)).toEqual([BULK, BULK]);
  });

  it('paste-blocked', () => {
    const s = session('abc');
    for (const type of ['insertFromPaste', 'insertFromDrop', 'insertReplacementText', 'historyUndo']) {
      expect(s.send(before(1, '', type)).prevent, type).toBe(true);
      // İptal edilemediyse de olay üretilmez.
      expect(s.send(input(2, 'abc', type)).events, type).toEqual([]);
    }
    expect(s.send(before(3, '', 'insertText', 'a')).prevent).toBe(false);
    s.state.blocked = true;
    expect(s.send(before(4, '', 'insertText', 'a')).prevent).toBe(true);
    expect(s.send(before(5, '', 'deleteContentBackward')).prevent).toBe(false);
  });

  it('text-expander-is-bulk', () => {
    const s = session('hello world!');
    s.send(down(10, '', ';', 'Semicolon'));
    s.send(input(11, 'hello world!', 'insertText', 'hello world!'));
    expect(s.inserts()).toHaveLength(12);
    expect(s.inserts().every((e) => e.flags === BULK && e.t === 10)).toBe(true);
  });

  it('text without any keydown is untracked, and bulk when longer than one', () => {
    const s = session('abc');
    s.send(before(5, '', 'insertText', 'a'));
    s.send(input(6, 'a', 'insertText', 'a'));
    s.send(input(9, 'abc', 'insertText', 'bc'));
    expect(s.events).toEqual([
      insert('a', 5, null, UNTRACKED), insert('b', 9, null, UNTRACKED | BULK), insert('c', 9, null, UNTRACKED | BULK),
    ]);
    expect(s.mapper.detectedKind()).toBe('touch');
  });

  it('repeat-insert-ignored', () => {
    const s = session('aaa');
    typeKey(s, 10, 'a', 'KeyA');
    s.send(down(20, 'a', 'a', 'KeyA', { repeat: true }));
    expect(s.send(before(21, 'a', 'insertText', 'a')).prevent).toBe(true);
    expect(s.send(input(22, 'aa', 'insertText', 'a')).events).toEqual([]);
    s.send(down(30, 'a', 'Backspace', 'Backspace', { repeat: true }));
    expect(s.send(input(31, '', 'deleteContentBackward')).events)
      .toEqual([{ op: 'delete', t: 30, count: 1, code: 'Backspace', flags: REPEAT }]);
  });

  it('decomposed-input-nfc', () => {
    const s = session('ş\uFFFD');
    s.send(down(10, '', 'ş', 'Semicolon'));
    s.send(input(11, 's\u0327', 'insertText', 's\u0327'));
    s.send(down(20, 'ş', 'Unidentified', ''));
    s.send(input(21, 'ş😀', 'insertText', '😀'));
    expect(s.events).toEqual([insert('ş', 10, 'Semicolon'), insert('\uFFFD', 20, null)]);
  });

  it('android-composition-word', () => {
    const s = session('the cat', 'touch');
    const tap = (t: number, value: string) => {
      s.send(down(t, s.state.typed, 'Unidentified', ''));
      s.send(before(t + 1, s.state.typed, 'insertCompositionText'));
      s.send(input(t + 2, value, 'insertCompositionText'));
    };
    s.send(down(5, '', 'Unidentified', ''));
    s.send(start(6, ''));
    tap(10, 't');
    tap(20, 'te');
    tap(30, 'teh');
    // Boşlukla otomatik düzeltme: silme ve toplu ekleme olarak görünür.
    s.send(down(40, 'teh', 'Unidentified', ''));
    s.send(input(41, 'the ', 'insertCompositionText'));
    s.send(end(42, 'the ', 'the'));
    expect(s.state.typed).toBe('the ');
    expect(s.inserts().slice(0, 3).map((e) => [e.t, e.flags])).toEqual([[10, COMPOSED], [20, COMPOSED], [30, COMPOSED]]);
    expect(s.events.slice(3)).toEqual([
      { op: 'delete', t: 40, count: 2, code: null, flags: COMPOSED },
      ...['h', 'e', ' '].map((ch) => insert(ch, 40, null, COMPOSED | BULK)),
    ]);
    expect(s.mapper.detectedKind()).toBe('touch');
  });

  it('safari-late-keydown', () => {
    const s = session('^n^x');
    openDead(s, 10);
    s.send(before(31, '^', 'insertFromComposition', '^n'));
    s.send(input(32, '^n', 'insertFromComposition', '^n'));
    s.send(end(33, '^n', '^n'));
    s.send(down(30, '^n', 'n', 'KeyN'));
    expect(s.events).toEqual([
      insert('^', 10, 'Digit3', COMPOSED), insert('n', 31, null, COMPOSED | UNTRACKED),
    ]);
    // Geç keydown kuyrukta kalmaz: sonraki iki karakterlik ekleme hâlâ toplu sayılır.
    s.send(down(50, '^n', '^', 'Digit3'));
    s.send(input(51, '^n^x', 'insertText', '^x'));
    expect(s.inserts().slice(2).map((e) => e.flags)).toEqual([BULK, BULK]);
  });

  it('blur is reported and shortcut chords do not wait for text', () => {
    const s = session('ab');
    s.send(down(1, '', 'v', 'KeyV', { meta: true }));
    s.send(down(2, '', 'a', 'KeyA'));
    s.send(input(3, 'ab', 'insertText', 'ab'));
    s.send({ type: 'blur', t: 9, value: 'ab' });
    expect(s.inserts().map((e) => e.flags)).toEqual([BULK, BULK]);
    expect(s.events.at(-1)).toEqual({ op: 'blur', t: 9 });
  });
});
