import type {
  CellChange, EngineEvent, SessionStatus, StepResult, TypingSession,
} from '../contracts/engine.ts';
import { Aligner } from './align.ts';

/** İlk ekleme 0 olur; tam ms'ye yuvarlanır, geri giden zaman bir öncekine eşitlenir. */
export function createClock(): (t: number) => number {
  let origin: number | null = null;
  let last = 0;
  return (t) => {
    origin ??= t;
    last = Math.max(last, Math.round(t - origin));
    return last;
  };
}

export function createSession(target: string): TypingSession {
  const aligner = new Aligner(target);
  const events: EngineEvent[] = [];
  const clock = createClock();
  let status: SessionStatus = 'idle';
  let blocked = false;
  let lastT = 0;

  function result(accepted: boolean, changes: readonly CellChange[]): StepResult {
    return { accepted, status, cursor: aligner.cursor, changes };
  }

  return {
    get status() { return status; },
    get cursor() { return aligner.cursor; },
    get typed() { return aligner.typed; },
    get blocked() { return blocked; },

    apply(event) {
      if (status === 'finished') return result(false, []);
      if (event.op === 'insert') {
        if (blocked) return result(false, []);
        status = 'running';
        lastT = clock(event.t);
        events.push({ ...event, t: lastT });
        const changes = aligner.insert(event.ch);
        if (aligner.cursor === target.length) status = 'finished';
        else blocked = aligner.blocked;
        return result(true, changes);
      }
      if (status === 'idle') return result(false, []);
      if (event.op === 'blur') {
        lastT = clock(event.t);
        events.push({ op: 'blur', t: lastT });
        return result(true, []);
      }
      const count = Math.min(event.count, aligner.typed.length);
      if (count <= 0) return result(false, []);
      lastT = clock(event.t);
      events.push({ ...event, count, t: lastT });
      const changes = aligner.delete(count);
      blocked = aligner.blocked;
      return result(true, changes);
    },

    log: () => events.slice(),
  };
}
