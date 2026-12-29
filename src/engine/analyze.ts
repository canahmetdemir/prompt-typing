import {
  type Analysis, type AnalyzeInput, type EngineEvent, EventFlag, type SessionIssue, type WordStat,
} from '../contracts/engine.ts';
import {
  COARSE_CLOCK_MIN_INTERVALS, COARSE_CLOCK_SHARE, COARSE_CLOCK_STEPS_MS, COARSE_CLOCK_TOLERANCE_MS,
  IDLE_LIMIT_MS, IKI_MAX_MS, RECORD_MIN_CHARS, RECORD_MIN_DURATION_MS, RHYTHM_MIN_SAMPLES,
} from '../contracts/limits.ts';
import { Aligner } from './align.ts';
import { createClock } from './session.ts';
import { rhythmOf, wpm } from './stats.ts';
import { isLetter } from './text.ts';
import { ENGINE_VERSION } from './version.ts';

interface Key {
  t: number;
  flags: number;
  match: boolean;
  pos: number | null;
}
interface Sample { pos: number; ms: number }

export function analyze({ target, events, inputKind }: AnalyzeInput): Analysis {
  const run = replay(target, events);
  const { keys, errors, durationMs, finalTyped } = run;
  const samples = ikiSamples(keys);
  const coarseClock = isCoarse(run.intervals);

  const residual = editDistance(target, finalTyped);
  const correct = Math.max(target.length, finalTyped.length) - residual;
  const { erasedWrong, erasedCorrect, inserted, deleteActions } = run;
  const aligned = correct + residual + erasedWrong + erasedCorrect;
  const attempted = correct + erasedCorrect + residual + erasedWrong;

  const letters = samples
    .filter(({ pos }) => pos > 0 && isLetter(target[pos]!) && isLetter(target[pos - 1]!))
    .map((s) => s.ms);

  const issues: SessionIssue[] = [];
  if (target.length < RECORD_MIN_CHARS) issues.push('too-short');
  if (durationMs < RECORD_MIN_DURATION_MS) issues.push('too-brief');
  if (run.blurred) issues.push('blurred');
  if (run.idle) issues.push('idle');
  if (run.bulk) issues.push('bulk-input');

  return {
    engineVersion: ENGINE_VERSION,
    durationMs,
    counts: {
      target: target.length, correct, residual, erasedWrong, erasedCorrect,
      inserted, deleteActions,
    },
    netWpm: wpm(correct, durationMs),
    rawWpm: wpm(finalTyped.length + erasedWrong + erasedCorrect, durationMs),
    accuracy: ratio(correct + erasedCorrect, attempted),
    residualErrorRate: ratio(residual, aligned),
    correctedErrorRate: ratio(erasedWrong + erasedCorrect, aligned),
    rhythm: inputKind === 'touch' || coarseClock || letters.length < RHYTHM_MIN_SAMPLES
      ? null : rhythmOf(letters),
    words: wordStats(target, samples, errors),
    coarseClock,
    issues,
  };
}

const ratio = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

/** Kaydı baştan oynatır; blocked ve bitiş kuralını yeniden dayatmaz. */
function replay(target: string, events: readonly EngineEvent[]) {
  const aligner = new Aligner(target);
  const clock = createClock();
  const stack: Key[] = [];
  // null: IKI zincirini kıran silme veya odak kaybı.
  const keys: (Key | null)[] = [];
  const errors = new Set<number>();
  const intervals: number[] = [];
  let erasing = false;
  let lastRecord: number | null = null;
  let lastKey: number | null = null;
  let durationMs = 0;
  let inserted = 0;
  let deleteActions = 0;
  let erasedWrong = 0;
  let erasedCorrect = 0;
  let blurred = false;
  let idle = false;
  let bulk = false;

  // Geçerli hizalamanın etiketlerini yazılan karakterlere ve hatalı konumlara işler.
  const label = (): void => {
    const path = aligner.path();
    path.typed.forEach((l, i) => Object.assign(stack[i]!, l));
    path.cells.forEach((state, pos) => {
      if (state === 'wrong' || state === 'skipped') errors.add(pos);
    });
  };

  for (const event of events) {
    if (event.op !== 'insert') {
      if (inserted === 0) continue;
      if (event.op === 'delete' && Math.min(event.count, stack.length) <= 0) continue;
    }
    const t = clock(event.t);
    if (lastRecord !== null && t - lastRecord >= IDLE_LIMIT_MS) idle = true;
    lastRecord = t;

    if (event.op === 'blur') {
      blurred = true;
      keys.push(null);
      continue;
    }
    if (lastKey !== null && !(event.flags & EventFlag.REPEAT)) intervals.push(t - lastKey);
    lastKey = t;

    if (event.op === 'insert') {
      erasing = false;
      inserted++;
      durationMs = t;
      if (event.flags & EventFlag.BULK) bulk = true;
      const key: Key = { t, flags: event.flags, match: false, pos: null };
      stack.push(key);
      keys.push(key);
      aligner.insert(event.ch);
    } else {
      if (!erasing) label();
      erasing = true;
      if (!(event.flags & EventFlag.REPEAT)) deleteActions++;
      const count = Math.min(event.count, stack.length);
      for (const key of stack.splice(stack.length - count)) {
        if (key.match) erasedCorrect++;
        else erasedWrong++;
      }
      aligner.delete(count);
      keys.push(null);
    }
  }
  label();

  return {
    keys, errors, intervals, durationMs, finalTyped: aligner.typed,
    inserted, deleteActions, erasedWrong, erasedCorrect, blurred, idle, bulk,
  };
}

function ikiSamples(keys: readonly (Key | null)[]): Sample[] {
  const unreliable = EventFlag.BULK | EventFlag.UNTRACKED;
  const out: Sample[] = [];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (!a?.match || !b?.match || a.pos === null || b.pos !== a.pos + 1) continue;
    const ms = b.t - a.t;
    if (ms > IKI_MAX_MS || (a.flags | b.flags) & unreliable) continue;
    out.push({ pos: b.pos, ms });
  }
  return out;
}

/** Tam (bantsız) en küçük düzenleme uzaklığı. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  let row = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j - 1]! + cost, previous[j]! + 1, row[j - 1]! + 1);
    }
    [previous, row] = [row, previous];
  }
  return previous[b.length]!;
}

function isCoarse(intervals: readonly number[]): boolean {
  const nonZero = intervals.filter((ms) => ms > 0);
  if (nonZero.length < COARSE_CLOCK_MIN_INTERVALS) return false;
  return COARSE_CLOCK_STEPS_MS.some((step) => {
    const aligned = nonZero.filter((ms) => {
      const multiple = Math.round(ms / step);
      return multiple > 0 && Math.abs(ms - multiple * step) <= COARSE_CLOCK_TOLERANCE_MS;
    });
    return aligned.length >= COARSE_CLOCK_SHARE * nonZero.length;
  });
}

function wordStats(target: string, samples: readonly Sample[], errors: ReadonlySet<number>): WordStat[] {
  const waits = new Array<number | null>(target.length).fill(null);
  for (const { pos, ms } of samples) waits[pos] = Math.max(waits[pos] ?? 0, ms);

  return Array.from(target.matchAll(/[^ \n]+/g), (match) => {
    const start = match.index;
    const end = start + match[0].length;
    let waitMs: number | null = null;
    let errorPositions = 0;
    for (let pos = start; pos < end; pos++) {
      const wait = waits[pos] ?? null;
      if (wait !== null) waitMs = Math.max(waitMs ?? 0, wait);
      if (errors.has(pos)) errorPositions++;
    }
    return { start, end, waitMs, errorPositions };
  });
}
