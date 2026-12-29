import type { InputKind } from '../contracts/base.ts';
import type { EngineEvent } from '../contracts/engine.ts';
import type { MapperView, RawInputEvent } from '../contracts/input.ts';
import { createInputMapper } from './mapper.ts';
import { pendingText } from './text.ts';

const TYPES = [
  'keydown', 'beforeinput', 'input', 'compositionstart', 'compositionend', 'blur',
] as const satisfies readonly RawInputEvent['type'][];

function toRaw(type: RawInputEvent['type'], e: Event, value: string): RawInputEvent {
  const raw: RawInputEvent = { type, t: e.timeStamp, value };
  if (type === 'keydown') {
    const k = e as KeyboardEvent;
    Object.assign(raw, {
      key: k.key, code: k.code, repeat: k.repeat, isComposing: k.isComposing,
      altGraph: k.getModifierState('AltGraph'), ctrl: k.ctrlKey, alt: k.altKey, meta: k.metaKey, shift: k.shiftKey,
    });
  } else if (type === 'beforeinput' || type === 'input') {
    const i = e as InputEvent;
    Object.assign(raw, { inputType: i.inputType, data: i.data, isComposing: i.isComposing, cancelable: i.cancelable });
  } else if (type !== 'blur') {
    raw.data = (e as CompositionEvent).data;
  }
  return raw;
}

function caretToEnd(el: HTMLTextAreaElement): void {
  el.setSelectionRange(el.value.length, el.value.length);
}

export function bindInput(el: HTMLTextAreaElement, opts: {
  kind: InputKind;
  view: () => MapperView;
  onEvent: (e: EngineEvent) => void;
  /** Askıdaki kompozisyon metni; yoksa null. Yalnızca gösterim içindir. */
  onPending: (text: string | null) => void;
}): { detectedKind(): InputKind; destroy(): void } {
  const mapper = createInputMapper(opts.kind);
  const controller = new AbortController();
  let composing = false;
  let pending: string | null = null;

  /** Kompozisyon dışında textarea değeri oturum metnine eşit tutulur. */
  function restore(): void {
    const { typed } = opts.view();
    if (el.value === typed) return;
    el.value = typed;
    caretToEnd(el);
  }

  function handle(type: RawInputEvent['type'], e: Event): void {
    if (type === 'compositionstart') composing = true;
    else if (type === 'compositionend' || type === 'blur') composing = false;

    if (type === 'keydown' && !composing && !(e as KeyboardEvent).isComposing) {
      restore();
      caretToEnd(el);
    }
    const decision = mapper.handle(toRaw(type, e, el.value), opts.view());
    if (decision.prevent) e.preventDefault();
    for (const event of decision.events) opts.onEvent(event);
    if (!composing && (type === 'input' || type === 'compositionend')) restore();

    // Dokunmatikte metin her input'ta oturuma girdiği için askıda bir şey kalmaz.
    const next = composing && opts.kind === 'physical' ? pendingText(el.value, opts.view().typed) : null;
    if (next !== pending) opts.onPending((pending = next));
  }

  const { signal } = controller;
  for (const type of TYPES) el.addEventListener(type, (e) => handle(type, e), { signal });
  el.addEventListener('focus', () => {
    if (composing) return;
    restore();
    caretToEnd(el);
  }, { signal });

  return { detectedKind: () => mapper.detectedKind(), destroy: () => controller.abort() };
}
