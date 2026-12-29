import type { CellChange, CellState } from '../contracts/engine.ts';
import { MAX_WRONG_RUN, RESYNC_RADIUS } from '../contracts/limits.ts';

export interface TypedLabel {
  match: boolean;
  pos: number | null; // fazla karakterde null
}

export interface AlignmentPath {
  typed: TypedLabel[];
  cells: CellState[]; // uzunluk: imleç
  extras: number[];   // uzunluk: imleç + 1
}

interface Row {
  lo: number;
  values: number[];
  cursor: number;
}

/**
 * Bantlı düzenleme uzaklığı tablosu; yazılan her karakter bir satırdır.
 * Silme satır çıkardığı için önceki durum aynen geri gelir.
 */
export class Aligner {
  readonly target: string;
  typed = '';
  private readonly rows: Row[] = [{ lo: 0, values: [], cursor: 0 }];
  private readonly states: CellState[];
  private readonly extras: number[];
  private readonly got: (string | null)[];
  // Geçerli yolun satır başına giriş sütunu, çıkış sütunu ve girişin fazla karakter olup olmadığı.
  private readonly enter = [0];
  private readonly exit = [0];
  private readonly up = [false];

  constructor(target: string) {
    this.target = target;
    this.states = new Array<CellState>(target.length + 1).fill('pending');
    this.extras = new Array<number>(target.length + 1).fill(0);
    this.got = new Array<string | null>(target.length + 1).fill(null);
  }

  get cursor(): number {
    return this.rows[this.rows.length - 1]!.cursor;
  }

  insert(ch: string): CellChange[] {
    const previous = this.rows.length - 1;
    const oldCursor = this.cursor;
    const expected = oldCursor + 1;
    const n = this.target.length;
    const lo = Math.max(0, expected - RESYNC_RADIUS);
    const hi = Math.min(n, expected + RESYNC_RADIUS);
    const values: number[] = [];
    let best = Infinity;
    let cursor = lo;
    for (let j = lo; j <= hi; j++) {
      let value = this.get(previous, j) + 1;
      if (j > 0) {
        const cost = this.target[j - 1] === ch ? 0 : 1;
        value = Math.min(value, this.get(previous, j - 1) + cost);
        if (j > lo) value = Math.min(value, values[values.length - 1]! + 1);
      }
      values.push(value);
      // Eşitlikte: beklenen sütun, sonra ona en yakın, sonra küçük sütun.
      if (value < best || (value === best && Math.abs(j - expected) < Math.abs(cursor - expected))) {
        best = value;
        cursor = j;
      }
    }
    this.rows.push({ lo, values, cursor });
    this.typed += ch;
    return this.retrace(previous, oldCursor);
  }

  delete(count: number): CellChange[] {
    const removed = Math.max(0, Math.min(count, this.typed.length));
    if (removed === 0) return [];
    const oldCursor = this.cursor;
    this.rows.length -= removed;
    this.typed = this.typed.slice(0, -removed);
    return this.retrace(this.rows.length - 1, oldCursor);
  }

  /** Son MAX_WRONG_RUN karakterin hiçbiri eşleşmiyor mu. */
  get blocked(): boolean {
    let i = this.typed.length;
    let j = this.cursor;
    if (i < MAX_WRONG_RUN) return false;
    const stop = i - MAX_WRONG_RUN;
    while (i > stop) {
      const step = this.step(i, j);
      if (step === 'match') return false;
      if (step !== 'skip') i--;
      if (step !== 'extra') j--;
    }
    return true;
  }

  /** Baştan sona tam geri izleme. */
  path(): AlignmentPath {
    let i = this.typed.length;
    let j = this.cursor;
    const typed = new Array<TypedLabel>(i);
    const cells = new Array<CellState>(j);
    const extras = new Array<number>(j + 1).fill(0);
    while (i > 0 || j > 0) {
      const step = this.step(i, j);
      if (step === 'extra') {
        typed[i - 1] = { match: false, pos: null };
        extras[j]!++;
        i--;
      } else if (step === 'skip') {
        cells[--j] = 'skipped';
      } else {
        const match = step === 'match';
        typed[--i] = { match, pos: --j };
        cells[j] = match ? 'correct' : 'wrong';
      }
    }
    return { typed, cells, extras };
  }

  private get(i: number, j: number): number {
    if (i === 0) return j;
    const row = this.rows[i]!;
    return row.values[j - row.lo] ?? Infinity;
  }

  /** (i, j) hücresine gelinen adım. */
  private step(i: number, j: number): 'match' | 'wrong' | 'extra' | 'skip' {
    if (i === 0) return 'skip';
    const value = this.get(i, j);
    if (j > 0) {
      const match = this.target[j - 1] === this.typed[i - 1];
      if (this.get(i - 1, j - 1) + (match ? 0 : 1) === value) return match ? 'match' : 'wrong';
    }
    return this.get(i - 1, j) + 1 === value ? 'extra' : 'skip';
  }

  // Önceki yolla kesişen ilk hücrede durur; `valid`, satırı değişmemiş son yol satırıdır.
  private retrace(valid: number, oldCursor: number): CellChange[] {
    let i = this.rows.length - 1;
    let j = this.cursor;
    let exit = j;
    const states: CellState[] = [];
    const extras: number[] = [];
    const got: string[] = [];
    while (!(i <= valid && j >= this.enter[i]! && j <= this.exit[i]!)) {
      const step = this.step(i, j);
      if (step === 'skip') {
        states[--j] = 'skipped';
        continue;
      }
      this.enter[i] = j;
      this.exit[i] = exit;
      this.up[i] = step === 'extra';
      i--;
      if (step === 'extra') extras[j] = (extras[j] ?? 0) + 1;
      else {
        states[--j] = step === 'match' ? 'correct' : 'wrong';
        if (step === 'wrong') got[j] = this.typed[i]!;
      }
      exit = j;
    }
    this.exit[i] = exit;

    let common = 0;
    for (let r = i; r > 0 && this.enter[r] === j && this.up[r]; r--) common++;

    const changes: CellChange[] = [];
    const last = Math.min(Math.max(oldCursor, this.cursor), this.target.length);
    for (let k = j; k <= last; k++) {
      const state = k < this.cursor ? states[k]! : 'pending';
      const extra = (extras[k] ?? 0) + (k === j ? common : 0);
      const typed = state === 'wrong' ? got[k]! : null;
      if (state === this.states[k] && extra === this.extras[k] && typed === this.got[k]) continue;
      this.states[k] = state;
      this.extras[k] = extra;
      this.got[k] = typed;
      changes.push({ index: k, state, extras: extra, got: typed });
    }
    return changes;
  }
}
