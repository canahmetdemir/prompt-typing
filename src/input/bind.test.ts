import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InputFixture, RawInputEvent } from '../contracts/input.ts';
import { bindInput } from './bind.ts';

const FIXTURE = 'tests/fixtures/input/dead-circumflex.json';
const dead: InputFixture = JSON.parse(readFileSync(resolve(import.meta.dirname, '../..', FIXTURE), 'utf8'));

class FakeTextarea extends EventTarget {
  value = '';
  caret = 0;
  setSelectionRange(start: number) {
    this.caret = start;
  }
  fire(raw: Omit<RawInputEvent, 'value' | 't'> & { t?: number }) {
    const event = new Event(raw.type, { cancelable: true });
    Object.assign(event, {
      key: raw.key, code: raw.code, inputType: raw.inputType, data: raw.data, isComposing: raw.isComposing,
      altKey: raw.alt, getModifierState: () => false,
    });
    Object.defineProperty(event, 'timeStamp', { value: raw.t ?? 1 });
    this.dispatchEvent(event);
    return event;
  }
}

function bound(target: string) {
  const el = new FakeTextarea();
  const pending: (string | null)[] = [];
  const state = { typed: '', blocked: false };
  const handle = bindInput(el as unknown as HTMLTextAreaElement, {
    kind: 'physical',
    view: () => ({ ...state, remaining: target.slice(state.typed.length) }),
    onEvent: (e) => {
      if (e.op === 'insert' && !state.blocked) state.typed += e.ch;
    },
    onPending: (text) => pending.push(text),
  });
  return { el, pending, state, handle };
}

describe('bindInput', () => {
  it('reports the open composition and null once it is committed', () => {
    const { el, pending, state } = bound(dead.target);
    for (const raw of dead.raw) {
      el.value = raw.value;
      el.fire(raw);
    }
    expect(pending).toEqual(['^', 'â', null]);
    expect(state.typed).toBe('kâr');
  });

  it('reports null when the composition is cancelled', () => {
    const { el, pending } = bound('abc');
    el.fire({ type: 'compositionstart' });
    el.value = '^';
    el.fire({ type: 'input', inputType: 'insertCompositionText' });
    el.value = '';
    el.fire({ type: 'compositionend' });
    expect(pending).toEqual(['^', null]);
  });

  it('keeps the textarea equal to the session text outside composition', () => {
    const { el, state } = bound('abc');
    state.blocked = true;
    el.value = 'x';
    el.fire({ type: 'compositionstart' });
    el.fire({ type: 'input', inputType: 'insertCompositionText' });
    expect(el.value).toBe('x');
    el.fire({ type: 'compositionend' });
    expect(el.value).toBe('');
  });

  it('prevents paste, moves the caret to the end and stops after destroy', () => {
    const { el, state, handle } = bound('abc');
    expect(el.fire({ type: 'beforeinput', inputType: 'insertFromPaste' }).defaultPrevented).toBe(true);
    state.typed = el.value = 'ab';
    el.fire({ type: 'keydown', key: 'ArrowLeft' });
    expect(el.caret).toBe(2);
    handle.destroy();
    expect(el.fire({ type: 'beforeinput', inputType: 'insertFromPaste' }).defaultPrevented).toBe(false);
  });
});
