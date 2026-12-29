import type { InputKind } from '../contracts/base.ts';
import { EventFlag, type EngineEvent } from '../contracts/engine.ts';
import type { InputMapper, MapperDecision, MapperView, RawInputEvent } from '../contracts/input.ts';
import { PHYSICAL_CODE_SHARE } from '../contracts/limits.ts';
import {
  DEAD_KEY, isBlockedInputType, isCompositionInputType, isLateCommitKey, isModifierKey, producesText,
} from './assumptions.ts';
import { commonPrefix, sanitize } from './text.ts';

interface Key { key: string; t: number; code: string | null }
interface LastKey { t: number; code: string | null; repeat: boolean; used: boolean }

export function createInputMapper(kind: InputKind): InputMapper {
  let queue: Key[] = [];
  let lastKey: LastKey | null = null;
  let composing = false;
  let beforeT: number | null = null;
  let committedT = -Infinity;
  let inserted = 0;
  let coded = 0;

  function insertEvents(added: string, t: number, composed: boolean): EngineEvent[] {
    const base = composed ? EventFlag.COMPOSED : 0;
    const chars = [...added];
    const missing = composed && isLateCommitKey(chars.length, queue);
    const bulk = !missing && chars.length > Math.max(queue.length, 1);
    const short = !missing && chars.length > queue.length;
    // Karakterler kuyruğun sonuna hizalanır.
    const offset = missing ? 0 : queue.length - chars.length;
    // Ölü tuşla yazılan karakterin süresi ilk tuştan (ölü tuştan) başlar.
    const dead = composed && queue[offset - 1]?.key === DEAD_KEY ? queue[offset - 1] : undefined;
    return chars.map((ch, i): EngineEvent => {
      const key = short ? queue.at(-1) : queue[offset + i];
      let flags = base;
      if (bulk || (short && queue.length > 0)) flags |= EventFlag.BULK;
      if (!key) flags |= EventFlag.UNTRACKED;
      inserted++;
      if (key?.code) coded++;
      return { op: 'insert', t: (i === 0 ? dead?.t : undefined) ?? key?.t ?? t, ch, code: key?.code ?? null, flags };
    });
  }

  /** Textarea değeri ile oturum metni arasındaki farkı olaya çevirir. */
  function flush(raw: RawInputEvent, view: MapperView, composed: boolean): EngineEvent[] {
    const value = sanitize(raw.value);
    const keep = commonPrefix(value, view.typed);
    const removed = view.typed.length - keep;
    const added = value.slice(keep);
    if (removed === 0 && added === '') return [];

    // Kompozisyonu kapatan ikinci ölü tuş yenisini açmıştır; zamanı sıradaki karaktere aittir.
    let nextDead: Key | undefined;
    if (composed && added && queue.length > [...added].length && queue.at(-1)?.key === DEAD_KEY) {
      nextDead = queue.pop();
    }

    const t = beforeT ?? raw.t;
    const inserts = insertEvents(added, t, composed);
    const events: EngineEvent[] = [];
    if (removed > 0) {
      const key = lastKey && !lastKey.used ? lastKey : null;
      let flags = composed ? EventFlag.COMPOSED : 0;
      if (!key) flags |= EventFlag.UNTRACKED;
      if (key?.repeat) flags |= EventFlag.REPEAT;
      const first = inserts[0]?.t ?? Infinity;
      events.push({ op: 'delete', t: Math.min(key?.t ?? t, first), count: removed, code: key?.code ?? null, flags });
    }
    events.push(...inserts);

    queue = nextDead ? [nextDead] : [];
    if (lastKey) lastKey.used = true;
    beforeT = null;
    if (composed) committedT = raw.t;
    return events;
  }

  function isRejected(inputType: string, view: MapperView): boolean {
    if (isBlockedInputType(inputType)) return true;
    return inputType.startsWith('insert') && (view.blocked || lastKey?.repeat === true);
  }

  function handle(raw: RawInputEvent, view: MapperView): MapperDecision {
    let prevent = false;
    let events: readonly EngineEvent[] = [];
    const inputType = raw.inputType ?? '';

    switch (raw.type) {
      case 'keydown': {
        const key = raw.key ?? '';
        if (isModifierKey(key)) break;
        const code = raw.code || null;
        lastKey = { t: raw.t, code, repeat: raw.repeat === true, used: false };
        // Safari'de geç gelen commit keydown'u kuyruğa girerse sonraki karaktere zaman verir.
        if (!raw.repeat && raw.t > committedT && producesText(raw)) queue.push({ key, t: raw.t, code });
        break;
      }
      case 'beforeinput':
        beforeT = raw.t;
        if (!isCompositionInputType(inputType)) prevent = isRejected(inputType, view);
        break;
      case 'compositionstart':
        composing = true;
        break;
      case 'input':
        if (composing && kind === 'physical') {
          // Metni bitiren askıdaki kompozisyon beklenmez.
          const value = sanitize(raw.value);
          if (view.remaining && value === view.typed + view.remaining) events = flush(raw, view, true);
        } else if (!composing && !isCompositionInputType(inputType) && isRejected(inputType, view)) {
          queue = [];
        } else {
          events = flush(raw, view, composing || isCompositionInputType(inputType));
        }
        break;
      case 'compositionend':
        composing = false;
        events = flush(raw, view, true);
        // İptal edilen kompozisyonun tuşları sonraki karaktere kalmaz.
        if (events.length === 0 && kind === 'physical') queue = [];
        break;
      case 'blur':
        composing = false;
        queue = [];
        events = [{ op: 'blur', t: raw.t }];
        break;
    }
    return { prevent, events };
  }

  return {
    handle,
    detectedKind: () => {
      if (inserted === 0) return kind;
      return coded / inserted >= PHYSICAL_CODE_SHARE ? 'physical' : 'touch';
    },
  };
}
